import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { createDirectSwitchRunner } from "../src/application/direct-switch-controller";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { popupCopy } from "../src/application/popup-localization";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  type ElevationResponse,
} from "../src/shared/messages";

// Two hops from the Identity Center base: sso-base names the role once, and
// env-base — a real intermediate stage, not a label — repeats it as ITS OWN
// target_role_name because that is what this codebase requires of anything
// that other profiles may source_profile from (an "isBase" node inherits
// nothing further up; only its own target_role_name is visible to its
// children). "leaf" sets no role at all: its role comes only from walking
// source_profile up through env-base, which is itself two links from the
// base identity.
const twoHopIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[env-base]
aws_account_id = 999999999999
source_profile = sso-base
target_role_name = EnvAdmin

[leaf]
aws_account_id = 999999999999
source_profile = env-base

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base
color = 112233
`;

// What the switch was posted AT: the destination pair, not a URL to navigate
// to. No sign-in page is opened at all any more.
const leafTarget = "999999999999/EnvAdmin";
const alphaTarget = "222222222222/AdministratorAccess";

const activeAt = (revision: number, ini = twoHopIni): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(ini, "tolerant"));
  return {
    schemaVersion: 1,
    rawIni: ini,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  saved: Array<Parameters<PendingTransitionRepository["save"]>[0]> = [];
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    this.saved.push(structuredClone(value));
    if (
      ["confirmed", "manual_fallback", "expired", "cancelled"].includes(
        value.state,
      )
    )
      this.values.delete(value.transitionId);
    else this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  events: ProviderDiagnosticEvent[] = [];
  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
}

// The popup's own status sink, wired the same way popup.ts wires the runner:
// it observes the one status line each click leaves behind.
const popup = (
  send: (name: string) => Promise<ElevationResponse>,
  locale: "en" | "ja" = "en",
) => {
  const statuses: Array<{ text: string; alert: boolean }> = [];
  const runner = createDirectSwitchRunner({
    locale,
    send,
    setStatus: (text, alert) => statuses.push({ text, alert }),
  });
  return { statuses, click: (name: string) => runner.run(name) };
};

const coordinatorOver = (
  revisions: number[],
  ini = twoHopIni,
  browser?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => {
  let reads = 0;
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  const opened: string[] = [];
  const prepared: unknown[] = [];
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () =>
        activeAt(revisions[reads++] ?? revisions.at(-1) ?? 1, ini),
      write: async () => undefined,
    }),
    new SessionService(),
    transitions,
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async (_tabId, payload) => {
        opened.push(`${payload.accountRef}/${payload.roleName}`);
        prepared.push(payload);
        return { ok: true, submittedAt: 1000 };
      },
      ...browser,
    },
    () => 1000,
    () => "switch-1",
    undefined,
    diagnostics,
  );
  return { coordinator, transitions, diagnostics, opened, prepared };
};

describe("a role inherited two hops up from an Identity Center base", () => {
  it("resolves as usable with the role and account the chain settles on", () => {
    const graph = activeAt(1).graph;
    // The leaf names no role anywhere in its own stanza.
    expect(graph.profilesByName.leaf).toMatchObject({
      usable: true,
      accountRef: "999999999999",
      roleName: "EnvAdmin",
    });
  });

  it("posts the switch with the two-hop account and role, not a refusal", async () => {
    const { coordinator, opened, transitions } = coordinatorOver([7]);

    const start = await coordinator.startDirect("leaf");

    expect(start).toMatchObject({ ok: true });
    expect(opened).toEqual([leafTarget]);
    expect(transitions.saved[0]).toMatchObject({
      targetProfileName: "leaf",
      accountRef: "999999999999",
      roleName: "EnvAdmin",
    });
  });
});

describe("a click that lands while the worker is still initialising", () => {
  it("refuses with a reason instead of hanging or throwing, when configuration has not loaded yet", async () => {
    const diagnostics = new MemoryDiagnostics();
    const transitions = new MemoryTransitions();
    const coordinator = new ElevationCoordinator(
      // The repository has nothing to serve yet: exactly what getActive()
      // returns before the first configuration read completes.
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      }),
      new SessionService(),
      transitions,
      {
        resolveConsoleTab: async () => {
          throw new Error("must not touch a tab with no configuration loaded");
        },
        submitConsoleSwitch: async () => {
          throw new Error(
            "must not post a switch with no configuration loaded",
          );
        },
      },
      () => 1000,
      () => "switch-1",
      undefined,
      diagnostics,
    );

    const result = await coordinator.startDirect("leaf");

    expect(result).toEqual({ ok: false, code: "CONFIGURATION_UNAVAILABLE" });
    expect(transitions.saved).toEqual([]);
    expect(diagnostics.events).toEqual([
      {
        at: 1000,
        providerId: "switch-role",
        area: "switch",
        level: "error",
        code: "SWITCH_ROLE_START_REFUSED",
        detail: "code=CONFIGURATION_UNAVAILABLE profile=leaf",
      },
    ]);
  });

  it("says the same thing to the user through the popup path", async () => {
    const ui = popup(async () => ({
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId: "r",
      ok: false,
      code: "CONFIGURATION_UNAVAILABLE",
      transition: null,
    }));

    await ui.click("leaf");

    expect(ui.statuses.filter((s) => s.alert)).toHaveLength(1);
    expect(ui.statuses.at(-1)?.alert).toBe(true);
    expect(ui.statuses.at(-1)?.text).toContain("CONFIGURATION_UNAVAILABLE");
  });
});

describe("a profile that became unusable after the list was rendered", () => {
  it("refuses the click against fresh configuration rather than the snapshot the row was drawn from", async () => {
    // The popup rendered the row while "leaf" still resolved through
    // env-base. By the time the click's own async read lands, env-base has
    // lost its identity (aws_account_id removed) and the chain is broken —
    // exactly what happens if the user edits the source profile between a
    // render and a click.
    const brokenIni = twoHopIni.replace(
      "[env-base]\naws_account_id = 999999999999\n",
      "[env-base]\n",
    );
    const { coordinator, diagnostics, opened, transitions } = coordinatorOver(
      [8],
      brokenIni,
    );

    const result = await coordinator.startDirect("leaf");

    expect(result).toMatchObject({
      ok: false,
      code: "TARGET_PROFILE_UNUSABLE",
    });
    expect(opened).toEqual([]);
    expect(transitions.saved).toEqual([]);
    expect(diagnostics.events.at(-1)).toMatchObject({
      code: "SWITCH_ROLE_START_REFUSED",
      detail: "code=TARGET_PROFILE_UNUSABLE profile=leaf",
    });
  });

  it("still switches the row that stayed usable, in the same batch of clicks", async () => {
    // A stale rendering only ever costs the profile that actually moved: a
    // sibling row that the edit did not touch reaches the form normally.
    const { coordinator, opened } = coordinatorOver([9]);

    const alpha = await coordinator.startDirect("org-alpha-admin");

    expect(alpha).toMatchObject({ ok: true });
    expect(opened).toEqual([alphaTarget]);
  });
});

describe("a click whose background call rejects outright", () => {
  it("leaves the latch released so the very next click is not silently dropped too", async () => {
    let calls = 0;
    const ui = popup(async () => {
      calls += 1;
      if (calls === 1) throw new Error("service worker unreachable");
      return {
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        transition: {
          transitionId: "t",
          state: "switch_submitted",
          targetProfileName: "leaf",
          openedConsoleTab: false,
        },
      };
    });

    await ui.click("leaf");
    expect(ui.statuses.at(-1)?.alert).toBe(true);

    // Same profile, clicked again immediately after the rejection: this must
    // NOT be answered with the "already starting" text — the latch from the
    // failed attempt has to have been released.
    await ui.click("leaf");
    expect(ui.statuses.at(-1)?.text).not.toBe(
      popupCopy("en").switchAlreadyStarting("leaf"),
    );
    expect(ui.statuses.at(-1)?.alert).toBe(false);
    expect(calls).toBe(2);
  });
});

describe("two rapid clicks on different profiles", () => {
  it("names the in-flight profile in the busy refusal, not the one that just got refused", async () => {
    let releaseFirst: (value: ElevationResponse) => void = () => undefined;
    const leafInFlight = true;
    let secondCalled = false;
    const ui = popup((name) => {
      if (name === "leaf" && leafInFlight)
        return new Promise<ElevationResponse>((resolve) => {
          releaseFirst = resolve;
        });
      secondCalled = true;
      return Promise.resolve({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        transition: {
          transitionId: "t2",
          state: "switch_submitted",
          targetProfileName: name,
          openedConsoleTab: false,
        },
      });
    });

    const first = ui.click("leaf");
    const second = ui.click("org-alpha-admin");
    await second;

    expect(secondCalled).toBe(false);
    expect(ui.statuses.at(-1)).toMatchObject({ alert: true });
    expect(ui.statuses.at(-1)?.text).toContain("leaf");
    expect(ui.statuses.at(-1)?.text).toBe(
      popupCopy("en").switchAlreadyStarting("leaf"),
    );

    releaseFirst({
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId: "r",
      ok: true,
      transition: {
        transitionId: "t",
        state: "switch_submitted",
        targetProfileName: "leaf",
        openedConsoleTab: false,
      },
    });
    await first;
    expect(ui.statuses.at(-1)?.alert).toBe(false);

    // The latch is released once "leaf" finishes, so the SAME runner accepts
    // a fresh click on the profile that was refused for being busy a moment
    // ago — proving the latch was actually cleared, not merely that a new
    // runner would have been free.
    secondCalled = false;
    await ui.click("org-alpha-admin");
    expect(secondCalled).toBe(true);
    expect(ui.statuses.at(-1)?.alert).toBe(false);
  });
});

describe("while a pressed role is being opened", () => {
  it("says so, and then says how it ended", async () => {
    const statuses: { text: string; alert: boolean }[] = [];
    let refuse: (error: Error) => void = () => undefined;
    const run = createDirectSwitchRunner({
      locale: "en",
      send: () => new Promise((_resolve, reject) => (refuse = reject)),
      setStatus: (text, alert) => statuses.push({ text, alert }),
    }).run("leaf");
    expect(statuses).toEqual([
      { text: popupCopy("en").openingProfile("leaf"), alert: false },
    ]);

    refuse(new Error("gone"));
    await run;
    expect(statuses.at(-1)).toEqual({
      text: popupCopy("en").nativeFormFailure,
      alert: true,
    });
  });
});
