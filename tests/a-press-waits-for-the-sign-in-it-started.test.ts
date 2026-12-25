import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import {
  type DirectSwitchRequest,
  type StartElevationResult,
} from "../src/application/elevation-coordinator";
import {
  PressAwaitingAuthorization,
  type AuthorizationOutcome,
} from "../src/application/press-awaiting-authorization";
import { startDirectSwitch } from "../src/application/direct-switch-controller";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { SessionService } from "../src/application/session-service";
import { registerMessageRouter } from "../src/background/message-router";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { PressedTarget } from "../src/domain/approval-notice";
import { extractIdentitySlotKey } from "../src/domain/session";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { PendingTransitionFailureCode } from "../src/domain/transition";
import {
  ELEVATION_PROTOCOL_VERSION,
  type ElevationResponse,
} from "../src/shared/messages";
import { validateProviderExtensionAction } from "../src/shared/provider-messages";
import { ChromeStorageProfileUsageRepository } from "../src/infrastructure/profile-usage-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import { REGULAR_WINDOW_ID } from "./verified-windows";

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const until = async (condition: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 100 && !condition(); attempt += 1)
    await new Promise((done) => setTimeout(done, 5));
};

const codeOf = (response: ElevationResponse): string | null =>
  response.ok ? null : response.code;

const refused = (code: PendingTransitionFailureCode): StartElevationResult => ({
  ok: false,
  code,
});

const sink = (events: ProviderDiagnosticEvent[]) => ({
  read: async () => [...events],
  append: async (event: ProviderDiagnosticEvent) => {
    events.push(event);
  },
  clear: async () => {
    events.length = 0;
  },
});

