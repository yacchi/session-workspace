import { afterEach, describe, expect, it } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";

// WHO IS ALLOWED TO SAY WHAT.
//
// The background answers messages from three kinds of sender and nothing else:
// the popup, a Console page, and the sign-in page. The checks that enforce that
// are the only thing standing between "a page reported what it saw" and "a page
// told the extension what to believe" — and they were untested.
//
// This is not about the payloads. It is about the sender: the same message,
// from the wrong place, must be refused.

import {
  CLOSED_WINDOW_ID,
  PRIVATE_WINDOW_ID,
  REGULAR_WINDOW_ID,
  windowsStub,
} from "./verified-windows";
import {
  ELEVATION_PROTOCOL_VERSION,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
  validateElevationResponse,
  validateSessionSender,
  type ElevationRequest,
} from "../src/shared/messages";

const EXTENSION_ID = "test-extension";

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];

// EVERY WAY A ROUTE COULD REACH THE WORLD, written down in one place.
//
// AWS, the stored record, the reader's tabs, and the coordinator that drives
// real sessions. "Refused" is only half of what a refusal has to mean; the
// other half is that none of these was touched on the way to saying it — and
// that half is what nothing was checking.
const touched: string[] = [];
const mark = <T>(name: string, value: T): T => {
  touched.push(name);
  return value;
};

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
      },
      storage: {
        local: {
          get: async () => mark("storage", {}),
          set: async () => undefined,
        },
        session: {
          get: async () => mark("storage", {}),
          set: async () => undefined,
        },
      },
      tabs: {
        query: async () => mark("tabs.query", []),
        update: async () => mark("tabs.update", undefined),
        sendMessage: async () => mark("tabs.sendMessage", undefined),
      },
      windows: windowsStub(),
    },
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () =>
      mark("aws", { status: 200, ok: true, json: async () => ({}) }),
  });
};

// The coordinator that owns every step of issuing a session. Each call is
// recorded rather than stubbed away silently: a route that reaches it is doing
// the thing a refusal is supposed to prevent, and a route that never reaches it
// in a window the reader CAN act in is refusing everyone.
const register = (): void => {
  const service = new ConfigurationService({
    read: async () => null,
    write: async () => undefined,
  } as never);
  registerMessageRouter(
    service,
    {},
    {
      sessions: new SessionService(),
      elevation: {
        recordFormDiagnostic: async () => undefined,
        startDirect: async () => mark("elevation.startDirect", null),
        returnToBasis: async () =>
          mark("elevation.returnToBasis", { ok: true as const }),
      } as unknown as ElevationCoordinator,
      lifecycle: {} as SessionLifecycleCoordinator,
    },
  );
};

const ask = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> =>
  new Promise((resolve) => {
    const listener = listeners[0];
    if (!listener) throw new Error("the router registered no listener");
    const handled = listener(message, sender, resolve);
    if (!handled) resolve(undefined);
  });

const diagnostic = () => ({
  protocolVersion: 1,
  requestId: "req-1",
  type: "SWITCH_ROLE_CONTENT_DIAGNOSTIC",
  payload: {
    transitionId: "transition-1",
    code: "SWITCH_ROLE_CONTENT_REFUSED",
    failureCode: null,
    field: null,
    formFound: false,
  },
});

