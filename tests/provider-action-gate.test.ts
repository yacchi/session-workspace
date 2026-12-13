import { afterEach, describe, expect, it, vi } from "vitest";

import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";

// THE GATE IN FRONT OF THE PROVIDER ACTIONS.
//
// Connecting, fetching, disconnecting and cancelling all reach outside the
// browser with the reader's credentials, so what may ask for one is the first
// question and not an afterthought. Every refusal below is the gate working;
// none of them is a failure to report to anybody.
//
// Answered with a SHAPE, always — `protocolVersion`, `requestId`, `ok`, `code`,
// `status`, `settings`. A refusal that answered with nothing would leave the
// popup waiting on a promise Chrome settles as `undefined`, which reads as the
// extension having gone away.

type RouterListener = (
  message: unknown,
  sender: unknown,
  sendResponse: (response: unknown) => void,
) => boolean;

import {
  PRIVATE_WINDOW_ID,
  REGULAR_WINDOW_ID,
  windowsStub,
} from "./verified-windows";
import { ELEVATION_PROTOCOL_VERSION } from "../src/shared/messages";

const popupSender = {
  id: "test-extension",
  documentId: "popup-document",
  url: "chrome-extension://test-extension/popup.html",
};

const router = (provider?: unknown) => {
  const listeners: RouterListener[] = [];
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      onMessage: {
        addListener: (listener: RouterListener) => listeners.push(listener),
      },
    },
    tabs: { query: async () => [] },
    storage: {
      local: { get: async () => ({}), set: async () => undefined },
      session: { get: async () => ({}), set: async () => undefined },
    },
  });
  const service = new ConfigurationService({
    read: async () => null,
    write: async () => undefined,
  });
  registerMessageRouter(service, {}, {
    sessions: new SessionService(),
    elevation: {} as ElevationCoordinator,
    lifecycle: {} as SessionLifecycleCoordinator,
    ...(provider === undefined ? {} : { provider }),
  } as never);
  const send = (message: unknown, sender: unknown = popupSender) =>
    new Promise<Record<string, unknown>>((resolve) => {
      if (!listeners[0]) throw new Error("router listener was not registered");
      listeners[0](message, sender, (response) =>
        resolve(response as Record<string, unknown>),
      );
    });
  return { send };
};

