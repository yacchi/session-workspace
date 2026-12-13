import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  APPROVAL_WINDOW_HEIGHT,
  APPROVAL_WINDOW_WIDTH,
  ChromeIdentityCenterApprovalWindowBrowser,
  approvalWindowPosition,
} from "../src/background/provider-runtime-controller";
import { validateProviderAuthSummary } from "../src/shared/provider-integration-messages";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client";

interface FakeChrome {
  created: chrome.windows.CreateData[];
  removedWindows: number[];
  createdTabs: string[];
  parent: chrome.windows.Window | null;
  dismiss(windowId: number): void;
}

const installChrome = (): FakeChrome => {
  const listeners: Array<(windowId: number) => void> = [];
  const fake: FakeChrome = {
    created: [],
    removedWindows: [],
    createdTabs: [],
    parent: {
      id: 1,
      left: 0,
      top: 0,
      width: 1440,
      height: 900,
    } as chrome.windows.Window,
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
      tabs: {
        create: async ({ url }: { url: string }) => {
          fake.createdTabs.push(url);
          return { id: 200 };
        },
        remove: async () => undefined,
      },
    },
  });
  return fake;
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("Phase 7 approval window adversarial checks", () => {
  it("puts the AWS URL and nothing else in the child window, and opens no tab or extension page for approval", async () => {
    const fake = installChrome();
    const browser = new ChromeIdentityCenterApprovalWindowBrowser();

    await browser.openApproval(authorizeUrl);

    expect(fake.created).toHaveLength(1);
    const options = fake.created[0];
    // The child window is the AWS approval page itself. An extension page in
    // there is the old design, where the code and the page that must show the
    // same code could never be seen at once.
    expect(options.url).toBe(authorizeUrl);
    expect(String(options.url)).not.toContain("chrome-extension://");
    expect(options.type).toBe("popup");
    expect(options.width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(options.height).toBe(APPROVAL_WINDOW_HEIGHT);
    expect(options.focused).toBe(true);
    expect(fake.createdTabs).toEqual([]);
  });

  it("never places the child window at a negative or out-of-parent coordinate, whatever geometry Chrome reports", () => {
    const cases = [
      { left: 0, top: 0, width: 1440, height: 900 },
      { left: -2000, top: -1200, width: 800, height: 600 },
      { left: 3000, top: 1200, width: 100, height: 80 },
      { left: 0.5, top: 0.5, width: 481, height: 721 },
      { left: 1920, top: 0, width: 1920, height: 1080 },
    ];
    for (const parent of cases) {
      const position = approvalWindowPosition(parent, 480, 720);
      expect(position).not.toBeNull();
      if (!position) continue;
      expect(position.left).toBeGreaterThanOrEqual(0);
      expect(position.top).toBeGreaterThanOrEqual(0);
      expect(Number.isInteger(position.left)).toBe(true);
      expect(Number.isInteger(position.top)).toBe(true);
      // Never further right/down than the parent's own far edge, so the child
      // cannot be pushed onto a screen the parent does not occupy.
      expect(position.left).toBeLessThanOrEqual(
        Math.max(0, parent.left + parent.width),
      );
      expect(position.top).toBeLessThanOrEqual(
        Math.max(0, parent.top + parent.height),
      );
    }
  });

  it("cancels exactly once per dismissal across repeated connect cycles, without stacking duplicate onRemoved listeners", async () => {
    const fake = installChrome();
    let cancelled = 0;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(() => {
      cancelled += 1;
    });

    await browser.openApproval(authorizeUrl);
    fake.dismiss(101);
    expect(cancelled).toBe(1);

    // A second, independent connect cycle reuses the same browser instance
    // (as the runtime controller does). If listenForDismissal ever attached a
    // second listener instead of being guarded, this single dismissal would
    // fire the cancel callback twice.
    await browser.openApproval(authorizeUrl);
    fake.dismiss(102);
    expect(cancelled).toBe(2);

    await browser.openApproval(authorizeUrl);
    fake.dismiss(103);
    expect(cancelled).toBe(3);
  });

  it("does not treat a window closed by closeApproval as a fresh cancellation, and does not remove it twice", async () => {
    const fake = installChrome();
    let cancelled = 0;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(() => {
      cancelled += 1;
    });

    await browser.openApproval(authorizeUrl);
    await browser.closeApproval();
    expect(fake.removedWindows).toEqual([101]);

    // Chrome still delivers onRemoved for the window the extension itself just
    // closed. That must not be mistaken for the user dismissing a pending
    // authorization, and must not attempt a second chrome.windows.remove.
    fake.dismiss(101);
    expect(cancelled).toBe(0);
    expect(fake.removedWindows).toEqual([101]);
  });

  it("builds the panel from textContent only", () => {
    const panel = read("src/application/provider-status-panel.ts");

    expect(panel).not.toMatch(/innerHTML|outerHTML|eval\(/);
  });

  it("rejects an auth summary whose approval payload carries any key beyond deadline, so the authorize URL or state cannot ship to the DOM", () => {
    const base = {
      schemaVersion: 1,
      providerId: "s3-config",
      method: "identity-center",
      phase: "awaiting-approval",
      approval: {
        deadline: Date.now() + 60_000,
      },
      authState: "not-connected",
      expiresAt: null,
      failureCode: null,
    } as const;

    expect(validateProviderAuthSummary(base)).toBe(true);

    for (const extra of [{ authorizeUrl }, { state: "example-state" }]) {
      const withExtraKey = {
        ...base,
        approval: { ...base.approval, ...extra },
      };
      expect(validateProviderAuthSummary(withExtraKey)).toBe(false);
    }

    expect(validateProviderAuthSummary({ ...base, approval: {} })).toBe(false);
  });
});
