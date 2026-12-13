import { afterEach, describe, expect, it } from "vitest";

import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type { IdentityCenterBase } from "../src/domain/console-federation";

// WHAT THE DEVELOPMENT SURFACE MAY SAY, and what it may not.
//
// The constant is replaced at BUILD time, so a single run of the suite can
// only see one side of it. `pnpm run test` sees `false` and checks the
// released behaviour: the surface is nobody, and its messages are refused.
// `pnpm run test:dev-surface` sets the flag and checks the other side.
//
// Both halves matter, and for different reasons. If the released half broke,
// an extension page would gain a route it should not have. If the development
// half broke, nothing would be reachable without the popup — which is what
// happened: `fromDevSurface` also required `!sender.tab`, and the options page
// IS a tab, so every message it ever sent was refused. Nothing in the suite
// looked, because the suite only ever ran the released half.

import {
  ELEVATION_PROTOCOL_VERSION,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
} from "../src/shared/messages";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

const EXTENSION_ID = "test-extension";
const DEV_BUILD = __ARW_DEV_SURFACE__;

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];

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
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      tabs: { query: async () => [], sendMessage: async () => undefined },
      windows: windowsStub(),
    },
  });
};

const register = (
  extra: {
    identityCenterBase?: { read(): Promise<IdentityCenterBase | null> };
  } = {},
): void => {
  listeners.length = 0;
  registerMessageRouter(
    new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    } as never),
    {},
    {
      sessions: new SessionService(),
      elevation: {
        startDirect: async () => ({
          ok: false,
          code: "CONFIGURATION_UNAVAILABLE",
        }),
      } as unknown as ElevationCoordinator,
      lifecycle: {} as unknown as SessionLifecycleCoordinator,
      ...extra,
    },
  );
};

const ask = (message: unknown, sender: chrome.runtime.MessageSender) =>
  new Promise<Record<string, unknown>>((resolve) => {
    for (const listener of listeners) {
      const answered = listener(
        message,
        sender,
        resolve as (response: unknown) => void,
      );
      if (answered !== undefined) return;
    }
    resolve({});
  });

// The options page as Chrome actually presents it: a sender WITH a tab, since
// that is what an options page is.
const devSender = (): chrome.runtime.MessageSender =>
  ({
    id: EXTENSION_ID,
    url: `chrome-extension://${EXTENSION_ID}/options.html`,
    tab: { id: 7, url: `chrome-extension://${EXTENSION_ID}/options.html` },
  }) as chrome.runtime.MessageSender;

const BASE: IdentityCenterBase = {
  accountId: "111122223333",
  roleName: "ExampleAdmin",
  sessionName: "example-session",
};

const identityRequest = () => ({
  protocolVersion: 1,
  requestId: "dev-identity",
  type: "GET_IDENTITY_CENTER_BASE",
});

const request = (type: string) => ({
  protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
  requestId: `dev-${type}`,
  windowId: REGULAR_WINDOW_ID,
  type,
  payload: {},
});

afterEach(() => {
  listeners.length = 0;
});

describe.skipIf(DEV_BUILD)("In a released build the surface is nobody", () => {
  it("refuses to read the workspace for it", async () => {
    stubChrome();
    register();

    expect(
      await ask(request("GET_SESSION_WORKSPACE"), devSender()),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  it("refuses to start a switch for it", async () => {
    stubChrome();
    register();

    expect(
      await ask(
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: "dev-elevation",
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload: { targetProfileName: "anything" },
        },
        devSender(),
      ),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });
});

describe.skipIf(!DEV_BUILD)("In a development build it may read", () => {
  // An options page HAS a tab. Requiring its absence refused everything this
  // surface sent, and the refusal named the sender rather than the condition,
  // so it read as "this route is popup-only by design".
  it("reads the workspace, tab and all", async () => {
    stubChrome();
    register();

    expect(
      await ask(request("GET_SESSION_WORKSPACE"), devSender()),
    ).toMatchObject({ ok: true });
  });

  // Reading is not doing. This one activates a tab and puts AWS's own dialog
  // in front of whoever is looking, and the whole point of this surface is to
  // be driven while nobody is.
  it("still refuses to open the native controls", async () => {
    stubChrome();
    register();

    expect(
      await ask(request("OPEN_NATIVE_MULTI_SESSION"), devSender()),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  // A page that is not ours, with the same shape, is still nobody.
  it("refuses another extension's options page", async () => {
    stubChrome();
    register();

    expect(
      await ask(request("GET_SESSION_WORKSPACE"), {
        id: "somebody-else",
        url: "chrome-extension://somebody-else/options.html",
        tab: { id: 8, url: "chrome-extension://somebody-else/options.html" },
      } as chrome.runtime.MessageSender),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });
});

describe("The options page reads the signed-in identity in every build", () => {
  it("reads the signed-in identity for the options page", async () => {
    stubChrome();
    register({ identityCenterBase: { read: async () => BASE } });

    expect(await ask(identityRequest(), devSender())).toEqual({
      protocolVersion: 1,
      requestId: "dev-identity",
      ok: true,
      base: BASE,
    });
  });

  it("answers null for the identity when nothing has been observed", async () => {
    stubChrome();
    register({ identityCenterBase: { read: async () => null } });

    expect(await ask(identityRequest(), devSender())).toEqual({
      protocolVersion: 1,
      requestId: "dev-identity",
      ok: true,
      base: null,
    });
  });

  it("answers temporarily unavailable when the identity read fails", async () => {
    stubChrome();
    register({
      identityCenterBase: {
        read: async () => {
          throw new Error("storage gone");
        },
      },
    });

    expect(await ask(identityRequest(), devSender())).toMatchObject({
      ok: false,
      code: "TEMPORARILY_UNAVAILABLE",
    });
  });

  it("refuses another extension's options page for the identity", async () => {
    stubChrome();
    register({ identityCenterBase: { read: async () => BASE } });

    expect(
      await ask(identityRequest(), {
        id: "somebody-else",
        url: "chrome-extension://somebody-else/options.html",
        tab: { id: 8, url: "chrome-extension://somebody-else/options.html" },
      } as chrome.runtime.MessageSender),
    ).toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });
});