const connect = {
  protocolVersion: 1,
  requestId: "provider-1",
  type: "CONNECT_CONFIGURATION_PROVIDER",
  payload: { providerId: "s3-one" },
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("A provider action asked for when nothing can carry it out", () => {
  it("is refused by name, with a shape the popup can read", async () => {
    const { send } = router();

    await expect(send(connect)).resolves.toEqual({
      protocolVersion: 1,
      requestId: "provider-1",
      ok: false,
      code: "UNSUPPORTED_SENDER",
      status: null,
      settings: null,
    });
  });
});

describe("A provider action asked for by something that is not the extension", () => {
  const status = { connections: [], failureCode: null };
  const providerRuntime = {
    status: () => status,
    connect: async () => ({ ok: true, status }),
    fetch: async () => ({ ok: true, status }),
    disconnect: async () => ({ ok: true, status }),
    cancel: async () => ({ ok: true, status }),
  };

  // A Console page is not the popup. It shares the browser and nothing else,
  // and a page that could start a connection could start one the reader did not
  // ask for, against a provider they did not choose.
  it("is refused when it came from a tab", async () => {
    const { send } = router(providerRuntime);

    await expect(
      send(connect, {
        id: "test-extension",
        tab: { id: 7 },
        url: "https://console.aws.amazon.com/",
      }),
    ).resolves.toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  it("is refused when it came from another extension", async () => {
    const { send } = router(providerRuntime);

    await expect(
      send(connect, {
        id: "somebody-else",
        documentId: "their-document",
        url: "chrome-extension://somebody-else/popup.html",
      }),
    ).resolves.toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  it("carries out the action when the popup asked", async () => {
    const { send } = router(providerRuntime);

    await expect(send(connect)).resolves.toMatchObject({
      requestId: "provider-1",
      ok: true,
      code: null,
      status,
    });
  });

  // The provider's own answer, not this layer's opinion of it. A refusal that
  // arrived with a reason keeps the reason.
  it("hands back the failure the provider named", async () => {
    const refused = { connections: [], failureCode: "PROVIDER_UNREACHABLE" };
    const { send } = router({
      ...providerRuntime,
      connect: async () => ({ ok: false, status: refused }),
    });

    await expect(send(connect)).resolves.toMatchObject({
      ok: false,
      code: "PROVIDER_UNREACHABLE",
      status: refused,
    });
  });

  it("routes each action to its own operation", async () => {
    const called: string[] = [];
    const record =
      (name: string) =>
      async (): Promise<{ ok: true; status: typeof status }> => {
        called.push(name);
        return { ok: true, status };
      };
    const { send } = router({
      status: () => status,
      connect: record("connect"),
      fetch: record("fetch"),
      disconnect: record("disconnect"),
      cancel: record("cancel"),
    });

    // A REQUEST ID EACH. The router replays a repeated one rather than running
    // it twice — which is the point of the replay, and which would have made
    // this read as "only connect ever ran".
    for (const [index, type] of [
      "CONNECT_CONFIGURATION_PROVIDER",
      "FETCH_CONFIGURATION_PROVIDER",
      "DISCONNECT_CONFIGURATION_PROVIDER",
      "CANCEL_CONFIGURATION_PROVIDER",
    ].entries())
      await send({ ...connect, requestId: `provider-${index}`, type });

    expect(called).toEqual(["connect", "fetch", "disconnect", "cancel"]);
  });
});

// THE PRESS ON THE RESUME PROMPT, and what stops it being anything else.
//
// This is the one message a Console PAGE may send that makes the extension act
// on a session. A page is not trusted: it names the slot it is showing, and the
// worker checks that claim against the tab the message actually came from. What
// is then done about that slot comes from what the extension already recorded,
// never from the request.
describe("A Console page asking to resume its own role", () => {
  const SLOT = "console.aws.amazon.com|222222222222-old";
  const consoleUrl =
    "https://222222222222-old.us-east-1.console.aws.amazon.com/ec2";
  const consoleSender = {
    id: "test-extension",
    tab: { id: 7, url: consoleUrl, incognito: false },
    url: consoleUrl,
  };
  const resume = {
    protocolVersion: 1,
    requestId: "resume-1",
    type: "START_CONSOLE_RESUME",
    payload: { identitySlotKey: SLOT },
  };

  const routerWithLifecycle = () => {
    const asked: Array<{ tabId: number; slot: string }> = [];
    const listeners: RouterListener[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: RouterListener) => listeners.push(listener),
        },
      },
      tabs: { query: async () => [] },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    });
    registerMessageRouter(
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      }),
      {},
      {
        sessions: new SessionService(),
        elevation: {} as ElevationCoordinator,
        lifecycle: {
          resumeFromConsolePress: async (tabId: number, slot: string) => {
            asked.push({ tabId, slot });
            return { state: "resumed" };
          },
        } as unknown as SessionLifecycleCoordinator,
      } as never,
    );
    const send = (message: unknown, sender: unknown) =>
      new Promise<Record<string, unknown>>((resolve) => {
        listeners[0]?.(message, sender, (response) =>
          resolve(response as Record<string, unknown>),
        );
      });
    return { send, asked };
  };

  it("is carried out for the slot the asking tab is showing", async () => {
    const { send, asked } = routerWithLifecycle();

    await expect(send(resume, consoleSender)).resolves.toMatchObject({
      ok: true,
    });
    expect(asked).toEqual([{ tabId: 7, slot: SLOT }]);
  });

  // The claim is checked against the tab. A Console page naming SOMEBODY ELSE'S
  // slot is asking the extension to act on a session it cannot see.
  it("is refused when the slot is not the one that tab is showing", async () => {
    const { send, asked } = routerWithLifecycle();

    await expect(
      send(
        {
          ...resume,
          payload: { identitySlotKey: "console.aws.amazon.com|999999999999-x" },
        },
        consoleSender,
      ),
    ).resolves.toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });

  it("is refused from the popup and from a page that is not a Console", async () => {
    const { send, asked } = routerWithLifecycle();

    await expect(send(resume, popupSender)).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      send(resume, {
        id: "test-extension",
        tab: { id: 7, url: "https://example.com/" },
        url: "https://example.com/",
      }),
    ).resolves.toMatchObject({ ok: false });
    expect(asked).toEqual([]);
  });
});