// The real router, with the coordinator reduced to what it answered and the
// provider reduced to whether a sign-in was asked for.
const router = (options: {
  answers: StartElevationResult[];
  authorize?: (() => Promise<AuthorizationOutcome>) | null;
  holder?: boolean;
  profiles?: Record<
    string,
    { roleName: string; accountName: string; accountRef: string }
  >;
}) => {
  const listeners: RouterListener[] = [];
  let windowOpen = true;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: RouterListener) => listeners.push(listener),
        },
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: {
        get: async (windowId: number) => {
          if (windowId === REGULAR_WINDOW_ID && windowOpen)
            return { id: windowId, incognito: false };
          throw new Error(`No window with id ${String(windowId)}`);
        },
      },
    },
  });
  const switches: DirectSwitchRequest[] = [];
  const events: ProviderDiagnosticEvent[] = [];
  let asked = 0;
  const targets: PressedTarget[] = [];
  const used: string[] = [];
  registerMessageRouter(
    {
      getActive: async () =>
        options.profiles
          ? { graph: { profilesByName: options.profiles } }
          : null,
    } as unknown as ConfigurationService,
    {},
    {
      sessions: new SessionService(),
      elevation: {
        startDirect: async (
          targetProfileName: string,
          replaceSlotKey: DirectSwitchRequest["replaceSlotKey"],
          sourceWindow: DirectSwitchRequest["sourceWindow"],
        ) => {
          switches.push({ targetProfileName, replaceSlotKey, sourceWindow });
          return options.answers.shift() ?? refused("TARGET_NOT_CONFIGURED");
        },
      } as never,
      lifecycle: {} as SessionLifecycleCoordinator,
      recordUse: (name) => used.push(name),
      pressesAwaitingSignIn:
        options.holder === false
          ? undefined
          : new PressAwaitingAuthorization((target) => {
              asked += 1;
              targets.push(target);
              return options.authorize?.() ?? null;
            }, sink(events)),
    },
  );
  let counter = 0;
  const press = (targetProfileName: string): Promise<ElevationResponse> =>
    new Promise((resolve) => {
      listeners[0]!(
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `press-${++counter}`,
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload: { targetProfileName },
        },
        {
          id: "test-extension",
          documentId: "popup-document",
          url: "chrome-extension://test-extension/popup.html",
        } as never,
        (response) => resolve(response as ElevationResponse),
      );
    });
  return {
    press,
    switches,
    events,
    targets,
    used,
    asked: () => asked,
    closeWindow: () => {
      windowOpen = false;
    },
  };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("A press that needs an Identity Center sign-in", () => {
  it("starts one sign-in, keeps the last press, and runs it once when approved", async () => {
    const signIn = deferred<AuthorizationOutcome>();
    const harness = router({
      answers: [
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
      ],
      authorize: () => signIn.promise,
    });

    expect(codeOf(await harness.press("first"))).toBe(
      "IDENTITY_CENTER_AUTHORIZATION_STARTED",
    );
    expect(codeOf(await harness.press("second"))).toBe(
      "IDENTITY_CENTER_AUTHORIZATION_STARTED",
    );
    // A second press while the approval window is open must not open another.
    expect(harness.asked()).toBe(1);
    expect(harness.targets).toEqual([
      { profileName: "first", roleName: null, account: null },
    ]);

    signIn.resolve({ ok: true });
    await until(() => harness.switches.length === 3);
    await new Promise((done) => setTimeout(done, 20));

    expect(
      harness.switches.map((request) => request.targetProfileName),
    ).toEqual(["first", "second", "second"]);
    expect(harness.switches[2]!.sourceWindow?.windowId).toBe(REGULAR_WINDOW_ID);
    expect(harness.events.map((event) => event.code)).toEqual([
      "SWITCH_ROLE_AUTHORIZATION_HELD",
      "SWITCH_ROLE_AUTHORIZATION_HELD",
      "SWITCH_ROLE_AUTHORIZATION_RESUMED",
    ]);
  });

  it("does not start a second sign-in when the resumed switch is refused again", async () => {
    const harness = router({
      answers: [
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
      ],
      authorize: async () => ({ ok: true }),
    });

    await harness.press("working");
    await until(() => harness.switches.length === 2);
    await new Promise((done) => setTimeout(done, 20));

    expect(harness.switches).toHaveLength(2);
    expect(harness.asked()).toBe(1);
  });

  it("starts nothing for a token that is unavailable right now", async () => {
    const harness = router({
      answers: [refused("SOURCE_IDENTITY_UNAVAILABLE")],
      authorize: async () => ({ ok: true }),
    });

    expect(codeOf(await harness.press("working"))).toBe(
      "SOURCE_IDENTITY_UNAVAILABLE",
    );
    expect(harness.asked()).toBe(0);
  });

  it("refuses as before when there is no connection to sign in to", async () => {
    const harness = router({
      answers: [refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED")],
      authorize: null,
    });

    expect(codeOf(await harness.press("working"))).toBe(
      "SOURCE_IDENTITY_UNAVAILABLE",
    );
  });

  it("refuses as before when no sign-in holder is wired", async () => {
    const harness = router({
      answers: [refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED")],
      holder: false,
    });

    expect(codeOf(await harness.press("working"))).toBe(
      "SOURCE_IDENTITY_UNAVAILABLE",
    );
    expect(harness.switches).toHaveLength(1);
  });

  it("names the pressed role in the sign-in it starts", async () => {
    const harness = router({
      answers: [refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED")],
      authorize: () => new Promise<AuthorizationOutcome>(() => {}),
      profiles: {
        working: {
          roleName: "ReadOnly",
          accountName: "sandbox",
          accountRef: "210987654321",
        },
      },
    });

    await harness.press("working");

    expect(harness.targets).toEqual([
      { profileName: "working", roleName: "ReadOnly", account: "sandbox" },
    ]);
  });

  it("forgets the switch when the approval window is closed", async () => {
    const dismissed = deferred<AuthorizationOutcome>();
    let attempts = 0;
    const harness = router({
      answers: [
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
      ],
      authorize: () => {
        attempts += 1;
        return attempts === 1 ? dismissed.promise : new Promise(() => {});
      },
    });

    await harness.press("working");
    dismissed.resolve({ ok: false, code: "cancelled" });
    await until(() =>
      harness.events.some(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_DROPPED",
      ),
    );

    expect(harness.switches).toHaveLength(1);
    expect(
      harness.events.find(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_DROPPED",
      )?.detail,
    ).toContain("code=cancelled");
    // Nothing held is left behind to join: the next press asks again.
    await harness.press("working");
    expect(harness.asked()).toBe(2);
  });

  it("lands at the region's home when the pressed window closed meanwhile", async () => {
    const signIn = deferred<AuthorizationOutcome>();
    const harness = router({
      answers: [refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED")],
      authorize: () => signIn.promise,
    });

    await harness.press("working");
    harness.closeWindow();
    signIn.resolve({ ok: true });
    await until(() => harness.switches.length === 2);

    expect(harness.switches[1]!.sourceWindow).toBeNull();
  });
});

describe("Counting a switch", () => {
  const started = (
    state: "awaiting_console" | "manual_fallback",
  ): StartElevationResult =>
    ({
      ok: true,
      transition: { state, consoleTabId: null },
    }) as unknown as StartElevationResult;

  it("counts in the worker, which outlives the popup the new tab closes", async () => {
    const harness = router({ answers: [started("awaiting_console")] });
    await harness.press("working");
    expect(harness.used).toEqual(["working"]);
  });

  it("counts a switch resumed after a sign-in once", async () => {
    const harness = router({
      answers: [
        refused("IDENTITY_CENTER_AUTHORIZATION_REQUIRED"),
        started("awaiting_console"),
      ],
      authorize: async () => ({ ok: true }),
    });
    await harness.press("working");
    await until(() => harness.used.length > 0);
    expect(harness.used).toEqual(["working"]);
  });

  it("does not count a refusal or a switch left to the reader", async () => {
    const harness = router({
      answers: [refused("TARGET_NOT_CONFIGURED"), started("manual_fallback")],
    });
    await harness.press("first");
    await harness.press("second");
    expect(harness.used).toEqual([]);
  });

  it("keeps both counts when two switches are recorded together", async () => {
    const stored: Record<string, unknown> = {};
    const repository = new ChromeStorageProfileUsageRepository({
      get: async () => ({ ...stored }),
      set: async (items: Record<string, unknown>) => {
        Object.assign(stored, items);
      },
    } as unknown as LocalOnlyArea);
    await Promise.all([repository.record("alpha"), repository.record("beta")]);
    expect((await repository.read()).countsByProfile).toEqual({
      alpha: 1,
      beta: 1,
    });
  });
});

describe("What the popup says about it", () => {
  it("tells the reader to approve, and raises no alert", async () => {
    const statuses: Array<{ text: string; alert: boolean }> = [];
    await startDirectSwitch("working", {
      locale: "en",
      send: async () => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r1",
        ok: false,
        code: "IDENTITY_CENTER_AUTHORIZATION_STARTED",
        transition: null,
      }),
      setStatus: (text, alert) => statuses.push({ text, alert }),
    });

    expect(statuses.at(-1)?.alert).toBe(false);
    expect(statuses.at(-1)?.text).toContain("working");
    expect(statuses.some((entry) => entry.alert)).toBe(false);
  });
});

const refusedRegistration = () => ({
  ok: false,
  status: 500,
  redirected: false,
  type: "basic",
  headers: new Headers(),
  json: async () => ({}),
});

// The sign-in a switch asks for joins one the options page already started.
// A second connect would cancel the first — the provider bumps its epoch — and
// the reader would be left approving a sign-in nobody is waiting for.
describe("Asking the provider for the sign-in", () => {
  const settings = (): ProviderIntegrationSettings => ({
    ...defaultProviderIntegrationSettings(),
    providers: [
      {
        id: "s3-config",
        name: "identity-center",
        kind: "s3",
        sources: ["identity-center"],
        enabled: true,
        region: "ap-northeast-1",
        bucket: "",
        key: "",
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://sanitized.awsapps.com/start",
          oidcRegion: "ap-northeast-1",
        },
        fetchIdentity: null,
        derivedFrom: null,
      },
    ],
  });

  const harness = async () => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          getURL: (path: string) => `chrome-extension://test-extension/${path}`,
        },
        permissions: {
          contains: async () => true,
          request: async () => true,
        },
        windows: {
          getCurrent: async () => ({}),
          create: async () => ({ id: 7 }),
          remove: async () => undefined,
          onRemoved: { addListener: () => undefined },
          onBoundsChanged: { addListener: () => undefined },
        },
        declarativeNetRequest: {
          updateDynamicRules: async () => undefined,
        },
        storage: {
          local: {
            get: async () => ({}),
            set: async () => undefined,
            remove: async () => undefined,
          },
          session: {
            get: async () => ({}),
            set: async () => undefined,
            remove: async () => undefined,
          },
        },
      },
    });
    const registrations: Array<(value: unknown) => void> = [];
    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      value: (url: string) => {
        if (String(url).includes("/client/register"))
          return new Promise((resolve) => registrations.push(resolve));
        return Promise.reject(new Error("network disabled in tests"));
      },
    });
    let runtime: ProviderAuthRuntime | null = null;
    let active: ActiveConfiguration | null = null;
    const configuration: ConfigurationRepository = {
      read: async () => active,
      write: async (value) => {
        active = value;
      },
    };
    const script: ProviderSourceScriptGateway = {
      compose: async (candidates) => ({
        ok: true,
        rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
      }),
    };
    const configurationService = new ConfigurationService(configuration);
    const seeded = await configurationService.activateProvided(
      [
        "[profile working]",
        "sso_account_id = 111122223333",
        "sso_role_name = ExampleAdmin",
        "sws_source = s3-config",
      ].join("\n"),
    );
    if (!seeded.ok) {
      throw new Error("seed configuration did not activate");
    }
    const controller = new ProviderRuntimeController(
      configurationService,
      { read: async () => settings(), write: async () => undefined },
      {
        read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
        write: async () => undefined,
      },
      {
        for: () => ({
          read: async () => runtime,
          write: async (value: ProviderAuthRuntime) => {
            runtime = value;
          },
          clear: async () => {
            runtime = null;
          },
          readLastFailure: async () => null,
          writeLastFailure: async () => undefined,
        }),
        clear: async () => {
          runtime = null;
        },
      },
      script,
      undefined,
      undefined,
      sink([]),
      {
        read: async () => [],
        write: async () => undefined,
        clear: async () => undefined,
      },
    );
    await controller.initialize();
    const fromOptions = (
      type: "CONNECT_CONFIGURATION_PROVIDER" | "CANCEL_CONFIGURATION_PROVIDER",
    ) => {
      const action = validateProviderExtensionAction(
        {
          protocolVersion: 1,
          requestId: `${type}-from-options`,
          type,
          payload: { providerId: "s3-config" },
        },
        {
          id: "test-extension",
          url: "chrome-extension://test-extension/options.html",
        },
      );
      if (!action) throw new Error("Trusted action unavailable");
      return action;
    };
    return { controller, registrations, fromOptions };
  };

  it("joins a connect already in flight instead of starting another", async () => {
    const { controller, registrations, fromOptions } = await harness();

    const connecting = controller.connect(
      fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => registrations.length === 1);
    const fromSwitch = controller.authorizeIssuing({
      profileName: "working",
      roleName: null,
      account: null,
    });
    await new Promise((done) => setTimeout(done, 20));

    expect(fromSwitch).not.toBeNull();
    expect(registrations).toHaveLength(1);

    // Settle the one connect; the switch hears the same outcome.
    registrations[0]!(refusedRegistration());
    await connecting;
    await new Promise((done) => setTimeout(done, 20));
    // A second connect would have registered again once the first was done.
    expect(registrations).toHaveLength(1);
    expect((await fromSwitch!).ok).toBe(false);
  });

  // The coordinator reports a cancelled connect as `ok`, with the phase saying
  // what happened. Read as `ok`, a closed approval window would resume the
  // switch the reader had just walked away from.
  it("does not read a cancelled sign-in as an approval", async () => {
    const { controller, registrations, fromOptions } = await harness();

    const fromSwitch = controller.authorizeIssuing({
      profileName: "working",
      roleName: null,
      account: null,
    });
    await until(() => registrations.length === 1);
    const cancelling = controller.cancel(
      fromOptions("CANCEL_CONFIGURATION_PROVIDER"),
    );
    registrations[0]!(refusedRegistration());
    await cancelling;

    expect(await fromSwitch!).toEqual({ ok: false, code: "cancelled" });
  });
});

