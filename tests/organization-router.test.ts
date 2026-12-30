import { afterEach, describe, expect, it } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type {
  OrganizationRequest,
  OrganizationRequestHandler,
  OrganizationResponse,
} from "../src/shared/organization-messages";
import type { OrganizationCheckResponse } from "../src/shared/organization-messages";
import { windowsStub } from "./verified-windows";

const EXTENSION_ID = "test-extension";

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
        local: {
          get: async () => ({}),
          set: async () => undefined,
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
        },
      },
      tabs: {
        query: async () => [],
        update: async () => undefined,
        sendMessage: async () => undefined,
      },
      windows: windowsStub(),
    },
  });
};

const registerWith = (
  options: {
    organization?: OrganizationRequestHandler;
  } = {},
): void => {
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
      organization: options.organization,
    },
  );
};

const ask = async (
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<{ handled: boolean | undefined; answer: unknown }> => {
  const listener = listeners[0];
  if (!listener) throw new Error("the router registered no listener");
  let answer: unknown;
  let answered = false;
  let deliver: (value: unknown) => void = () => undefined;
  const later = new Promise<unknown>((resolve) => {
    deliver = resolve;
  });
  const handled = listener(message, sender, (response) => {
    answered = true;
    answer = response;
    deliver(response);
  });
  if (handled) return { handled, answer: await later };
  return { handled, answer: answered ? answer : undefined };
};

const pageSender = (page: string, hash = ""): chrome.runtime.MessageSender =>
  ({
    id: EXTENSION_ID,
    url: `chrome-extension://${EXTENSION_ID}/${page}${hash}`,
  }) as chrome.runtime.MessageSender;

const forget = {
  protocolVersion: 1,
  requestId: "req-org",
  type: "ORGANIZATION_FORGET",
  payload: {},
};

const recordingHandler = (response: OrganizationResponse) => {
  const calls: OrganizationRequest[] = [];
  const handler: OrganizationRequestHandler = {
    handle: async (request) => {
      calls.push(request);
      return response;
    },
    check: async () => {
      throw new Error("unused");
    },
  };
  return { calls, handler };
};

const okResponse: OrganizationResponse = {
  protocolVersion: 1,
  requestId: "req-org",
  ok: true,
  code: null,
};

const unsupported: OrganizationResponse = {
  protocolVersion: 1,
  requestId: "req-org",
  ok: false,
  code: "UNSUPPORTED_SENDER",
};

afterEach(() => {
  listeners.length = 0;
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("organization requests reach the organization handler", () => {
  it("answers a forget from the options page with the handler's response", async () => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });

    const result = await ask(forget, pageSender("options.html"));

    expect(calls).toEqual([forget]);
    expect(result).toEqual({ handled: true, answer: okResponse });
  });

  it("answers an approve from the settings page", async () => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });
    const approve = {
      protocolVersion: 1,
      requestId: "req-org",
      type: "ORGANIZATION_APPROVE",
      payload: { checkedAt: 1 },
    };

    const result = await ask(approve, pageSender("options.html"));

    expect(calls).toEqual([approve]);
    expect(result.handled).toBe(true);
  });

  it("answers a check from the settings page with the check handler's response", async () => {
    stubChrome();
    const checks: unknown[] = [];
    const checkResponse: OrganizationCheckResponse = {
      protocolVersion: 1,
      requestId: "c-1",
      ok: false,
      code: "NOT_SIGNED_IN",
    };
    registerWith({
      organization: {
        handle: async () => okResponse,
        check: async (request) => {
          checks.push(request);
          return checkResponse;
        },
      },
    });
    const check = {
      protocolVersion: 1,
      requestId: "c-1",
      type: "CHECK_ORGANIZATION",
      payload: {
        location: {
          startUrl: "https://example.awsapps.com/start",
          region: "us-east-1",
          accountId: "111122223333",
          rolePatterns: ["ConfigReader"],
        },
        providerId: "s3-config",
      },
    };

    const result = await ask(
      check,
      pageSender("options.html", "#setup-check=v=1"),
    );

    expect(checks).toEqual([check]);
    expect(result).toEqual({ handled: true, answer: checkResponse });
  });

  it("refuses a check from the popup without calling the handler", async () => {
    stubChrome();
    const checks: unknown[] = [];
    registerWith({
      organization: {
        handle: async () => okResponse,
        check: async (request) => {
          checks.push(request);
          throw new Error("unexpected");
        },
      },
    });
    const check = {
      protocolVersion: 1,
      requestId: "c-2",
      type: "CHECK_ORGANIZATION",
      payload: {
        location: {
          startUrl: "https://example.awsapps.com/start",
          region: "us-east-1",
          accountId: "111122223333",
          rolePatterns: ["ConfigReader"],
        },
        providerId: "s3-config",
      },
    };

    const result = await ask(check, pageSender("popup.html"));

    expect(checks).toEqual([]);
    expect(result).toEqual({
      handled: false,
      answer: {
        protocolVersion: 1,
        requestId: "c-2",
        ok: false,
        code: "UNSUPPORTED_SENDER",
      },
    });
  });

  it("answers a rejected handler with FAILED under the request's id", async () => {
    stubChrome();
    registerWith({
      organization: {
        handle: async () => {
          throw new Error("x");
        },
        check: async () => {
          throw new Error("x");
        },
      },
    });

    const result = await ask(forget, pageSender("options.html"));

    expect(result).toEqual({
      handled: true,
      answer: {
        protocolVersion: 1,
        requestId: "req-org",
        ok: false,
        code: "FAILED",
      },
    });
  });
});