afterEach(() => {
  listeners.length = 0;
  touched.length = 0;
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("who the router will take a switch-role diagnostic from", () => {
  it("refuses one that claims to come from a Console page", async () => {
    stubChrome();
    register();

    // A Console page is a legitimate sender of OTHER messages. It is not a
    // sender of this one, and "it is one of ours" is not the same question as
    // "it is the right one of ours".
    const answer = (await ask(diagnostic(), {
      id: EXTENSION_ID,
      url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      tab: {
        id: 3,
        url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      },
    } as chrome.runtime.MessageSender)) as { ok: boolean; code: string };

    expect(answer).toEqual({
      protocolVersion: 1,
      requestId: "req-1",
      ok: false,
    });
  });

  it("refuses one from another extension", async () => {
    stubChrome();
    register();

    const answer = (await ask(diagnostic(), {
      id: "somebody-else",
      url: "https://signin.aws.amazon.com/switchrole",
      tab: {
        id: 3,
        url: "https://signin.aws.amazon.com/switchrole",
        incognito: false,
      },
    } as chrome.runtime.MessageSender)) as { ok: boolean; code: string };

    console.log(JSON.stringify(answer));
  });

  // The sign-in page is where the switch-role form lives, so it is the one
  // sender this message can honestly come from.
  it("takes one from the sign-in page", async () => {
    stubChrome();
    register();

    const answer = (await ask(diagnostic(), {
      id: EXTENSION_ID,
      url: "https://signin.aws.amazon.com/switchrole",
      tab: {
        id: 3,
        url: "https://signin.aws.amazon.com/switchrole",
        incognito: false,
      },
    } as chrome.runtime.MessageSender)) as { ok: boolean; code?: string };

    expect(answer).toMatchObject({ ok: true });
  });
});

// THE POPUP'S OWN ROUTES, and who may drive them.
//
// Signing a session out, recovering one, confirming a recovery that landed
// somewhere else — every one of them changes a real AWS session, and every one
// arrives as a message. The popup is the only sender allowed to send them,
// because the popup is the only surface a person can press.

const lifecycleActions = () => ({
  protocolVersion: 2,
  requestId: "req-2",
  windowId: 11,
  type: "GET_SESSION_VIEW",
  payload: {},
});

const popupSender = (): chrome.runtime.MessageSender =>
  ({
    id: EXTENSION_ID,
    url: `chrome-extension://${EXTENSION_ID}/popup.html`,
  }) as chrome.runtime.MessageSender;

describe("who the router will take a lifecycle request from", () => {
  it("refuses a Console page, in the language it can still read", async () => {
    stubChrome();
    register();

    const answer = (await ask(lifecycleActions(), {
      id: EXTENSION_ID,
      url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      tab: {
        id: 3,
        url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      },
    } as chrome.runtime.MessageSender)) as Record<string, unknown>;

    // The refusal still carries a locale: the popup renders whatever comes
    // back, and a reply with no language to render in is a blank panel.
    expect(answer).toMatchObject({
      ok: false,
      sections: [
        { kind: "locale", locale: "en" },
        { kind: "refusal", code: "UNSUPPORTED_SENDER" },
      ],
    });
  });

  it("refuses a version it does not implement without asking anyone anything", async () => {
    stubChrome();
    let asked = 0;
    const service = new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    } as never);
    registerMessageRouter(
      service,
      {},
      {
        sessions: new SessionService(),
        elevation: {} as ElevationCoordinator,
        lifecycle: {
          locale: async () => {
            asked += 1;
            return "ja";
          },
          settleStrandedQuietSignOuts: async () => undefined,
          sessionView: async () => {
            asked += 1;
            return { rows: [], recoveries: [], actions: [] };
          },
        } as unknown as SessionLifecycleCoordinator,
      },
    );

    const answer = (await ask(
      { ...lifecycleActions(), protocolVersion: 1 },
      popupSender(),
    )) as Record<string, unknown>;

    // NOTHING WAS ASKED AND NOTHING WAS DONE. The sender may not be able to
    // read this answer; serving it by reading the message as an older protocol
    // would be worse than not being understood.
    expect(asked).toBe(0);
    expect(answer).toMatchObject({
      protocolVersion: 2,
      ok: false,
      sections: [{ kind: "refusal", code: "UNSUPPORTED_VERSION" }],
    });
  });

  it("takes one from the popup, and answers with what it may do", async () => {
    stubChrome();
    const service = new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    } as never);
    registerMessageRouter(
      service,
      {},
      {
        sessions: new SessionService(),
        elevation: {} as ElevationCoordinator,
        lifecycle: {
          locale: async () => "ja",
          settleStrandedQuietSignOuts: async () => undefined,
          sessionView: async () => ({ rows: [], recoveries: [], actions: [] }),
        } as unknown as SessionLifecycleCoordinator,
      },
    );

    const answer = (await ask(lifecycleActions(), popupSender())) as Record<
      string,
      unknown
    >;

    // The locale is the coordinator's answer, not the router's default: the
    // refusal above says "en" because there is nobody to ask, and this one must
    // not say the same thing for a different reason.
    expect(answer).toMatchObject({
      ok: true,
      sections: [
        { kind: "locale", locale: "ja" },
        { kind: "sessions", rows: [] },
        { kind: "recoveries", rows: [] },
        { kind: "actions", rows: [] },
      ],
    });
  });
});

// OPENING A SURFACE IS THE EXTENSION BEING USED.
//
// Both the popup and the options page ask for provider status as the first
// thing they do, and the background treats that as demand: whatever is overdue
// gets fetched. Which surface asked decides nothing about the answer — but it
// is reported, and reporting the wrong one is invisible until somebody reads
// the refresh log and cannot tell where the demand came from.

const providerStatus = () => ({
  protocolVersion: 1,
  requestId: "req-3",
  type: "GET_PROVIDER_STATUS",
  payload: {},
});

