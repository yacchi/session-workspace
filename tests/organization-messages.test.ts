import { afterEach, describe, expect, it } from "vitest";
import {
  extensionPageOf,
  organizationSenderAllowed,
  sendOrganizationCheckRequest,
  sendOrganizationRequest,
  validateOrganizationRequest,
  type OrganizationCheckRequest,
  type OrganizationRequest,
} from "../src/shared/organization-messages";
import { validateProviderExtensionSender } from "../src/shared/provider-messages";

const location = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};

const stubChrome = (runtime: Record<string, unknown>) => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime },
  });
};

const setupRequest = (overrides: Record<string, unknown> = {}) => ({
  protocolVersion: 1,
  requestId: "r-1",
  type: "ORGANIZATION_SET_SETUP",
  payload: { providerId: "org-config", location },
  ...overrides,
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("extensionPageOf", () => {
  it("maps the extension pages, ignoring query and fragment", () => {
    stubChrome({ id: "test-extension" });
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "chrome-extension://test-extension/setup.html#v=1&sso_region=us-east-1",
      }),
    ).toBe("setup");
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "chrome-extension://test-extension/options.html?x=1",
        tab: { id: 7 } as chrome.tabs.Tab,
      }),
    ).toBe("options");
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "chrome-extension://test-extension/popup.html",
      }),
    ).toBe("popup");
  });

  it("rejects another extension's id or host", () => {
    stubChrome({ id: "test-extension" });
    expect(
      extensionPageOf({
        id: "other-extension",
        url: "chrome-extension://test-extension/setup.html",
      }),
    ).toBeNull();
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "chrome-extension://other-extension/setup.html",
      }),
    ).toBeNull();
  });

  it("rejects web pages, unknown extension pages, missing and malformed urls", () => {
    stubChrome({ id: "test-extension" });
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "https://console.aws.amazon.com/setup.html",
      }),
    ).toBeNull();
    expect(
      extensionPageOf({
        id: "test-extension",
        url: "chrome-extension://test-extension/injected.html",
      }),
    ).toBeNull();
    expect(extensionPageOf({ id: "test-extension" })).toBeNull();
    expect(
      extensionPageOf({ id: "test-extension", url: "not a url" }),
    ).toBeNull();
  });

  it("rejects every sender when the runtime id is empty", () => {
    stubChrome({ id: "" });
    expect(
      extensionPageOf({
        id: "",
        url: "chrome-extension:///popup.html",
      }),
    ).toBeNull();
  });
});

describe("provider extension sender gate", () => {
  it("accepts the setup page with a fragment and the existing pages", () => {
    stubChrome({ id: "test-extension" });
    expect(
      validateProviderExtensionSender({
        id: "test-extension",
        url: "chrome-extension://test-extension/setup.html#v=1&sso_region=us-east-1",
      }),
    ).toBe(true);
    expect(
      validateProviderExtensionSender({
        id: "test-extension",
        url: "chrome-extension://test-extension/options.html",
      }),
    ).toBe(true);
  });

  it("rejects an injected page under the extension host", () => {
    stubChrome({ id: "test-extension" });
    expect(
      validateProviderExtensionSender({
        id: "test-extension",
        url: "chrome-extension://test-extension/injected.html",
      }),
    ).toBe(false);
  });
});