// THE OTHER TWO GATES IN THE ROUTER, and the same question at each: what may
// ask for this, and what happens to a request that may not.
//
// Both were uncovered. A gate nobody exercises is a gate nobody notices
// loosening.
describe("The gates on the remaining router messages", () => {
  const signinUrl =
    "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=Role";
  const signinSender = {
    id: "test-extension",
    tab: { id: 9, url: signinUrl, incognito: false },
    url: signinUrl,
  };
  const evidence = {
    protocolVersion: 1,
    requestId: "evidence-1",
    type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
    payload: {
      transitionId: "t-1",
      valid: true,
      sourceIdentitySlotKey: null,
      failureCode: null,
    },
  };
  const elevation = {
    protocolVersion: ELEVATION_PROTOCOL_VERSION,
    requestId: "elevation-1",
    windowId: REGULAR_WINDOW_ID,
    type: "START_DIRECT_SWITCH",
    payload: { targetProfileName: "base" },
  };

  const routerWith = () => {
    const recorded: number[] = [];
    const listeners: RouterListener[] = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: RouterListener) => listeners.push(listener),
        },
      },
      tabs: { query: async () => [] },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    });
    registerMessageRouter(
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      }),
      {},
      {
        sessions: new SessionService(),
        elevation: {
          startDirect: async () => ({
            ok: false,
            code: "CONFIGURATION_UNAVAILABLE",
          }),
        } as unknown as ElevationCoordinator,
        lifecycle: {
          recordManualSubmitEvidence: async (tabId: number) => {
            recorded.push(tabId);
            return true;
          },
        } as unknown as SessionLifecycleCoordinator,
      } as never,
    );
    const send = (message: unknown, sender: unknown) =>
      new Promise<Record<string, unknown>>((resolve) => {
        listeners[0]?.(message, sender, (response) =>
          resolve(response as Record<string, unknown>),
        );
      });
    return { send, recorded };
  };

  // The evidence describes a form a person submitted by hand on AWS's own
  // sign-in page. Only that page has seen it.
  it("takes submit evidence from a sign-in page, and from nowhere else", async () => {
    const { send, recorded } = routerWith();

    await expect(send(evidence, signinSender)).resolves.toMatchObject({
      ok: true,
    });
    expect(recorded).toEqual([9]);

    await expect(send(evidence, popupSender)).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      send(evidence, {
        id: "test-extension",
        tab: { id: 9, url: "https://console.aws.amazon.com/" },
        url: "https://console.aws.amazon.com/",
      }),
    ).resolves.toMatchObject({ ok: false });
    expect(recorded).toEqual([9]);
  });

  // Switching is the popup's business. A page that could press a role would
  // drive somebody's AWS sessions.
  it("answers elevation questions to the popup only", async () => {
    const { send } = routerWith();

    // The popup gets past the gate. It is refused here for a reason of its own
    // — this coordinator has no configuration — and that difference is the point:
    // asserting only "refused" would pass with the gate taken out.
    const fromPopup = await send(elevation, popupSender);
    expect(fromPopup.ok).toBe(false);
    expect(fromPopup.code).not.toBe("UNSUPPORTED_SENDER");

    await expect(send(elevation, signinSender)).resolves.toMatchObject({
      ok: false,
      code: "UNSUPPORTED_SENDER",
    });
  });

  // A SWITCH IS POSTED FROM SESSION EVIDENCE, and all of it was observed
  // through the worker's own jar. The popup of a private window is the popup, so the sender
  // gate lets it through; what stops it is the window it named.
  it("answers no elevation question from a window of the other realm", async () => {
    const { send } = routerWith();

    for (const windowId of [
      PRIVATE_WINDOW_ID,
      // A window that has been closed, or was never one. Not knowing which
      // realm asked is refused exactly as the wrong realm is.
      99,
    ])
      await expect(
        send({ ...elevation, windowId }, popupSender),
      ).resolves.toMatchObject({ ok: false, code: "UNSUPPORTED_SENDER" });
  });

  // The older popup named no window at all. It is not read as if it had named
  // the regular one — there is no reading of it.
  it("refuses an elevation request that names no window", async () => {
    const { send } = routerWith();
    const unnamed: Record<string, unknown> = { ...elevation };
    delete unnamed.windowId;

    await expect(send(unnamed, popupSender)).resolves.not.toMatchObject({
      ok: true,
    });
  });
});