describe("organization requests from senders that may not make them", () => {
  const setSetup = {
    protocolVersion: 1,
    requestId: "req-org",
    type: "ORGANIZATION_SET_SETUP",
    payload: {
      providerId: "s3-config",
      location: {
        startUrl: "https://example.awsapps.com/start",
        region: "us-east-1",
        accountId: "111122223333",
        rolePatterns: ["ConfigReader"],
      },
    },
  };

  it.each([
    ["the popup", pageSender("popup.html")],
    ["another page of the extension", pageSender("session-details.html")],
    [
      "a web page named like the settings page",
      {
        id: EXTENSION_ID,
        url: "https://example.com/options.html",
        tab: { id: 7 },
      } as chrome.runtime.MessageSender,
    ],
  ])("refuses a setup from %s without calling the handler", async (_, from) => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });

    expect(await ask(setSetup, from)).toEqual({
      handled: false,
      answer: unsupported,
    });
    expect(calls).toEqual([]);
  });

  it("refuses an organization request when no handler is registered", async () => {
    stubChrome();
    registerWith();

    const result = await ask(forget, pageSender("options.html"));

    expect(result).toEqual({ handled: false, answer: unsupported });
  });

  it("refuses a request from a Console page, which has no extension id", async () => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });

    const result = await ask(forget, {
      url: "https://x.ap-northeast-1.console.aws.amazon.com/console/home",
    } as chrome.runtime.MessageSender);

    expect(calls).toEqual([]);
    expect(result).toEqual({ handled: false, answer: unsupported });
  });

  it("refuses a request from another extension", async () => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });

    const result = await ask(forget, {
      id: "other-extension",
      url: "chrome-extension://other-extension/options.html",
    } as chrome.runtime.MessageSender);

    expect(calls).toEqual([]);
    expect(result).toEqual({ handled: false, answer: unsupported });
  });

  it("ignores a message with an extra key, leaving it to the other routes", async () => {
    stubChrome();
    const { calls, handler } = recordingHandler(okResponse);
    registerWith({ organization: handler });

    await ask({ ...forget, extra: 1 }, pageSender("options.html"));

    expect(calls).toEqual([]);
  });
});