// A popup act whose sign-in the router started answers as an ordinary answer:
// the popup redraws from the `awaiting-sign-in` record, not from a refusal.
describe("A popup act that started a sign-in", () => {
  const EXTENSION_ID = "test-extension";
  const slotKey = extractIdentitySlotKey(
    "https://working.us-east-1.console.aws.amazon.com/",
  )!;
  type Listener = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => boolean | undefined;
  const listeners: Listener[] = [];

  beforeEach(() => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: EXTENSION_ID,
          onMessage: {
            addListener: (listener: Listener) => listeners.push(listener),
          },
          getURL: (path: string) =>
            `chrome-extension://${EXTENSION_ID}/${path}`,
        },
        storage: {
          local: { get: async () => ({}), set: async () => undefined },
          session: { get: async () => ({}), set: async () => undefined },
        },
        tabs: { query: async () => [], sendMessage: async () => undefined },
        windows: {
          get: async (windowId: number) => ({ id: windowId, incognito: false }),
        },
      },
    });
  });
  afterEach(() => {
    listeners.length = 0;
  });

  const answerTo = (
    result: unknown,
  ): Promise<{ ok: boolean; sections: unknown[] }> => {
    registerMessageRouter(
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      } as never),
      {},
      {
        sessions: new SessionService(),
        elevation: {} as never,
        lifecycle: {
          locale: async () => "ja" as const,
          authorizeSessionViewCommand: async () => ({
            ok: true as const,
            binding: {} as never,
          }),
          runSessionViewCommand: async () => result,
        } as never,
      },
    );
    return new Promise((resolve) => {
      listeners[0]!(
        {
          protocolVersion: 2,
          requestId: "req-1",
          windowId: 11,
          type: "RUN_SESSION_VIEW_COMMAND",
          payload: {
            actionId: "act-1",
            kind: "RETURN_TO_WORKING_ROLE",
            target: { identitySlotKey: slotKey, activationEpoch: 1 },
            source: null,
          },
        },
        {
          id: EXTENSION_ID,
          url: `chrome-extension://${EXTENSION_ID}/popup.html`,
        } as chrome.runtime.MessageSender,
        (response) => resolve(response as { ok: boolean; sections: unknown[] }),
      );
    });
  };

  it("is answered ok with no refusal when its sign-in has started", async () => {
    const response = await answerTo({ ok: false, code: "SIGN_IN_STARTED" });

    expect(response.ok).toBe(true);
    expect(response.sections).toEqual([{ kind: "locale", locale: "ja" }]);
  });

  it("is refused when the sign-in was declined", async () => {
    const response = await answerTo({
      ok: false,
      code: "ISSUE_DECLINED",
      signInFor: "working",
    });

    expect(response.ok).toBe(false);
    expect(response.sections).toContainEqual({
      kind: "refusal",
      code: "OPERATION_REFUSED",
    });
  });
});
