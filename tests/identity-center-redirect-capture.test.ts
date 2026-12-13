import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ChromeIdentityCenterRedirectCapture,
  IDENTITY_CENTER_REDIRECT_RULE_ID,
  identityCenterRedirectRule,
  type IdentityCenterRedirectRule,
} from "../src/infrastructure/identity-center-redirect-capture";

const callbackPageUrl =
  "chrome-extension://abcdefghijklmnopabcdefghijklmnop/identity-center-callback.html";

const fake = () => ({
  permissions: { contains: vi.fn(async () => true) },
  runtime: {
    getURL: (path: string) =>
      `chrome-extension://abcdefghijklmnopabcdefghijklmnop/${path}`,
  },
  declarativeNetRequest: {
    updateDynamicRules: vi.fn(async () => {}),
    updateSessionRules: vi.fn(async () => {}),
  },
});

const apply = (rule: IdentityCenterRedirectRule, url: string): string =>
  url.replace(
    new RegExp(rule.condition.regexFilter),
    rule.action.redirect.regexSubstitution.replace("\\1", "$1"),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the Identity Center loopback redirect rule", () => {
  it("redirects the exact callback and preserves its query", () => {
    const rule = identityCenterRedirectRule(callbackPageUrl);

    expect(rule).toEqual({
      id: 1,
      priority: 1,
      condition: {
        regexFilter: "^http://127\\.0\\.0\\.1:53682/oauth/callback(\\?.*)?$",
        isUrlFilterCaseSensitive: true,
        resourceTypes: ["main_frame"],
      },
      action: {
        type: "redirect",
        redirect: { regexSubstitution: `${callbackPageUrl}\\1` },
      },
    });
    expect(
      apply(
        rule,
        "http://127.0.0.1:53682/oauth/callback?code=example-code&state=example-state",
      ),
    ).toBe(`${callbackPageUrl}?code=example-code&state=example-state`);
    expect(apply(rule, "http://127.0.0.1:53682/oauth/callback")).toBe(
      callbackPageUrl,
    );
  });

  it("does not match another loopback port, path, host, or scheme", () => {
    const rule = identityCenterRedirectRule(callbackPageUrl);

    for (const url of [
      "http://127.0.0.1:53683/oauth/callback",
      "http://127.0.0.1:5368/oauth/callback",
      "http://127.0.0.1/oauth/callback",
      "http://127.0.0.1:53682/oauth/callbackx",
      "http://127.0.0.1:53682/oauth/callback/x",
      "http://127.0.0.1:53682/",
      "http://127.0.0.1:53682/OAUTH/CALLBACK",
      "https://127.0.0.1:53682/oauth/callback",
      "http://localhost:53682/oauth/callback",
      "http://127x0x0x1:53682/oauth/callback",
    ]) {
      expect(new RegExp(rule.condition.regexFilter).test(url)).toBe(false);
    }
  });
});

describe("the Identity Center redirect capture", () => {
  it("installs the dynamic rule when the host permission is held", async () => {
    const browser = fake();
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(true);

    expect(browser.permissions.contains).toHaveBeenCalledWith({
      origins: ["http://127.0.0.1/*"],
    });
    expect(
      browser.declarativeNetRequest.updateDynamicRules,
    ).toHaveBeenCalledWith({
      removeRuleIds: [IDENTITY_CENTER_REDIRECT_RULE_ID],
      addRules: [identityCenterRedirectRule(callbackPageUrl)],
    });
    expect(
      browser.declarativeNetRequest.updateSessionRules,
    ).not.toHaveBeenCalled();
  });

  it("replaces the existing rule on every ensure", async () => {
    const browser = fake();
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(true);
    await expect(capture.ensure()).resolves.toBe(true);

    expect(
      browser.declarativeNetRequest.updateDynamicRules,
    ).toHaveBeenCalledTimes(2);
    expect(
      browser.declarativeNetRequest.updateDynamicRules,
    ).toHaveBeenNthCalledWith(2, {
      removeRuleIds: [IDENTITY_CENTER_REDIRECT_RULE_ID],
      addRules: [identityCenterRedirectRule(callbackPageUrl)],
    });
    expect(
      browser.declarativeNetRequest.updateSessionRules,
    ).not.toHaveBeenCalled();
  });

  it("does not install when the host permission is absent", async () => {
    const browser = fake();
    browser.permissions.contains.mockResolvedValue(false);
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(false);

    expect(
      browser.declarativeNetRequest.updateDynamicRules,
    ).not.toHaveBeenCalled();
    expect(
      browser.declarativeNetRequest.updateSessionRules,
    ).not.toHaveBeenCalled();
  });

  it("does not reject when permission lookup fails", async () => {
    const browser = fake();
    browser.permissions.contains.mockRejectedValue(new Error("example"));
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(false);

    expect(
      browser.declarativeNetRequest.updateDynamicRules,
    ).not.toHaveBeenCalled();
    expect(
      browser.declarativeNetRequest.updateSessionRules,
    ).not.toHaveBeenCalled();
  });

  it("does not reject when rule installation fails", async () => {
    const browser = fake();
    browser.declarativeNetRequest.updateDynamicRules.mockRejectedValue(
      new Error("example"),
    );
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(false);
    expect(
      browser.declarativeNetRequest.updateSessionRules,
    ).not.toHaveBeenCalled();
  });

  it("does not reject when declarative net request is unavailable", async () => {
    const browser = fake();
    Reflect.deleteProperty(browser, "declarativeNetRequest");
    vi.stubGlobal("chrome", browser);
    const capture = new ChromeIdentityCenterRedirectCapture();

    await expect(capture.ensure()).resolves.toBe(false);
    expect(browser.declarativeNetRequest).toBeUndefined();
  });
});
