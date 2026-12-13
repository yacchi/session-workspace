import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  callbackRequestFromSearch,
  IDENTITY_CENTER_CALLBACK_MESSAGE,
  validateIdentityCenterCallbackRequest,
  validateIdentityCenterCallbackSender,
} from "../src/shared/identity-center-callback-messages";

const request = (payload: unknown) => ({
  protocolVersion: 1,
  type: IDENTITY_CENTER_CALLBACK_MESSAGE,
  payload,
});

describe("Identity Center callback searches", () => {
  it.each([
    ["?code=abc&state=s-1", { state: "s-1", code: "abc" }],
    ["code=abc&state=s-1", { state: "s-1", code: "abc" }],
    [
      "?error=access_denied&state=s1&error_description=User+denied",
      { state: "s1", error: "access_denied" },
    ],
    ["?code=a%2Fb&state=s1&foo=1", { state: "s1", code: "a/b" }],
  ] satisfies [string, Record<string, string>][])(
    "reads %s",
    (search, payload) => {
      const result = callbackRequestFromSearch(search);
      expect(result).toEqual(request(payload));
      expect(validateIdentityCenterCallbackRequest(result)).toEqual(result);
    },
  );

  it.each([
    "",
    "?code=abc",
    "?state=s1",
    "?code=a&error=access_denied&state=s1",
    "?code=a&code=b&state=s1",
    "?code=a&state=s1&state=s1",
    "?error=x&error=y&state=s1",
    `?code=${"x".repeat(4097)}&state=s1`,
    `?code=${"x".repeat(4096)}&state=${"a".repeat(129)}`,
    "?code=abc&state=a.b",
    "?code=&state=s1",
    "?code=a+b&state=s1",
    "?error=Access_Denied&state=s1",
    `?error=${"x".repeat(129)}&state=s1`,
  ])("rejects %s", (search) => {
    expect(callbackRequestFromSearch(search)).toBeNull();
  });

  it("accepts the inclusive state and code bounds", () => {
    expect(
      callbackRequestFromSearch(
        `?code=${"x".repeat(4096)}&state=${"a".repeat(128)}`,
      ),
    ).not.toBeNull();
  });
});

describe("Identity Center callback requests", () => {
  it.each([
    request({ state: "s1", code: "abc" }),
    request({ state: "s1", error: "access_denied" }),
  ])("accepts %j", (value) => {
    expect(validateIdentityCenterCallbackRequest(value)).toEqual(value);
  });

  it.each([
    { ...request({ state: "s1", code: "abc" }), requestId: "r1" },
    request({ state: "s1", code: "abc", error_description: "denied" }),
    request({ state: "s1", code: "abc", error: "access_denied" }),
    { ...request({ state: "s1", code: "abc" }), protocolVersion: 2 },
    { ...request({ state: "s1", code: "abc" }), type: "OTHER" },
    request([]),
    request(null),
    null,
    "callback",
    request({ state: "a".repeat(129), code: "abc" }),
    request({ state: "s1", code: "x".repeat(4097) }),
    request({ state: "s1", error: "Access_Denied" }),
  ])("rejects %j", (value) => {
    expect(validateIdentityCenterCallbackRequest(value)).toBeNull();
  });
});

describe("Identity Center callback senders", () => {
  const tab: chrome.tabs.Tab = {
    id: 7,
    index: 0,
    pinned: false,
    highlighted: false,
    windowId: 1,
    active: true,
    frozen: false,
    incognito: false,
    selected: true,
    discarded: false,
    autoDiscardable: true,
    groupId: -1,
  };

  beforeEach(() => {
    vi.stubGlobal("chrome", { runtime: { id: "test-extension" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    "chrome-extension://test-extension/identity-center-callback.html?code=a&state=b",
    "chrome-extension://test-extension/identity-center-callback.html",
    "chrome-extension://test-extension/identity-center-callback.html#x",
  ])("accepts %s", (url) => {
    expect(
      validateIdentityCenterCallbackSender({
        id: "test-extension",
        url,
        tab,
      }),
    ).toBe(true);
  });

  it.each([
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/options.html",
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/identity-center-callback.html/x",
    },
    {
      id: "other-extension",
      url: "chrome-extension://other-extension/identity-center-callback.html",
    },
    {
      id: "test-extension",
      url: "chrome-extension://other-extension/identity-center-callback.html",
    },
    {
      id: "test-extension",
      url: "https://oidc.example.amazonaws.com/identity-center-callback.html?code=a&state=b",
    },
    {
      id: "test-extension",
      url: "https://console.example.aws/console/home",
      tab,
    },
    { id: "test-extension" },
    { id: "test-extension", url: "not a url" },
  ])("rejects %j", (sender) => {
    expect(validateIdentityCenterCallbackSender(sender)).toBe(false);
  });

  it("rejects a sender when the runtime id is unavailable", () => {
    vi.stubGlobal("chrome", { runtime: { id: undefined } });
    expect(
      validateIdentityCenterCallbackSender({
        id: "test-extension",
        url: "chrome-extension://test-extension/identity-center-callback.html",
      }),
    ).toBe(false);
  });
});
