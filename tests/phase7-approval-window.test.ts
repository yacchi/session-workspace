import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  APPROVAL_WINDOW_HEIGHT,
  APPROVAL_WINDOW_WIDTH,
  ChromeIdentityCenterApprovalWindowBrowser,
  approvalWindowPosition,
} from "../src/background/provider-runtime-controller";
import { createProviderStatusPanel } from "../src/application/provider-status-panel";
import { failureText, providerCopy } from "../src/application/provider-ui";
import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "../src/domain/identity-center-authorization";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { validateProviderIntegrationRequest } from "../src/shared/provider-integration-messages";
import { validateProviderExtensionSender } from "../src/shared/provider-messages";
import { installFakeDocument, removeFakeDocument } from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client";

interface FakeChrome {
  created: chrome.windows.CreateData[];
  removedWindows: number[];
  createdTabs: string[];
  removedTabs: number[];
  parent: chrome.windows.Window | null;
  dismiss(windowId: number): void;
  failWindowCreate: boolean;
}

const installChrome = (): FakeChrome => {
  const listeners: Array<(windowId: number) => void> = [];
  const fake: FakeChrome = {
    created: [],
    removedWindows: [],
    createdTabs: [],
    removedTabs: [],
    parent: {
      id: 1,
      left: 100,
      top: 80,
      width: 1280,
      height: 900,
    } as chrome.windows.Window,
    failWindowCreate: false,
    dismiss(windowId) {
      for (const listener of listeners) listener(windowId);
    },
  };
  let nextWindowId = 100;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => `chrome-extension://test-extension/${path}`,
      },
      windows: {
        create: async (options: chrome.windows.CreateData) => {
          if (fake.failWindowCreate) throw new Error("window create failed");
          fake.created.push(options);
          return { id: (nextWindowId += 1) };
        },
        getCurrent: async () => {
          if (!fake.parent) throw new Error("no current window");
          return fake.parent;
        },
        remove: async (windowId: number) => {
          fake.removedWindows.push(windowId);
        },
        onRemoved: {
          addListener: (listener: (windowId: number) => void) => {
            listeners.push(listener);
          },
        },
      },
      // Present only so a regression that reintroduces an approval TAB shows
      // up as a recorded call instead of an unrelated TypeError.
      tabs: {
        create: async ({ url }: { url: string }) => {
          fake.createdTabs.push(url);
          return { id: 200 };
        },
        remove: async (tabId: number) => {
          fake.removedTabs.push(tabId);
        },
      },
    },
  });
  return fake;
};

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(globalThis, "chrome");
  removeFakeDocument();
});

describe("Phase 7 approval window gateway", () => {
  it("opens the AWS approval page itself as a small popup window", async () => {
    const fake = installChrome();
    const events: string[] = [];
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      () => undefined,
      (code) => events.push(code),
    );

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);

    // Derived from the parent geometry and the window constants so that
    // resizing the approval window does not turn into a test edit.
    expect(fake.created).toEqual([
      {
        url: authorizeUrl,
        type: "popup",
        width: APPROVAL_WINDOW_WIDTH,
        height: APPROVAL_WINDOW_HEIGHT,
        left: 100 + Math.round((1280 - APPROVAL_WINDOW_WIDTH) / 2),
        top: 80 + Math.round((900 - APPROVAL_WINDOW_HEIGHT) / 2),
        focused: true,
      },
    ]);
    // No extension page is opened in a window for the sign-in, and no tab either.
    expect(String(fake.created[0].url)).not.toContain("chrome-extension://");
    expect(fake.createdTabs).toEqual([]);
    expect(events).toEqual(["APPROVAL_WINDOW_OPENED", "APPROVAL_PAGE_OPENED"]);
  });

  it("centres the child window over its parent and keeps it on screen", () => {
    // Centred over a large parent.
    expect(
      approvalWindowPosition(
        { left: 100, top: 80, width: 1280, height: 900 },
        480,
        720,
      ),
    ).toEqual({ left: 500, top: 170 });
    // A parent smaller than the child pins the child to the parent's origin
    // instead of placing it at a negative offset.
    expect(
      approvalWindowPosition(
        { left: 40, top: 30, width: 300, height: 200 },
        480,
        720,
      ),
    ).toEqual({ left: 40, top: 30 });
    // A parent that is itself partly off-screen never drags the child off.
    expect(
      approvalWindowPosition(
        { left: -400, top: -200, width: 900, height: 600 },
        480,
        720,
      ),
    ).toEqual({ left: 0, top: 0 });
    // Missing or non-finite geometry means "let Chrome decide".
    expect(approvalWindowPosition(null)).toBeNull();
    expect(
      approvalWindowPosition({ left: 10, top: 10, width: 800 }),
    ).toBeNull();
    expect(
      approvalWindowPosition({
        left: Number.NaN,
        top: 0,
        width: 800,
        height: 600,
      }),
    ).toBeNull();
  });

  it("still opens the window when the parent geometry is unavailable", async () => {
    const fake = installChrome();
    fake.parent = null;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser();

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);

    expect(fake.created[0]).not.toHaveProperty("left");
    expect(fake.created[0]).not.toHaveProperty("top");
    expect(fake.created[0].url).toBe(authorizeUrl);
  });

  it("closes the child window exactly once on success", async () => {
    const fake = installChrome();
    const events: string[] = [];
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      () => undefined,
      (code) => events.push(code),
    );

    await browser.openApproval(authorizeUrl);
    await browser.closeApproval();
    // A second close is a no-op: nothing is tracked any more.
    await browser.closeApproval();

    expect(fake.removedWindows).toEqual([101]);
    expect(fake.removedTabs).toEqual([]);
    expect(events).toEqual([
      "APPROVAL_WINDOW_OPENED",
      "APPROVAL_PAGE_OPENED",
      "APPROVAL_WINDOW_CLOSED",
    ]);
  });

  it("cancels the pending authorization exactly once when the user closes the window", async () => {
    const fake = installChrome();
    let cancelled = 0;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(() => {
      cancelled += 1;
    });

    await browser.openApproval(authorizeUrl);
    fake.dismiss(999);
    expect(cancelled).toBe(0);

    fake.dismiss(101);
    expect(cancelled).toBe(1);

    // The dismissed window is no longer tracked, so a repeated removal cannot
    // cancel twice and a later close touches nothing.
    fake.dismiss(101);
    await browser.closeApproval();
    expect(cancelled).toBe(1);
    expect(fake.removedWindows).toEqual([]);
  });

  it("reports a failed window creation without throwing", async () => {
    const fake = installChrome();
    fake.failWindowCreate = true;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser();

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(false);

    fake.failWindowCreate = false;
    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);
  });
});