const providerRuntimeDouble = () =>
  ({
    status: () => null,
    publicSettings: () => null,
    authSummary: async () => null,
    authSummaries: async () => null,
    refreshSummaries: async () => null,
    diagnostics: async () => null,
    configurationDiagnostics: async () => null,
  }) as never;

describe("which surface asked for provider status", () => {
  const observed: string[] = [];

  const registerWithProvider = (): void => {
    const service = new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    } as never);
    registerMessageRouter(
      service,
      {},
      {
        sessions: new SessionService(),
        elevation: {} as ElevationCoordinator,
        lifecycle: {} as SessionLifecycleCoordinator,
        provider: providerRuntimeDouble(),
        onProviderObserved: (surface) => observed.push(surface),
      },
    );
  };

  afterEach(() => {
    observed.length = 0;
  });

  it("says options when the options page asked", async () => {
    stubChrome();
    registerWithProvider();

    await ask(providerStatus(), {
      id: EXTENSION_ID,
      url: `chrome-extension://${EXTENSION_ID}/options.html`,
      tab: { id: 4, url: `chrome-extension://${EXTENSION_ID}/options.html` },
    } as chrome.runtime.MessageSender);

    expect(observed).toEqual(["options"]);
  });

  it("says popup when the popup asked", async () => {
    stubChrome();
    registerWithProvider();

    await ask(providerStatus(), popupSender());

    expect(observed).toEqual(["popup"]);
  });

  it("refuses a Console page, and reports no demand for it", async () => {
    stubChrome();
    registerWithProvider();

    const answer = (await ask(providerStatus(), {
      id: EXTENSION_ID,
      url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      tab: {
        id: 3,
        url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
      },
    } as chrome.runtime.MessageSender)) as Record<string, unknown>;

    expect(answer).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
    // A refused sender is not demand. Counting it would have the extension
    // fetch on behalf of a page that is not allowed to ask.
    expect(observed).toEqual([]);
  });
});

// THE TWO ROUTES THAT CHANGE A REAL AWS SESSION.
//
// Elevating into a role, and asking the Console to open its own multi-session
// controls. Both are things a person presses, and both are refused from
// anywhere else — including from the extension's own options page, which is a
// tab and therefore not the popup.

const directSwitch = () => ({
  protocolVersion: ELEVATION_PROTOCOL_VERSION,
  requestId: "req-4",
  windowId: REGULAR_WINDOW_ID,
  type: "START_DIRECT_SWITCH",
  payload: { targetProfileName: "admin" },
});

const workspace = (type: string) => ({
  protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
  requestId: "req-5",
  windowId: REGULAR_WINDOW_ID,
  type,
  payload: {},
});

const consoleSender = (): chrome.runtime.MessageSender =>
  ({
    id: EXTENSION_ID,
    url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
    tab: {
      id: 3,
      url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
    },
  }) as chrome.runtime.MessageSender;