describe("validateOrganizationRequest", () => {
  it("accepts the valid request shapes", () => {
    expect(validateOrganizationRequest(setupRequest())).not.toBeNull();
    for (const checkedAt of [0, 1765000000000]) {
      expect(
        validateOrganizationRequest({
          protocolVersion: 1,
          requestId: "r-2",
          type: "ORGANIZATION_APPROVE",
          payload: { checkedAt },
        }),
      ).not.toBeNull();
    }
    for (const type of ["ORGANIZATION_REFRESH", "ORGANIZATION_FORGET"]) {
      expect(
        validateOrganizationRequest({
          protocolVersion: 1,
          requestId: "r-3",
          type,
          payload: {},
        }),
      ).not.toBeNull();
    }
  });

  it("rejects an APPROVE checkedAt that is negative, non-finite or not a number", () => {
    for (const checkedAt of [-1, NaN, Infinity, "1"]) {
      expect(
        validateOrganizationRequest({
          protocolVersion: 1,
          requestId: "r-2",
          type: "ORGANIZATION_APPROVE",
          payload: { checkedAt },
        }),
      ).toBeNull();
    }
  });

  it("rejects payloads carrying unexpected keys", () => {
    expect(
      validateOrganizationRequest({
        protocolVersion: 1,
        requestId: "r-2",
        type: "ORGANIZATION_APPROVE",
        payload: { checkedAt: 1, extra: 1 },
      }),
    ).toBeNull();
    expect(
      validateOrganizationRequest({
        protocolVersion: 1,
        requestId: "r-3",
        type: "ORGANIZATION_REFRESH",
        payload: { force: true },
      }),
    ).toBeNull();
    expect(
      validateOrganizationRequest(
        setupRequest({
          payload: { providerId: "org-config", location, extra: true },
        }),
      ),
    ).toBeNull();
  });

  it("rejects a SET_SETUP location missing a key or with an extra key", () => {
    const withoutPatterns = {
      startUrl: location.startUrl,
      region: location.region,
      accountId: location.accountId,
    };
    expect(
      validateOrganizationRequest(
        setupRequest({
          payload: { providerId: "org-config", location: withoutPatterns },
        }),
      ),
    ).toBeNull();
    expect(
      validateOrganizationRequest(
        setupRequest({
          payload: {
            providerId: "org-config",
            location: { ...location, extra: "x" },
          },
        }),
      ),
    ).toBeNull();
  });

  it("rejects a SET_SETUP location that still has roleName", () => {
    const withRoleName = {
      startUrl: location.startUrl,
      region: location.region,
      accountId: location.accountId,
      roleName: "ConfigReader",
    };
    expect(
      validateOrganizationRequest(
        setupRequest({
          payload: { providerId: "org-config", location: withRoleName },
        }),
      ),
    ).toBeNull();
    expect(
      validateOrganizationRequest(
        setupRequest({
          payload: {
            providerId: "org-config",
            location: { ...location, roleName: "ConfigReader" },
          },
        }),
      ),
    ).toBeNull();
  });

  it("rejects a malformed providerId", () => {
    expect(
      validateOrganizationRequest(
        setupRequest({ payload: { providerId: "Org", location } }),
      ),
    ).toBeNull();
  });

  it("rejects a bad envelope: version, requestId, extra key, unknown type, non-object", () => {
    expect(
      validateOrganizationRequest(setupRequest({ protocolVersion: 2 })),
    ).toBeNull();
    expect(
      validateOrganizationRequest(setupRequest({ requestId: "" })),
    ).toBeNull();
    expect(
      validateOrganizationRequest(setupRequest({ extra: true })),
    ).toBeNull();
    expect(
      validateOrganizationRequest(
        setupRequest({ type: "ORGANIZATION_DELETE" }),
      ),
    ).toBeNull();
    expect(validateOrganizationRequest(null)).toBeNull();
    expect(validateOrganizationRequest([])).toBeNull();
    expect(validateOrganizationRequest("x")).toBeNull();
  });

  it("rejects FORGET with a null payload", () => {
    expect(
      validateOrganizationRequest({
        protocolVersion: 1,
        requestId: "r-4",
        type: "ORGANIZATION_FORGET",
        payload: null,
      }),
    ).toBeNull();
  });
});

describe("organizationSenderAllowed", () => {
  it("allows each request type only from its pages", () => {
    expect(organizationSenderAllowed("ORGANIZATION_FORGET", "setup")).toBe(
      false,
    );
    expect(organizationSenderAllowed("ORGANIZATION_FORGET", "options")).toBe(
      true,
    );
    expect(organizationSenderAllowed("ORGANIZATION_SET_SETUP", "options")).toBe(
      false,
    );
    expect(organizationSenderAllowed("ORGANIZATION_SET_SETUP", "setup")).toBe(
      true,
    );
    expect(organizationSenderAllowed("ORGANIZATION_APPROVE", "popup")).toBe(
      false,
    );
    expect(organizationSenderAllowed("ORGANIZATION_APPROVE", "setup")).toBe(
      true,
    );
    expect(organizationSenderAllowed("ORGANIZATION_REFRESH", "options")).toBe(
      true,
    );
  });

  it("refuses an unidentified sender", () => {
    expect(organizationSenderAllowed("ORGANIZATION_REFRESH", null)).toBe(false);
  });
});

describe("sendOrganizationRequest", () => {
  const request: OrganizationRequest = {
    protocolVersion: 1,
    requestId: "r-1",
    type: "ORGANIZATION_REFRESH",
    payload: {},
  };

  const stubSendMessage = (
    reply: (callback: (raw: unknown) => void) => void,
  ) => {
    stubChrome({
      id: "test-extension",
      lastError: undefined,
      sendMessage: (_message: unknown, callback: (raw: unknown) => void) =>
        reply(callback),
    });
  };

  it("resolves the matching response", async () => {
    const response = {
      protocolVersion: 1,
      requestId: "r-1",
      ok: false,
      code: "STALE",
    };
    stubSendMessage((callback) => callback(response));
    await expect(sendOrganizationRequest(request)).resolves.toEqual(response);
  });

  it("resolves the MANAGED_BY_POLICY response", async () => {
    const response = {
      protocolVersion: 1,
      requestId: "r-1",
      ok: false,
      code: "MANAGED_BY_POLICY",
    };
    stubSendMessage((callback) => callback(response));
    await expect(sendOrganizationRequest(request)).resolves.toEqual(response);
  });

  it("resolves null for ok with MANAGED_BY_POLICY", async () => {
    stubSendMessage((callback) =>
      callback({
        protocolVersion: 1,
        requestId: "r-1",
        ok: true,
        code: "MANAGED_BY_POLICY",
      }),
    );
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });

  it("resolves null for an unknown response code", async () => {
    stubSendMessage((callback) =>
      callback({
        protocolVersion: 1,
        requestId: "r-1",
        ok: false,
        code: "MANAGED",
      }),
    );
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });

  it("resolves null when the transport reports a delivery error", async () => {
    stubChrome({
      id: "test-extension",
      get lastError() {
        return { message: "Could not establish connection" };
      },
      sendMessage: (_message: unknown, callback: (raw: unknown) => void) =>
        callback(undefined),
    });
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });

  it("resolves null for a reply with another requestId", async () => {
    stubSendMessage((callback) =>
      callback({
        protocolVersion: 1,
        requestId: "r-other",
        ok: false,
        code: "STALE",
      }),
    );
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });

  it("resolves null for ok with a code", async () => {
    stubSendMessage((callback) =>
      callback({
        protocolVersion: 1,
        requestId: "r-1",
        ok: true,
        code: "FAILED",
      }),
    );
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });

  it("resolves null instead of rejecting when sendMessage throws", async () => {
    stubSendMessage(() => {
      throw new Error("Extension context invalidated.");
    });
    await expect(sendOrganizationRequest(request)).resolves.toBeNull();
  });
});

