import { afterEach, describe, expect, it } from "vitest";

import {
  APPROVAL_WINDOW_HEIGHT,
  APPROVAL_WINDOW_WIDTH,
  ChromeIdentityCenterApprovalWindowBrowser,
} from "../src/background/provider-runtime-controller";
import { ChromeStorageApprovalWindowBoundsRepository } from "../src/infrastructure/approval-window-bounds-repository";
import { validateRememberedApprovalWindowBounds } from "../src/domain/approval-window-bounds";

// The approval window learns its size from the user: whatever bounds they
// resize or move it to are remembered and reused. These tests pin the parts
// that keep that safe — only our own window teaches the preference, stored
// junk never reaches chrome.windows.create, and storage is never allowed to
// cost the user an authorization.

const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client";

const STORAGE_KEY = "settings.approvalWindow";

interface FakeChrome {
  created: chrome.windows.CreateData[];
  parent: chrome.windows.Window | null;
  boundsChanged(window: Partial<chrome.windows.Window>): void;
  omitBoundsEvent: boolean;
}

const installChrome = (options: { omitBoundsEvent?: boolean } = {}) => {
  const boundsListeners: Array<(window: chrome.windows.Window) => void> = [];
  const fake: FakeChrome = {
    created: [],
    parent: {
      id: 1,
      left: 100,
      top: 80,
      width: 1280,
      height: 900,
    } as chrome.windows.Window,
    omitBoundsEvent: options.omitBoundsEvent === true,
    boundsChanged(window) {
      for (const listener of boundsListeners)
        listener(window as chrome.windows.Window);
    },
  };
  let nextWindowId = 100;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      windows: {
        create: async (data: chrome.windows.CreateData) => {
          fake.created.push(data);
          return { id: (nextWindowId += 1) };
        },
        getCurrent: async () => {
          if (!fake.parent) throw new Error("no current window");
          return fake.parent;
        },
        remove: async () => undefined,
        onRemoved: { addListener: () => undefined },
        // A build without the event must degrade to the defaults instead of
        // throwing out of openApproval().
        ...(fake.omitBoundsEvent
          ? {}
          : {
              onBoundsChanged: {
                addListener: (
                  listener: (window: chrome.windows.Window) => void,
                ) => {
                  boundsListeners.push(listener);
                },
              },
            }),
      },
    },
  });
  return fake;
};

interface FakeStorage {
  data: Record<string, unknown>;
  failGet: boolean;
  failSet: boolean;
  area: chrome.storage.StorageArea;
}