const authSummary = (
  phase: "awaiting-approval" | "failure" | "success",
  failureCode: string | null = null,
) => ({
  schemaVersion: 1,
  providerId: "s3-config",
  method: "identity-center",
  phase,
  approval:
    phase === "awaiting-approval" ? { deadline: Date.now() + 300_000 } : null,
  authState: "not-connected",
  expiresAt: null,
  failureCode,
});

describe("Phase 7 approval on the options page", () => {
  it("keeps waiting for the whole sign-in before reporting a timeout", async () => {
    vi.useFakeTimers();
    installFakeDocument();
    const auth = {
      ...authSummary("awaiting-approval"),
      approval: { deadline: Date.now() + IDENTITY_CENTER_AUTHORIZATION_TTL_MS },
    };
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          lastError: undefined,
          sendMessage: (
            message: { requestId: string },
            respond: (value: unknown) => void,
          ) => {
            respond({
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              code: null,
              status: null,
              settings: defaultProviderIntegrationSettings(),
              auths: [],
              refreshes: [],
              auth,
            });
          },
        },
      },
    });
    const reported: string[] = [];
    const panel = createProviderStatusPanel({
      locale: "en",
      onStatus: (text) => reported.push(text),
    });

    await panel.load();
    await vi.advanceTimersByTimeAsync(IDENTITY_CENTER_AUTHORIZATION_TTL_MS);
    expect(reported).not.toContain(failureText(providerCopy("en"), "TIMEOUT"));

    await vi.advanceTimersByTimeAsync(IDENTITY_CENTER_AUTHORIZATION_TTL_MS);
    expect(
      reported.filter(
        (text) => text === failureText(providerCopy("en"), "TIMEOUT"),
      ),
    ).toHaveLength(1);
  });
});

describe("Phase 7 approval window cleanup", () => {
  it("removes the dedicated approval page and its build wiring", () => {
    for (const path of [
      "auth-approval.html",
      "src/auth-approval.ts",
      "src/auth-approval.css",
    ])
      expect(existsSync(resolve(root, path))).toBe(false);
    for (const source of [
      read("vite.config.ts"),
      read("package.json"),
      read("src/background/provider-runtime-controller.ts"),
      read("src/background/message-router.ts"),
      read("src/shared/provider-integration-messages.ts"),
      read("src/shared/provider-messages.ts"),
    ]) {
      expect(source).not.toContain("auth-approval");
      expect(source).not.toContain("APPROVAL_WINDOW_PAGE");
      expect(source).not.toContain("OPEN_PROVIDER_APPROVAL_PAGE");
    }
  });

  it("no longer accepts the removed approval-page request or sender", () => {
    installChrome();

    expect(
      validateProviderIntegrationRequest({
        protocolVersion: 1,
        requestId: "open-approval-1",
        type: "OPEN_PROVIDER_APPROVAL_PAGE",
        payload: {},
      }),
    ).toBeNull();
    expect(
      validateProviderExtensionSender({
        id: "test-extension",
        url: "chrome-extension://test-extension/auth-approval.html",
      }),
    ).toBe(false);
    for (const page of ["popup.html", "options.html"])
      expect(
        validateProviderExtensionSender({
          id: "test-extension",
          url: `chrome-extension://test-extension/${page}`,
        }),
      ).toBe(true);
  });

  it("records the window lifecycle as auth diagnostics", () => {
    const controller = read("src/background/provider-runtime-controller.ts");

    expect(controller).toContain('area: "auth"');
    expect(controller).toContain("cancelDismissedApproval");
    expect(controller).toContain("this.approvalBrowser.closeApproval()");
    for (const code of [
      "APPROVAL_WINDOW_OPENED",
      "APPROVAL_PAGE_OPENED",
      "APPROVAL_WINDOW_CLOSED",
      "APPROVAL_WINDOW_DISMISSED",
    ])
      expect(controller).toContain(code);
  });
});
