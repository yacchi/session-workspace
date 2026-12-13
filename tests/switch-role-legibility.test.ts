import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  createDirectSwitchRunner,
  startDirectSwitch,
} from "../src/application/direct-switch-controller";
import {
  ElevationCoordinator,
  SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
} from "../src/application/elevation-coordinator";
import { popupCopy } from "../src/application/popup-localization";
import { SessionService } from "../src/application/session-service";
import {
  ChromeElevationBrowser,
  registerMessageRouter,
} from "../src/background/message-router";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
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
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// The shape the author actually runs: an IAM Identity Center base that carries
// the identity and the role name, and a generated profile per account whose
// account comes from its own stanza and whose ROLE comes only from the base
// through source_profile.
const rawIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base
color = 112233

[org-beta-admin]
role_arn = arn:aws:iam::333333333333:role/path/BetaAdmin
source_profile = sso-base

[broken]
source_profile = ghost
role_arn = arn:aws:iam::444444444444:role/Broken
`;

const activeAt = (revision: number, ini = rawIni): ActiveConfiguration => {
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

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

// The whole background, wired the way the service worker wires it, over a
// configuration whose revision moves on every read — which is exactly what a
// provider refresh does, and it refreshes because the popup opening announced
// that the extension was about to be used.
const router = (options: { revisions?: number[] } = {}) => {
  const listeners: RouterListener[] = [];
  const created: string[] = [];
  const submitted: unknown[] = [];
  const revisions = options.revisions ?? [];
  let reads = 0;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: RouterListener) => listeners.push(listener),
        },
      },
      tabs: {
        query: async () => [
          {
            id: 7,
            url: "https://alpha-slot.us-east-1.console.aws.amazon.com/",
            incognito: false,
          },
        ],
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42 + created.length };
        },
        update: async () => undefined,
        sendMessage: async (
          _tabId: number,
          message: { type?: string; requestId?: string; payload?: unknown },
        ) => {
          // A newly opened Console tab answers the readiness ping as soon as
          // its content script is live; that is what the switch waits for.
          if (message.type === "CONSOLE_OBSERVATION_REQUEST")
            return {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              result: { kind: "unsupported", code: "INCOMPATIBLE_STRUCTURE" },
            };
          return undefined;
        },
        get: async (id: number) => ({
          id,
          url: "https://alpha-slot.us-east-1.console.aws.amazon.com/",
        }),
        remove: async () => undefined,
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    },
  });
  // AWS, as the worker meets it: the session list says multi-session, and the
  // switch is a request this worker makes itself. Both used to be absent, which
  // made every one of these clicks take the page-side legacy path by accident —
  // the very path the extension no longer has.
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url: string, init?: { body?: string }) => {
      if (String(url).includes("/sessions/v1/list"))
        return {
          status: 200,
          ok: true,
          json: async () => ({ sessions: [] }),
        };
      submitted.push(JSON.parse(init?.body ?? "{}"));
      return {
        status: 200,
        ok: true,
        json: async () => ({
          destination:
            "https://alpha-slot.us-east-1.console.aws.amazon.com/console/home",
        }),
      };
    },
  });
  const service = new ConfigurationService({
    read: async () => activeAt(revisions[reads++] ?? revisions.at(-1) ?? 7),
    write: async () => undefined,
  });
  const sessions = new SessionService();
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  registerMessageRouter(
    service,
    {},
    {
      sessions,
      elevation: new ElevationCoordinator(
        service,
        sessions,
        transitions,
        new ChromeElevationBrowser(),
        () => 1000,
        () => "switch-1",
        undefined,
        diagnostics,
      ),
      lifecycle: {} as SessionLifecycleCoordinator,
    },
  );
  const send = (targetProfileName: string): Promise<ElevationResponse> =>
    new Promise((resolve) => {
      if (!listeners[0]) throw new Error("router listener was not registered");
      listeners[0](
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `direct-${targetProfileName}`,
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload: { targetProfileName },
        },
        {
          id: "test-extension",
          documentId: "popup-document",
          url: "chrome-extension://test-extension/popup.html",
        },
        (response) => resolve(response as ElevationResponse),
      );
    });
  return { created, submitted, send, transitions, diagnostics };
};

// The popup's own status sink, so what the user saw is observable for every
// click: the status line is the only surface a refusal reaches.
const popup = (send: (name: string) => Promise<ElevationResponse>) => {
  const statuses: Array<{ text: string; alert: boolean }> = [];
  const runner = createDirectSwitchRunner({
    locale: "en",
    send,
    setStatus: (text, alert) => statuses.push({ text, alert }),
  });
  return { statuses, click: (name: string) => runner.run(name) };
};

const coordinatorOver = (
  revisions: number[],
  ini = rawIni,
  browser?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => {
  let reads = 0;
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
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
  return { coordinator, transitions, diagnostics, prepared };
};

describe("A click on a usable profile reaches the AWS form", () => {
  it("posts the switch at the account and role the profile resolves to, opening no form page", async () => {
    const { created, submitted, send, transitions } = router();
    const ui = popup(send);

    await ui.click("org-alpha-admin");

    // ONE tab, and it is the granted session's. The post does not navigate on a
    // multi-session Console, so the session AWS grants has nowhere to appear
    // unless the extension opens it — and it opens exactly the destination AWS
    // answered with, never a copy of the page that asked.
    expect(created).toEqual([
      "https://alpha-slot.us-east-1.console.aws.amazon.com/console/home",
    ]);
    // What AWS was actually asked for. This used to read the payload handed to
    // a content script; the switch is a request from the worker now, so the
    // body of that request is where the same claim lives.
    expect(submitted).toEqual([
      {
        account: "222222222222",
        roleName: "AdministratorAccess",
        displayName: "AdministratorAccess",
        color: "#112233",
        redirectUri: "https://us-east-1.console.aws.amazon.com/",
      },
    ]);
    // The account and the role are recorded ON the transition, not left to be
    // re-derived later from a configuration that may have moved on.
    expect(transitions.saved[0]).toMatchObject({
      targetProfileName: "org-alpha-admin",
      accountRef: "222222222222",
      roleName: "AdministratorAccess",
      sourceProfileName: null,
    });
    expect(ui.statuses.some((entry) => entry.alert)).toBe(false);
  });

  it("accepts a profile whose role resolves only through source_profile inheritance", async () => {
    const graph = activeAt(1).graph;
    // The stanza itself carries no role at all: the account is its own, the
    // role comes from the Identity Center base above it.
    expect(graph.profilesByName["org-alpha-admin"]).toMatchObject({
      usable: true,
      accountRef: "222222222222",
      roleName: "AdministratorAccess",
    });
    expect(graph.entryProfileNames).toContain("org-alpha-admin");

    const { created, submitted, send } = router();
    await popup(send).click("org-alpha-admin");

    expect(created).toEqual([
      "https://alpha-slot.us-east-1.console.aws.amazon.com/console/home",
    ]);
    expect(submitted).toMatchObject([
      { account: "222222222222", roleName: "AdministratorAccess" },
    ]);
  });

  // The regression itself. Opening the popup announces that the extension is
  // about to be used, which starts a provider refresh; the refresh writes a new
  // revision even when it fetched byte-identical configuration. That landed
  // between the click and the form finishing loading, and the form was then
  // abandoned unfilled with nobody told.
  it("still posts the switch when a provider refresh bumped the revision mid-switch", async () => {
    const { coordinator, prepared } = coordinatorOver([7, 8, 9]);

    expect(await coordinator.startDirect("org-alpha-admin")).toMatchObject({
      ok: true,
      transition: { state: "switch_submitted" },
    });
    expect(prepared).toEqual([
      {
        transitionId: "switch-1",
        targetProfileName: "org-alpha-admin",
        accountRef: "222222222222",
        roleName: "AdministratorAccess",
        displayName: null,
        color: "#112233",
        region: null,
      },
    ]);
  });
});

describe("No refusal on the switch path is silent", () => {
  // Every shape the background can answer with, including the ones that used to
  // pass for success. A click either switches or explains; there is no third
  // outcome.
  const answers: Array<{
    name: string;
    respond: () => Promise<ElevationResponse>;
  }> = [
    {
      name: "the message never arrives",
      respond: () => Promise.reject(new Error("transport")),
    },
    {
      name: "the background refuses with a code",
      respond: async () => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        code: "TARGET_PROFILE_UNUSABLE",
        transition: null,
      }),
    },
    {
      name: "the answer carries no transition",
      respond: async () => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        transition: null,
      }),
    },
    {
      name: "no tab could be opened and the switch fell back to manual",
      respond: async () => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        transition: {
          transitionId: "t",
          state: "manual_fallback",
          targetProfileName: "org-alpha-admin",
          openedConsoleTab: false,
        },
      }),
    },
  ];

  for (const answer of answers)
    it(`says why when ${answer.name}`, async () => {
      const statuses: Array<{ text: string; alert: boolean }> = [];

      await startDirectSwitch("org-alpha-admin", {
        locale: "en",
        send: answer.respond,
        setStatus: (text, alert) => statuses.push({ text, alert }),
      });

      expect(statuses.at(-1)?.alert).toBe(true);
      expect(statuses.at(-1)?.text.length).toBeGreaterThan(0);
      expect(statuses.filter((entry) => entry.alert)).toHaveLength(1);
    });

  it("names the refusal in Japanese too, code included", async () => {
    const statuses: Array<{ text: string; alert: boolean }> = [];
    await startDirectSwitch("broken", {
      locale: "ja",
      send: async () => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        code: "TARGET_PROFILE_UNUSABLE",
        transition: null,
      }),
      setStatus: (text, alert) => statuses.push({ text, alert }),
    });

    expect(statuses.at(-1)?.alert).toBe(true);
    // The prose is Japanese; the code that names WHICH refusal this was is
    // not translated away.
    expect(statuses.at(-1)?.text).toContain("TARGET_PROFILE_UNUSABLE");
  });

  it("records a refusal in the ring even when nobody is left to be told", async () => {
    const { diagnostics } = coordinatorOver([7], rawIni, {
      resolveConsoleTab: async () => null,
    });
    const { coordinator, diagnostics: refusalRing } = coordinatorOver([7]);

    expect(await coordinator.startDirect("broken")).toMatchObject({
      ok: false,
      code: "TARGET_PROFILE_UNUSABLE",
    });
    expect(refusalRing.events).toEqual([
      {
        at: 1000,
        providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
        area: "switch",
        level: "error",
        code: "SWITCH_ROLE_START_REFUSED",
        detail: "code=TARGET_PROFILE_UNUSABLE profile=broken",
      },
    ]);
    expect(diagnostics.events).toEqual([]);
  });

  it("records the Console page it could neither find nor open", async () => {
    const { coordinator, diagnostics } = coordinatorOver([7], rawIni, {
      resolveConsoleTab: async () => null,
    });

    expect(await coordinator.startDirect("org-alpha-admin")).toEqual({
      ok: false,
      code: "CONSOLE_TAB_UNAVAILABLE",
    });

    expect(diagnostics.events).toEqual([
      // Written before the attempt, so a refusal still says which of the
      // reader's sessions it was about to act as.
      {
        at: 1000,
        providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
        area: "switch",
        level: "info",
        code: "SWITCH_ROLE_POSTING",
        detail: "profile=org-alpha-admin route=chain+1 via=none",
      },
      {
        at: 1000,
        providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
        area: "switch",
        level: "error",
        code: "CONSOLE_SWITCH_TAB_UNAVAILABLE",
        detail: "code=CONSOLE_TAB_UNAVAILABLE profile=org-alpha-admin",
      },
    ]);
  });

  it("records a switch the Console page refused to post", async () => {
    const { coordinator, diagnostics } = coordinatorOver([7], rawIni, {
      submitConsoleSwitch: async () => ({
        ok: false,
        code: "CONSOLE_SWITCH_SUBMIT_FAILED",
      }),
    });

    expect(await coordinator.startDirect("org-alpha-admin")).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SUBMIT_FAILED",
    });
    expect(diagnostics.events.at(-1)).toMatchObject({
      area: "switch",
      code: "CONSOLE_SWITCH_NOT_SUBMITTED",
      detail: "code=CONSOLE_SWITCH_SUBMIT_FAILED profile=org-alpha-admin",
    });
  });
});

describe("A failed attempt leaves the popup able to try again", () => {
  it("answers a click that lands while a switch is in flight instead of dropping it", async () => {
    let release: (value: ElevationResponse) => void = () => undefined;
    const ui = popup(
      () =>
        new Promise<ElevationResponse>((resolve) => {
          release = resolve;
        }),
    );

    const first = ui.click("org-alpha-admin");
    const second = ui.click("org-beta-admin");
    await second;

    // The second click started nothing — which is correct — and SAID so.
    expect(ui.statuses.at(-1)?.alert).toBe(true);
    expect(ui.statuses.at(-1)?.text).toBe(
      popupCopy("en").switchAlreadyStarting("org-alpha-admin"),
    );

    release({
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId: "r",
      ok: true,
      transition: {
        transitionId: "t",
        state: "switch_submitted",
        targetProfileName: "org-alpha-admin",
        openedConsoleTab: false,
      },
    });
    await first;
  });

  it("lets the next click through after a refused one", async () => {
    let attempt = 0;
    const { created, submitted, send } = router();
    const ui = popup(async (name) => {
      attempt += 1;
      if (attempt === 1) throw new Error("transport");
      return send(name);
    });

    await ui.click("org-alpha-admin");
    expect(submitted).toEqual([]);
    expect(ui.statuses.at(-1)?.alert).toBe(true);

    await ui.click("org-alpha-admin");
    // One switch, so one granted session, so one tab. The refused attempt never
    // reached AWS and therefore opened nothing — a retry that doubled the tabs
    // would be the visible symptom of a latch that let both through.
    expect(created).toHaveLength(1);
    expect(submitted).toHaveLength(1);
    expect(ui.statuses.at(-1)?.alert).toBe(false);
  });

  it("releases the latch even when the attempt throws outright", async () => {
    const statuses: Array<{ text: string; alert: boolean }> = [];
    const runner = createDirectSwitchRunner({
      locale: "en",
      send: () => {
        throw new Error("synchronous failure inside send");
      },
      setStatus: (text, alert) => statuses.push({ text, alert }),
    });

    await runner.run("org-alpha-admin");
    await runner.run("org-alpha-admin");

    // Two attempts, two refusals — not one refusal and then silence.
    expect(statuses.filter((entry) => entry.alert)).toHaveLength(2);
  });
});