const fakeStorage = (initial?: unknown): FakeStorage => {
  const store: FakeStorage = {
    data: initial === undefined ? {} : { [STORAGE_KEY]: initial },
    failGet: false,
    failSet: false,
    area: null as unknown as chrome.storage.StorageArea,
  };
  store.area = {
    get: async (key: string) => {
      if (store.failGet) throw new Error("storage unavailable");
      return key in store.data ? { [key]: store.data[key] } : {};
    },
    set: async (items: Record<string, unknown>) => {
      if (store.failSet) throw new Error("storage unavailable");
      Object.assign(store.data, items);
    },
    remove: async (key: string) => {
      delete store.data[key];
    },
  } as unknown as chrome.storage.StorageArea;
  return store;
};

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const browserWith = (
  storage: FakeStorage,
  events: string[] = [],
): ChromeIdentityCenterApprovalWindowBrowser =>
  new ChromeIdentityCenterApprovalWindowBrowser(
    () => undefined,
    (code) => events.push(code),
    new ChromeStorageApprovalWindowBoundsRepository(storage.area),
  );

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("Phase 7 approval window bounds memory", () => {
  it("remembers the bounds the user resized the approval window to and reuses them", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    const events: string[] = [];
    const browser = browserWith(storage, events);

    await browser.openApproval(authorizeUrl);
    expect(fake.created[0].width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(fake.created[0].height).toBe(APPROVAL_WINDOW_HEIGHT);

    fake.boundsChanged({
      id: 101,
      left: 220,
      top: 140,
      width: 900,
      height: 700,
    });
    await flush();

    expect(storage.data[STORAGE_KEY]).toEqual({
      width: 900,
      height: 700,
      left: 220,
      top: 140,
    });
    // The stored preference is visible in the diagnostics ring, with no
    // geometry or page content in the detail.
    expect(events).toContain("APPROVAL_WINDOW_BOUNDS_REMEMBERED");

    await browser.openApproval(authorizeUrl);
    expect(fake.created[1]).toMatchObject({
      width: 900,
      height: 700,
      left: 220,
      top: 140,
    });
  });

  it("ignores bounds reported for any window other than the approval window", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);
    fake.boundsChanged({ id: 999, left: 0, top: 0, width: 1000, height: 800 });
    await flush();

    expect(storage.data[STORAGE_KEY]).toBeUndefined();

    await browser.openApproval(authorizeUrl);
    expect(fake.created[1].width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(fake.created[1].height).toBe(APPROVAL_WINDOW_HEIGHT);
  });

  it("never stores a size outside the sanity limits", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);
    fake.boundsChanged({ id: 101, left: 10, top: 10, width: 12, height: 700 });
    fake.boundsChanged({
      id: 101,
      left: 10,
      top: 10,
      width: 900,
      height: 9000,
    });
    fake.boundsChanged({
      id: 101,
      left: Number.NaN,
      top: 10,
      width: 900,
      height: 700,
    });
    await flush();

    expect(storage.data[STORAGE_KEY]).toBeUndefined();
  });

  it("falls back to the defaults and self-heals when the stored bounds are unusable", async () => {
    for (const stored of [
      { width: 20, height: 700, left: 0, top: 0 },
      { width: 9000, height: 700, left: 0, top: 0 },
      { width: 900, height: 700, left: 0 },
      { width: "900", height: 700, left: 0, top: 0 },
      "not-an-object",
    ]) {
      const fake = installChrome();
      const storage = fakeStorage(stored);
      const browser = browserWith(storage);

      await browser.openApproval(authorizeUrl);

      expect(validateRememberedApprovalWindowBounds(stored)).toBe(false);
      expect(fake.created[0].width).toBe(APPROVAL_WINDOW_WIDTH);
      expect(fake.created[0].height).toBe(APPROVAL_WINDOW_HEIGHT);
      // Invalid data is removed rather than re-read on every approval.
      expect(storage.data[STORAGE_KEY]).toBeUndefined();
      Reflect.deleteProperty(globalThis, "chrome");
    }
  });

  it("clamps a remembered position into the parent window", async () => {
    const fake = installChrome();
    // Saved on a monitor that is no longer attached: far to the right of, and
    // below, the window the flow is started from.
    const storage = fakeStorage({
      width: 600,
      height: 500,
      left: 9000,
      top: 7000,
    });
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);

    const created = fake.created[0];
    expect(created.width).toBe(600);
    expect(created.height).toBe(500);
    expect(created.left).toBe(100 + 1280 - 600);
    expect(created.top).toBe(80 + 900 - 500);
  });

  it("keeps a remembered size when the parent geometry is unavailable", async () => {
    const fake = installChrome();
    fake.parent = null;
    const storage = fakeStorage({
      width: 900,
      height: 700,
      left: 220,
      top: 140,
    });
    const browser = browserWith(storage);

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);

    expect(fake.created[0]).toEqual({
      url: authorizeUrl,
      type: "popup",
      width: 900,
      height: 700,
      focused: true,
    });
  });

  it("opens the window even when storage fails on read and on write", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    storage.failGet = true;
    storage.failSet = true;
    const events: string[] = [];
    const browser = browserWith(storage, events);

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);
    expect(fake.created[0].width).toBe(APPROVAL_WINDOW_WIDTH);

    fake.boundsChanged({
      id: 101,
      left: 220,
      top: 140,
      width: 900,
      height: 700,
    });
    await flush();

    expect(storage.data[STORAGE_KEY]).toBeUndefined();
    // A failed write is not reported as a remembered preference.
    expect(events).not.toContain("APPROVAL_WINDOW_BOUNDS_REMEMBERED");
  });

  it("opens the window when the bounds event is unavailable", async () => {
    const fake = installChrome({ omitBoundsEvent: true });
    const storage = fakeStorage();
    const browser = browserWith(storage);

    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);
    expect(fake.created[0].width).toBe(APPROVAL_WINDOW_WIDTH);
  });
});
