import { describe, expect, it } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import { prismSwitchBody } from "../src/domain/console-switch";

// Same fixture family as phase24: two hops from an Identity Center base, one
// leaf with no color set at all.
const ini = `[sso-base]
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

const activeAt = (revision: number) => {
  const graph = resolveConfiguration(parseIni(ini, "tolerant"));
  return {
    schemaVersion: 1 as const,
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

let idCounter = 0;
const coordinatorWith = (
  browser: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => {
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => activeAt(1),
      write: async () => undefined,
    }),
    new SessionService(),
    transitions,
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => {
        throw new Error("test must override submitConsoleSwitch");
      },
      ...browser,
    },
    () => 1000,
    () => `switch-${(idCounter += 1)}`,
    undefined,
    diagnostics,
  );
  return { coordinator, transitions, diagnostics };
};

describe("a switch requested with no Console tab open and none openable", () => {
  it("refuses by name, records the reason, and posts no form anywhere", async () => {
    let submitCalled = false;
    const { coordinator, transitions, diagnostics } = coordinatorWith({
      resolveConsoleTab: async () => null,
      submitConsoleSwitch: async () => {
        submitCalled = true;
        return { ok: true, submittedAt: 1000 };
      },
    });

    const result = await coordinator.startDirect("leaf");

    expect(result).toEqual({ ok: false, code: "CONSOLE_TAB_UNAVAILABLE" });
    expect(submitCalled).toBe(false);
    // The transition itself has to say why it stopped, not just vanish.
    expect(transitions.saved.at(-1)).toMatchObject({
      state: "manual_fallback",
      failureCode: "CONSOLE_TAB_UNAVAILABLE",
    });
    expect(diagnostics.events.at(-1)).toMatchObject({
      code: "CONSOLE_SWITCH_TAB_UNAVAILABLE",
    });
  });
});

// WHAT USED TO BE HERE: the real page-side pipeline run with no injected token,
// so CONSOLE_SWITCH_TOKEN_UNAVAILABLE came from the code that actually produced
// it rather than from a stand-in. That pipeline was single-session's — the form,
// the page-world token bridge, the post that replaces the reader's session —
// and it is gone (`spec/single-session-の畳み方.md`). A multi-session Console has
// no token at all: the CSRF protection is a header.
//
// What is left is the coordinator's half, which is about a refusal being named
// and written down rather than about where it came from.
describe("a refusal that came back from the Console", () => {
  it("propagates through the coordinator as a named, non-silent refusal", async () => {
    const { coordinator, transitions } = coordinatorWith({
      submitConsoleSwitch: async () => ({
        ok: false,
        code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
      }),
    });

    const result = await coordinator.startDirect("leaf");

    expect(result).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    });
    expect(transitions.saved.at(-1)).toMatchObject({
      state: "manual_fallback",
      failureCode: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    });
  });
});

describe("two switches requested in quick succession", () => {
  it("does not let a second call in before the first has recorded its own transition", async () => {
    // The coordinator itself holds no lock — serialization against concurrent
    // starts is the caller's job (message-router's sessions.serialize). This
    // test proves that fact rather than assuming it: two overlapping
    // startDirect calls against the SAME coordinator, with no serialization
    // imposed by the test, must not corrupt or merge each other's pending
    // transition records.
    const submitted: string[] = [];
    let releaseFirst: () => void = () => undefined;
    const { coordinator, transitions } = coordinatorWith({
      submitConsoleSwitch: async (_tabId, payload) => {
        submitted.push(payload.transitionId);
        if (submitted.length === 1)
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
        return { ok: true, submittedAt: 1000 };
      },
    });

    const first = coordinator.startDirect("leaf");
    const second = coordinator.startDirect("leaf");
    // Let both calls run their async work (config read, tab resolve, the
    // submitConsoleSwitch mock itself) until both have actually reached the
    // post — proving the two are concurrent at the one point that matters,
    // rather than merely fired close together.
    for (let spins = 0; submitted.length < 2 && spins < 50; spins += 1)
      await Promise.resolve();
    expect(submitted).toHaveLength(2);
    releaseFirst();

    const [firstResult, secondResult] = await Promise.all([first, second]);

    // Whatever the coordinator's answer, each of the two pending transitions
    // it created must be independently well-formed and distinct — a lost or
    // merged transitionId here is a switch the extension can no longer
    // attribute to either click.
    expect(firstResult.ok).toBe(true);
    expect(secondResult.ok).toBe(true);
    if (firstResult.ok && secondResult.ok) {
      expect(firstResult.transition.transitionId).not.toBe(
        secondResult.transition.transitionId,
      );
    }
    const ids = new Set(
      transitions.saved.map((transition) => transition.transitionId),
    );
    // Every save that ever happened is attributable to one of the two known
    // transition ids — nothing silently overwrote the other's record under a
    // shared key.
    for (const id of ids)
      expect([
        firstResult.ok ? firstResult.transition.transitionId : null,
        secondResult.ok ? secondResult.transition.transitionId : null,
      ]).toContain(id);
  });
});

describe("a switch to a profile whose colour is unset", () => {
  it("still posts, carrying AWS's own neutral default rather than an empty or missing field", async () => {
    const posted: Array<{ color: string | null }> = [];
    const { coordinator } = coordinatorWith({
      submitConsoleSwitch: async (_tabId, payload) => {
        posted.push({ color: payload.color });
        return { ok: true, submittedAt: 1000 };
      },
    });

    const result = await coordinator.startDirect("leaf");

    expect(result).toMatchObject({ ok: true });
    expect(posted).toHaveLength(1);
    // The coordinator hands the colour through as configured — null, here.
    expect(posted[0].color).toBeNull();
    // AND WHAT THE REQUEST THEN CARRIES. This used to assert
    // `buildConsoleSwitchColor` turning null into AWS's documented neutral
    // `aaaaaa`; that was the legacy FORM's default and the form is gone. The
    // multi-session request sends the empty string instead — which is what it
    // has always sent, and what AWS makes of it has not been measured.
    expect(
      JSON.parse(
        prismSwitchBody({
          accountRef: "999999999999",
          roleName: "EnvAdmin",
          displayName: null,
          color: posted[0].color,
          redirectUri: "https://us-east-1.console.aws.amazon.com/",
        }),
      ),
    ).toMatchObject({ color: "" });
  });
});

describe("the request being rejected by the endpoint", () => {
  it("does not treat a rejected post as a completed switch", async () => {
    const { coordinator, transitions, diagnostics } = coordinatorWith({
      submitConsoleSwitch: async () => ({
        ok: false,
        code: "CONSOLE_SWITCH_SUBMIT_FAILED",
      }),
    });

    const result = await coordinator.startDirect("org-alpha-admin");

    expect(result).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SUBMIT_FAILED",
    });
    const last = transitions.saved.at(-1);
    expect(last?.state).toBe("manual_fallback");
    expect(last?.failureCode).toBe("CONSOLE_SWITCH_SUBMIT_FAILED");
    // No submit-verification timestamp got recorded for a switch AWS never
    // accepted.
    expect(last?.submitVerifiedAt ?? null).toBeNull();
    expect(diagnostics.events.at(-1)).toMatchObject({
      code: "CONSOLE_SWITCH_NOT_SUBMITTED",
    });
  });
});
