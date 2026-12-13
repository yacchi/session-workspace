import { afterEach, describe, expect, it } from "vitest";

import {
  APPROVAL_WINDOW_HEIGHT,
  APPROVAL_WINDOW_WIDTH,
  ChromeIdentityCenterApprovalWindowBrowser,
} from "../src/background/provider-runtime-controller";
import { ChromeStorageApprovalWindowBoundsRepository } from "../src/infrastructure/approval-window-bounds-repository";

// Adversarial coverage for the remembered approval-window bounds feature,
// beyond what phase7-approval-window-memory.test.ts already pins: a stored
// value must never be trusted at face value, an unrelated window must never
// perturb what is remembered, and a storage failure must never cost the user
// an authorization.

const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?response_type=code&client_id=example-client";

const STORAGE_KEY = "settings.approvalWindow";

interface FakeChrome {
  created: chrome.windows.CreateData[];
  parent: chrome.windows.Window | null;
  boundsChanged(window: Partial<chrome.windows.Window>): void;
}

const installChrome = (): FakeChrome => {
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
        onBoundsChanged: {
          addListener: (listener: (window: chrome.windows.Window) => void) => {
            boundsListeners.push(listener);
          },
        },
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

describe("Phase 7 approval window bounds adversarial (size/position)", () => {
  it("falls back to defaults for a stored width of 5 and a stored height of 99999", async () => {
    const fake = installChrome();
    const storage = fakeStorage({
      width: 5,
      height: 99999,
      left: 0,
      top: 0,
    });
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);

    expect(fake.created[0].width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(fake.created[0].height).toBe(APPROVAL_WINDOW_HEIGHT);
    // Corruption is scrubbed, not left to be re-read on the next approval.
    expect(storage.data[STORAGE_KEY]).toBeUndefined();
  });

  it("keeps a remembered position that is far off to the right fully inside the parent window", async () => {
    const fake = installChrome();
    const storage = fakeStorage({
      // Within the sanity coordinate ceiling (so the value is accepted as a
      // remembered preference), but far to the right of and below the parent
      // window used to launch this flow.
      width: 700,
      height: 600,
      left: 20_000,
      top: 15_000,
    });
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);

    const created = fake.created[0];
    const parent = fake.parent as chrome.windows.Window;
    expect(created.left).toBe(
      (parent.left as number) + (parent.width as number) - 700,
    );
    expect(created.top).toBe(
      (parent.top as number) + (parent.height as number) - 600,
    );
    // The window must land inside the parent's screen span, never beyond it.
    expect(
      (created.left as number) + (created.width as number),
    ).toBeLessThanOrEqual((parent.left as number) + (parent.width as number));
    expect(
      (created.top as number) + (created.height as number),
    ).toBeLessThanOrEqual((parent.top as number) + (parent.height as number));
  });

  it("leaves the remembered bounds untouched when onBoundsChanged fires for an unrelated window id", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    const events: string[] = [];
    const browser = browserWith(storage, events);

    await browser.openApproval(authorizeUrl);
    // Our own window resizes and is remembered.
    fake.boundsChanged({ id: 101, left: 50, top: 60, width: 800, height: 650 });
    await flush();
    expect(storage.data[STORAGE_KEY]).toEqual({
      width: 800,
      height: 650,
      left: 50,
      top: 60,
    });

    // A completely unrelated window (e.g. the user's browser window, or a
    // stale id from a previous flow) reports bounds afterward.
    fake.boundsChanged({
      id: 424242,
      left: 0,
      top: 0,
      width: 1600,
      height: 1200,
    });
    await flush();

    expect(storage.data[STORAGE_KEY]).toEqual({
      width: 800,
      height: 650,
      left: 50,
      top: 60,
    });
    expect(
      events.filter((e) => e === "APPROVAL_WINDOW_BOUNDS_REMEMBERED"),
    ).toHaveLength(1);
  });

  it("still opens the window at defaults when a previously-healthy storage area starts throwing on read", async () => {
    const fake = installChrome();
    const storage = fakeStorage({
      width: 900,
      height: 700,
      left: 220,
      top: 140,
    });
    const browser = browserWith(storage);

    // First open succeeds normally with the remembered bounds.
    await browser.openApproval(authorizeUrl);
    expect(fake.created[0].width).toBe(900);

    // The storage area becomes unavailable (e.g. quota/service worker issue).
    storage.failGet = true;
    await browser.openApproval(authorizeUrl);

    expect(fake.created[1].width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(fake.created[1].height).toBe(APPROVAL_WINDOW_HEIGHT);
  });

  it("stores only the final bounds when resize events fire in rapid succession", async () => {
    const fake = installChrome();
    const storage = fakeStorage();
    const browser = browserWith(storage);

    await browser.openApproval(authorizeUrl);

    // Simulate a drag-resize producing a burst of intermediate frames before
    // any write has had a chance to settle.
    fake.boundsChanged({ id: 101, left: 10, top: 10, width: 500, height: 400 });
    fake.boundsChanged({ id: 101, left: 20, top: 20, width: 600, height: 450 });
    fake.boundsChanged({ id: 101, left: 30, top: 30, width: 700, height: 500 });
    fake.boundsChanged({ id: 101, left: 40, top: 40, width: 800, height: 550 });
    await flush();

    // The stored value must be a clean, single snapshot matching the last
    // event, never a mix of fields from different events.
    expect(storage.data[STORAGE_KEY]).toEqual({
      width: 800,
      height: 550,
      left: 40,
      top: 40,
    });
  });
});