describe("CHECK_ORGANIZATION", () => {
  const checkRequest = (payload: Record<string, unknown> = {}) => ({
    protocolVersion: 1,
    requestId: "c-1",
    type: "CHECK_ORGANIZATION",
    payload: { location, providerId: "s3-config", ...payload },
  });

  it("accepts a check of a location with a provider", () => {
    expect(validateOrganizationRequest(checkRequest())).not.toBeNull();
  });

  it("refuses a check with an extra key, a bad provider id or a bad location", () => {
    expect(
      validateOrganizationRequest(checkRequest({ extra: true })),
    ).toBeNull();
    expect(
      validateOrganizationRequest(checkRequest({ providerId: "Bad Id" })),
    ).toBeNull();
    expect(
      validateOrganizationRequest(
        checkRequest({ location: { ...location, accountId: "1" } }),
      ),
    ).toBeNull();
  });

  it("is answered to the setup page only", () => {
    expect(organizationSenderAllowed("CHECK_ORGANIZATION", "setup")).toBe(true);
    expect(organizationSenderAllowed("CHECK_ORGANIZATION", "options")).toBe(
      false,
    );
    expect(organizationSenderAllowed("CHECK_ORGANIZATION", "popup")).toBe(
      false,
    );
    expect(organizationSenderAllowed("CHECK_ORGANIZATION", null)).toBe(false);
  });
});

describe("sendOrganizationCheckRequest", () => {
  const request = {
    protocolVersion: 1,
    requestId: "c-1",
    type: "CHECK_ORGANIZATION",
    payload: { location, providerId: "s3-config" },
  } as OrganizationCheckRequest;

  const stubSendMessage = (
    reply: (callback: (raw: unknown) => void) => void,
  ) => {
    stubChrome({
      id: "test-extension",
      lastError: undefined,
      sendMessage: (_message: unknown, callback: (raw: unknown) => void) =>
        reply(callback),
    });
  };

  const check = {
    patterns: [{ pattern: "ConfigReader", matches: ["ConfigReader"] }],
    selected: "resolved",
    selectedRole: "ConfigReader",
    reads: [{ roleName: "ConfigReader", status: "valid" }],
    truncated: false,
    document: null,
  };

  it("resolves a check answer with the matching id", async () => {
    const response = {
      protocolVersion: 1,
      requestId: "c-1",
      ok: true,
      code: null,
      check,
    };
    stubSendMessage((callback) => callback(response));
    await expect(sendOrganizationCheckRequest(request)).resolves.toEqual(
      response,
    );
  });

  it("resolves a failure code and nothing else", async () => {
    const response = {
      protocolVersion: 1,
      requestId: "c-1",
      ok: false,
      code: "NOT_SIGNED_IN",
    };
    stubSendMessage((callback) => callback(response));
    await expect(sendOrganizationCheckRequest(request)).resolves.toEqual(
      response,
    );
  });

  it("resolves null for another id, an unknown code, or a missing check", async () => {
    for (const response of [
      { protocolVersion: 1, requestId: "other", ok: true, code: null, check },
      { protocolVersion: 1, requestId: "c-1", ok: false, code: "SOMETHING" },
      { protocolVersion: 1, requestId: "c-1", ok: true, code: null },
    ]) {
      stubSendMessage((callback) => callback(response));
      await expect(sendOrganizationCheckRequest(request)).resolves.toBeNull();
    }
  });

  it("resolves null when the page cannot be reached", async () => {
    stubChrome({
      id: "test-extension",
      lastError: { message: "no receiver" },
      sendMessage: (_message: unknown, callback: (raw: unknown) => void) =>
        callback(undefined),
    });
    await expect(sendOrganizationCheckRequest(request)).resolves.toBeNull();
  });
});