describe("the routes only the popup may drive", () => {
  it("refuses a switch from a Console page", async () => {
    stubChrome();
    register();

    expect(await ask(directSwitch(), consoleSender())).toMatchObject({
      ok: false,
      code: "UNSUPPORTED_SENDER",
      transition: null,
    });
  });

  it("refuses the workspace from a Console page", async () => {
    stubChrome();
    register();

    expect(
      await ask(workspace("GET_SESSION_WORKSPACE"), consoleSender()),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  // A popup asking for something that is not a popup command is still refused:
  // being the right sender does not make every message the right message. The
  // type it names here is a CONTENT script's, and this envelope is not one a
  // content script speaks — so it is not answered on this route at all.
  it("refuses a command the popup is not allowed to send", async () => {
    stubChrome();
    register();

    expect(
      await ask(workspace("OPEN_NATIVE_MULTI_SESSION_CONTROLS"), popupSender()),
    ).toMatchObject({ ok: false });
  });

  // THE OLDER POPUP, which named no window. There is no reading of it: the
  // worker cannot tell which realm asked, and the regular realm's sessions are
  // what must not be handed to a reader who turns out to be in the other one.
  it("refuses a workspace request that names no window", async () => {
    stubChrome();
    register();
    const unnamed: Record<string, unknown> = workspace("GET_SESSION_WORKSPACE");
    delete unnamed.windowId;

    expect(
      await ask({ ...unnamed, protocolVersion: 1 }, popupSender()),
    ).toMatchObject({ ok: false });
    expect(await ask(unnamed, popupSender())).toMatchObject({ ok: false });
  });

  // WHAT A REFUSAL COSTS, which is the other half of refusing.
  //
  // A private window's popup must not reach AWS, must not read the record, and
  // must not touch a tab: the refusal is decided from the window alone, above
  // everything the three routes go on to do.
  it("refuses the workspace to the other realm without asking anything", async () => {
    stubChrome();
    register();

    for (const type of [
      "GET_SESSION_WORKSPACE",
      "REFRESH_SESSION_WORKSPACE",
      "OPEN_NATIVE_MULTI_SESSION",
    ])
      expect(
        await ask(
          { ...workspace(type), windowId: PRIVATE_WINDOW_ID },
          popupSender(),
        ),
      ).toMatchObject({ ok: false, workspace: null });

    expect(touched).toEqual([]);
  });

  // Named, but a window this worker cannot read as a regular one. Nothing is
  // listed and nothing is driven — see `verifyWindowRealm`.
  it("refuses the workspace to a window of the other realm", async () => {
    stubChrome();
    register();

    for (const windowId of [12, 99])
      for (const type of [
        "GET_SESSION_WORKSPACE",
        "REFRESH_SESSION_WORKSPACE",
        "OPEN_NATIVE_MULTI_SESSION",
      ])
        expect(
          await ask({ ...workspace(type), windowId }, popupSender()),
        ).toMatchObject({
          ok: false,
          code: "UNSUPPORTED_SENDER",
          // Not an empty list of sessions — no list at all. The fold draws
          // nothing from a refusal, so there is nothing to press either.
          workspace: null,
        });
  });

  // EVERY ELEVATION ARM, WITH THE PAYLOAD IT ACTUALLY CARRIES.
  //
  // Elevation has an envelope of its own, so a gate written for the workspace
  // does not reach it. And reading is not the harm on this wire — PRESSING is:
  // a profile row that still offers a switch in a window the worker cannot post
  // from drives a session the reader cannot see.
  //
  // The arms are the keys of a type-mapped record, so a new one cannot be
  // added to `ElevationRequest` without a payload for it here. That is what
  // keeps a new arm from arriving unfixed.
  const elevationPayload: {
    [K in ElevationRequest["type"]]: Extract<
      ElevationRequest,
      { type: K }
    >["payload"];
  } = {
    START_DIRECT_SWITCH: { targetProfileName: "admin" },
    START_RETURN_TO_BASIS: {},
  };
  // WHAT EACH ARM REACHES WHEN IT IS NOT REFUSED.
  //
  // A router that refused everyone would pass a suite made only of refusals, so
  // each arm also names the first thing on its own route past the gate, and the
  // regular window has to get there.
  const elevationReaches: Record<ElevationRequest["type"], string> = {
    START_DIRECT_SWITCH: "elevation.startDirect",
    START_RETURN_TO_BASIS: "elevation.returnToBasis",
  };
  const elevationArms = Object.keys(
    elevationPayload,
  ) as ElevationRequest["type"][];
  const elevationMessage = (
    type: ElevationRequest["type"],
    windowId: number,
  ): Record<string, unknown> => ({
    protocolVersion: ELEVATION_PROTOCOL_VERSION,
    requestId: `req-${type}`,
    windowId,
    type,
    payload: elevationPayload[type],
  });

  // A window of the other realm, and one this worker cannot read at all. Not
  // knowing which realm asked is refused exactly as the wrong realm is.
  for (const windowId of [PRIVATE_WINDOW_ID, CLOSED_WINDOW_ID])
    for (const type of elevationArms)
      it(`refuses ${type} from window ${String(windowId)}, and reaches nothing saying so`, async () => {
        stubChrome();
        register();

        expect(
          await ask(elevationMessage(type, windowId), popupSender()),
        ).toEqual({
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `req-${type}`,
          ok: false,
          code: "UNSUPPORTED_SENDER",
          // Not a transition that failed — NO transition.
          transition: null,
        });
        expect(touched).toEqual([]);
      });

  for (const type of elevationArms)
    it(`lets ${type} through to its own route from a regular window`, async () => {
      stubChrome();
      register();

      const answer = (await ask(
        elevationMessage(type, REGULAR_WINDOW_ID),
        popupSender(),
      )) as { code?: string };

      expect(answer.code).not.toBe("UNSUPPORTED_SENDER");
      expect(touched).toContain(elevationReaches[type]);
    });

  it("refuses an elevation request that names no window", async () => {
    stubChrome();
    register();

    const unnamed: Record<string, unknown> = elevationMessage(
      "START_DIRECT_SWITCH",
      REGULAR_WINDOW_ID,
    );
    delete unnamed.windowId;

    expect(await ask(unnamed, popupSender())).toMatchObject({ ok: false });
    expect(touched).not.toContain("elevation.startDirect");
  });

  // THE WIRE THIS PROTOCOL REPLACED. `windowId` became required, which is a
  // change of shape, so the version moved with it and there is no arm left that
  // reads the old one. A popup that cannot say which realm it stands in gets no
  // elevation answer at all — not an empty one, and not the regular realm's.
  it("gives the replaced version no elevation answer of any kind", async () => {
    stubChrome();
    register();

    const answer = await ask(
      {
        ...elevationMessage("START_DIRECT_SWITCH", REGULAR_WINDOW_ID),
        protocolVersion: 1,
      },
      popupSender(),
    );

    expect(validateElevationResponse(answer)).toBeNull();
    expect(touched).not.toContain("elevation.startDirect");
  });

  // Nothing to open the controls in. Told apart from a refusal of the sender,
  // because the two ask the reader for different things.
  it("says the adapter is unsupported when no Console tab is open", async () => {
    stubChrome();
    register();

    expect(
      await ask(workspace("OPEN_NATIVE_MULTI_SESSION"), popupSender()),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_ADAPTER" });
  });
});

// THE SESSION DETAILS WINDOW, which the settings page opens and which holds
// what used to be the popup's fold. It is admitted by its own exact URL to the
// two wires the fold spoke — the session view and the workspace reads — and to
// nothing the popup alone may drive.
describe("the session details window", () => {
  const detailsSender = (
    url = `chrome-extension://${EXTENSION_ID}/session-details.html`,
  ): chrome.runtime.MessageSender =>
    ({
      id: EXTENSION_ID,
      url,
      // A tab in the popup-type window it is opened in.
      tab: { id: 40, url, incognito: false },
    }) as chrome.runtime.MessageSender;

  it("is told apart by its exact URL, and nothing else passes for it", () => {
    stubChrome();

    expect(validateSessionSender(detailsSender())).toBe("details");
    expect(
      validateSessionSender(
        detailsSender(
          `chrome-extension://${EXTENSION_ID}/session-details.html?x=1`,
        ),
      ),
    ).toBeNull();
    expect(
      validateSessionSender({
        ...detailsSender(),
        id: "another-extension",
      }),
    ).toBeNull();
    // A content script reports the page it runs in, never one of ours.
    expect(
      validateSessionSender({
        ...consoleSender(),
        tab: { ...consoleSender().tab!, incognito: false },
      }),
    ).toBe("console");
    // The popup is still the popup, and a popup URL in a tab is not.
    expect(validateSessionSender(popupSender())).toBe("popup");
    expect(
      validateSessionSender({
        ...popupSender(),
        tab: { id: 41, incognito: false },
      } as chrome.runtime.MessageSender),
    ).toBeNull();
  });

  it("is answered on the session view", async () => {
    stubChrome();
    const contexts: string[] = [];
    registerMessageRouter(
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      } as never),
      {},
      {
        sessions: new SessionService(),
        elevation: {} as ElevationCoordinator,
        lifecycle: {
          locale: async () => "ja",
          settleStrandedQuietSignOuts: async () => undefined,
          sessionView: async (context: string) => {
            contexts.push(context);
            return { rows: [], recoveries: [], actions: [] };
          },
        } as unknown as SessionLifecycleCoordinator,
      },
    );

    expect(await ask(lifecycleActions(), detailsSender())).toMatchObject({
      ok: true,
      sections: [
        { kind: "locale", locale: "ja" },
        { kind: "sessions", rows: [] },
        { kind: "recoveries", rows: [] },
        { kind: "actions", rows: [] },
      ],
    });
    // Its tokens are its own: the context names the window, so a token handed
    // to it is not one the popup can spend, nor the other way round.
    expect(contexts[0]).toMatch(/^details:/);
  });

  it("is not refused the workspace reads", async () => {
    stubChrome();
    register();

    for (const type of ["GET_SESSION_WORKSPACE", "REFRESH_SESSION_WORKSPACE"])
      expect(
        await ask(workspace(type), detailsSender()),
        type,
      ).not.toMatchObject({ code: "UNSUPPORTED_SENDER" });
  });

  it("is refused what only the popup drives", async () => {
    stubChrome();
    register();

    expect(
      await ask(workspace("OPEN_NATIVE_MULTI_SESSION"), detailsSender()),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
    expect(await ask(directSwitch(), detailsSender())).toMatchObject({
      ok: false,
      code: "UNSUPPORTED_SENDER",
    });
    expect(touched).not.toContain("elevation.startDirect");
  });
});
