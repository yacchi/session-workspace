import { afterEach, describe, expect, it, vi } from "vitest";

import {
  APPROVAL_WINDOW_HEIGHT,
  APPROVAL_WINDOW_WIDTH,
  ChromeIdentityCenterApprovalWindowBrowser,
  approvalWindowPosition,
  chromeIdentityCenterAuthorizationAreas,
} from "../src/background/provider-runtime-controller";
import {
  ChromeIdentityCenterAuthorizationStore,
  IDENTITY_CENTER_CLIENTS_KEY,
  IDENTITY_CENTER_PENDING_KEY,
  IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
  type IdentityCenterClientRecord,
  type PendingIdentityCenterAuthorization,
} from "../src/infrastructure/identity-center-authorization-store";
import { PKCE_VALUE_PATTERN } from "../src/domain/identity-center-pkce";
import { IDENTITY_CENTER_REDIRECT_URI } from "../src/domain/identity-center-authorization";
import {
  APPROVAL_NOTICE_PAGE,
  decodeApprovalNotice,
  encodeApprovalNotice,
  type ApprovalNotice,
} from "../src/domain/approval-notice";

// This suite exercises the child-window contract from a different angle than
// tests/phase7-approval-window-adversarial.test.ts: it drives the full
// openApproval() path through a spy-instrumented fake chrome, rather than
// unit-testing approvalWindowPosition() in isolation, and it targets failure
// modes (windows.getCurrent rejecting, the exact same window id dismissed
// twice) that file does not cover.

const authorizeUrl =
  "https://oidc.eu-west-1.amazonaws.com/authorize?response_type=code&client_id=example-client&state=example-state";

interface FakeChrome {
  windowsCreate: ReturnType<typeof vi.fn>;
  windowsRemove: ReturnType<typeof vi.fn>;
  tabsCreate: ReturnType<typeof vi.fn>;
  runtimeGetURL: ReturnType<typeof vi.fn>;
  dismiss(windowId: number): void;
}

const installChrome = (options: {
  parent?: chrome.windows.Window | null;
  parentRejects?: boolean;
}): FakeChrome => {
  const listeners: Array<(windowId: number) => void> = [];
  let nextWindowId = 900;
  const windowsCreate = vi.fn(async (data: chrome.windows.CreateData) => {
    nextWindowId += 1;
    return { id: nextWindowId, ...data };
  });
  const windowsRemove = vi.fn(async (windowId: number) => {
    for (const listener of listeners) {
      listener(windowId);
    }
  });
  const tabsCreate = vi.fn(async ({ url }: { url: string }) => {
    return { id: 1, url };
  });
  const runtimeGetURL = vi.fn(
    (path: string) => `chrome-extension://test-extension/${path}`,
  );
  const fake: FakeChrome = {
    windowsCreate,
    windowsRemove,
    tabsCreate,
    runtimeGetURL,
    dismiss(windowId) {
      for (const listener of listeners) {
        listener(windowId);
      }
    },
  };
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: runtimeGetURL,
      },
      windows: {
        create: windowsCreate,
        getCurrent: async () => {
          if (options.parentRejects) {
            throw new Error("no window is currently focused");
          }
          if (!options.parent) {
            throw new Error("no current window");
          }
          return options.parent;
        },
        remove: windowsRemove,
        onRemoved: {
          addListener: (listener: (windowId: number) => void) => {
            listeners.push(listener);
          },
        },
      },
      tabs: {
        create: tabsCreate,
        remove: async () => undefined,
      },
    },
  });
  return fake;
};

const windowRecord = () => ({
  windowId: null as number | null,
  async readApprovalWindow() {
    return this.windowId;
  },
  async writeApprovalWindow(windowId: number) {
    this.windowId = windowId;
  },
  async clearApprovalWindow() {
    this.windowId = null;
  },
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const memoryArea = () => {
  const items: Record<string, unknown> = {};
  const writes: Record<string, unknown>[] = [];
  return {
    items,
    writes,
    area: {
      async get(key: string): Promise<Record<string, unknown>> {
        return Object.hasOwn(items, key) ? { [key]: items[key] } : {};
      },
      async set(next: Record<string, unknown>) {
        writes.push(structuredClone(next));
        Object.assign(items, next);
      },
      async remove(key: string) {
        delete items[key];
      },
    },
  };
};

const client: IdentityCenterClientRecord = {
  schemaVersion: 1,
  region: "ap-northeast-1",
  issuerUrl: "https://example.awsapps.com/start",
  redirectUri: IDENTITY_CENTER_REDIRECT_URI,
  clientId: "example-client-id",
  clientSecret: "example-client-secret",
  clientSecretExpiresAt: 1_900_000_000,
};
const pending: PendingIdentityCenterAuthorization = {
  schemaVersion: 1,
  providerId: "s3-config",
  state: "example_state_".padEnd(43, "s"),
  codeVerifier: "example_verifier_".padEnd(43, "v"),
  region: client.region,
  issuerUrl: client.issuerUrl,
  clientId: client.clientId,
  clientSecret: client.clientSecret,
  redirectUri: client.redirectUri,
  expiresAt: 1_900_000_000_000,
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  vi.restoreAllMocks();
});

describe("Phase 7 approval child-window adversarial checks (2)", () => {
  it("keeps an on-screen child window even when the parent reports negative or absurdly large left/top", async () => {
    const extremeParents: chrome.windows.Window[] = [
      {
        id: 1,
        left: -50_000,
        top: -50_000,
        width: 800,
        height: 600,
      } as chrome.windows.Window,
      {
        id: 2,
        left: 999_999,
        top: 999_999,
        width: 1024,
        height: 768,
      } as chrome.windows.Window,
    ];
    for (const parent of extremeParents) {
      const fake = installChrome({ parent });
      const browser = new ChromeIdentityCenterApprovalWindowBrowser();

      const ok = await browser.openApproval(authorizeUrl);
      expect(ok).toBe(true);

      expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
      const created = fake.windowsCreate.mock.calls[0][0] as {
        left?: number;
        top?: number;
      };
      // Whatever the parent reports, the child's own coordinates must never
      // be negative: a negative left/top is off-screen on every OS Chrome
      // runs on.
      expect(created.left ?? 0).toBeGreaterThanOrEqual(0);
      expect(created.top ?? 0).toBeGreaterThanOrEqual(0);

      Reflect.deleteProperty(globalThis, "chrome");
    }
  });

  it("never calls chrome.tabs.create while opening the approval child window", async () => {
    const fake = installChrome({
      parent: {
        id: 1,
        left: 100,
        top: 100,
        width: 1280,
        height: 800,
      } as chrome.windows.Window,
    });
    const browser = new ChromeIdentityCenterApprovalWindowBrowser();

    await browser.openApproval(authorizeUrl);

    // The approval window must be its own popup window, never a tab in the
    // window the flow was started from.
    expect(fake.tabsCreate).not.toHaveBeenCalled();
    expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
  });

  // A URL whose query string itself contains the substring
  // "chrome-extension" is a deliberate trap: a naive string check would pass
  // even if the implementation built its own extension URL alongside it.
  const trapUri =
    "https://oidc.us-east-1.amazonaws.com/authorize?response_type=code&client_id=example-client&state=chrome-extension-lookalike";
  const notice: ApprovalNotice = {
    target: {
      profileName: "dev-admin",
      roleName: "ExampleRole",
      account: "210987654321",
    },
    reason: "not-kept",
    authorizeUrl: trapUri,
  };
  const parentWindow = {
    id: 1,
    left: 0,
    top: 0,
    width: 1440,
    height: 900,
  } as chrome.windows.Window;

  it("opens the AWS authorize URL untouched when no notice is asked for", async () => {
    const fake = installChrome({ parent: parentWindow });
    const records: Array<[string, Record<string, unknown>]> = [];
    const record = (code: string, detail: Record<string, unknown>) => {
      records.push([code, detail]);
    };
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      undefined,
      record,
      undefined,
      () => null,
    );

    await browser.openApproval(trapUri);

    expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
    const created = fake.windowsCreate.mock.calls[0][0] as {
      url?: string;
      type?: string;
    };
    expect(created.url).toBe(trapUri);
    expect(created.type).toBe("popup");
    expect(fake.runtimeGetURL).not.toHaveBeenCalled();
    expect(records.map(([code]) => code)).toEqual([
      "APPROVAL_WINDOW_OPENED",
      "APPROVAL_PAGE_OPENED",
    ]);
    expect(records[1][1]).toEqual({
      status: "approval-page-opened",
      host: "oidc.us-east-1.amazonaws.com",
    });
  });

  it("opens the extension notice first when a press started the sign-in, carrying the AWS URL exactly", async () => {
    const fake = installChrome({ parent: parentWindow });
    const records: Array<[string, Record<string, unknown>]> = [];
    const record = (code: string, detail: Record<string, unknown>) => {
      records.push([code, detail]);
    };
    const noticeFor = vi.fn(() => notice);
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      undefined,
      record,
      undefined,
      noticeFor,
    );

    await browser.openApproval(trapUri);

    expect(noticeFor).toHaveBeenCalledTimes(1);
    expect(noticeFor).toHaveBeenCalledWith(trapUri);
    expect(fake.runtimeGetURL).toHaveBeenCalledWith(APPROVAL_NOTICE_PAGE);
    expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
    const created = fake.windowsCreate.mock.calls[0][0] as {
      url?: string;
      type?: string;
    };
    const prefix = `chrome-extension://test-extension/${APPROVAL_NOTICE_PAGE}#`;
    expect(created.url?.startsWith(prefix)).toBe(true);
    const fragment = (created.url ?? "").slice(prefix.length);
    expect(fragment.length).toBeGreaterThan(0);
    const decoded = decodeApprovalNotice(fragment);
    expect(decoded?.authorizeUrl).toBe(trapUri);
    expect(decoded).toEqual(notice);
    expect(created.type).toBe("popup");
    expect(records.map(([code]) => code)).toEqual([
      "APPROVAL_WINDOW_OPENED",
      "APPROVAL_NOTICE_OPENED",
    ]);
    expect(records[1][1]).toEqual({
      status: "notice-opened",
      host: "oidc.us-east-1.amazonaws.com",
    });
  });

  it("opens the AWS URL directly when the notice cannot be carried", async () => {
    const uncarried: ApprovalNotice = {
      ...notice,
      // A notice carries only an https: authorize URL, so the window must fall
      // back to the AWS page.
      authorizeUrl: trapUri.replace("https:", "http:"),
    };
    expect(encodeApprovalNotice(uncarried)).toBeNull();

    const fake = installChrome({ parent: parentWindow });
    const records: Array<[string, Record<string, unknown>]> = [];
    const record = (code: string, detail: Record<string, unknown>) => {
      records.push([code, detail]);
    };
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      undefined,
      record,
      undefined,
      () => uncarried,
    );

    await browser.openApproval(trapUri);

    expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
    const created = fake.windowsCreate.mock.calls[0][0] as { url?: string };
    expect(created.url).toBe(trapUri);
    expect(records.map(([code]) => code)).toEqual([
      "APPROVAL_WINDOW_OPENED",
      "APPROVAL_PAGE_OPENED",
    ]);
  });

  it("cancels exactly once when the exact same dismissed window id is delivered twice by chrome.windows.onRemoved", async () => {
    const fake = installChrome({
      parent: {
        id: 1,
        left: 0,
        top: 0,
        width: 1440,
        height: 900,
      } as chrome.windows.Window,
    });
    let cancelled = 0;
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(() => {
      cancelled += 1;
    });

    await browser.openApproval(authorizeUrl);
    const createdId = (await fake.windowsCreate.mock.results[0].value).id;

    // Some Chrome versions have been observed redelivering onRemoved for the
    // same id under contention; the browser must not double-cancel the
    // authorization for one physical dismissal.
    fake.dismiss(createdId);
    fake.dismiss(createdId);

    expect(cancelled).toBe(1);
  });

  it("falls back to a centered, non-throwing position when chrome.windows.getCurrent() itself rejects", async () => {
    const fake = installChrome({ parentRejects: true });
    const browser = new ChromeIdentityCenterApprovalWindowBrowser();

    // The rejection from windows.getCurrent must be swallowed: openApproval
    // still succeeds and still opens exactly one popup window, just without
    // parent-derived coordinates (Chrome then places it itself).
    await expect(browser.openApproval(authorizeUrl)).resolves.toBe(true);

    expect(fake.windowsCreate).toHaveBeenCalledTimes(1);
    const created = fake.windowsCreate.mock.calls[0][0] as {
      left?: number;
      top?: number;
      width?: number;
      height?: number;
      type?: string;
    };
    expect(created.left).toBeUndefined();
    expect(created.top).toBeUndefined();
    expect(created.width).toBe(APPROVAL_WINDOW_WIDTH);
    expect(created.height).toBe(APPROVAL_WINDOW_HEIGHT);
    expect(created.type).toBe("popup");
  });

  it("approvalWindowPosition never returns a position outside a huge, far-off-origin parent's own span", () => {
    const farParent = {
      left: 5_000_000,
      top: -5_000_000,
      width: 1600,
      height: 900,
    };
    const position = approvalWindowPosition(farParent, 480, 720);
    expect(position).not.toBeNull();
    if (!position) {
      return;
    }
    expect(position.left).toBeGreaterThanOrEqual(Math.max(0, farParent.left));
    expect(position.top).toBeGreaterThanOrEqual(0);
    expect(position.left).toBeLessThanOrEqual(farParent.left + farParent.width);
  });

  it("cancels a stored approval window once when a restarted worker hears its dismissal", async () => {
    const first = installChrome({ parent: parentWindow });
    const record = windowRecord();
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      undefined,
      undefined,
      undefined,
      undefined,
      record,
    );
    await browser.openApproval(authorizeUrl);
    const id = (await first.windowsCreate.mock.results[0].value).id;
    expect(record.windowId).toBe(id);

    const restarted = installChrome({ parent: parentWindow });
    const dismissed = vi.fn();
    const events: string[] = [];
    new ChromeIdentityCenterApprovalWindowBrowser(
      dismissed,
      (code) => events.push(code),
      undefined,
      undefined,
      record,
    );
    restarted.dismiss(id + 1);
    await flush();
    expect(dismissed).not.toHaveBeenCalled();
    restarted.dismiss(id);
    restarted.dismiss(id);
    await flush();
    expect(dismissed).toHaveBeenCalledTimes(1);
    expect(events).toEqual(["APPROVAL_WINDOW_DISMISSED"]);
    expect(record.windowId).toBeNull();
  });

  it("never treats its own close as dismissal, including after a worker restart", async () => {
    installChrome({ parent: parentWindow });
    const record = windowRecord();
    const firstDismissed = vi.fn();
    const browser = new ChromeIdentityCenterApprovalWindowBrowser(
      firstDismissed,
      undefined,
      undefined,
      undefined,
      record,
    );
    await browser.openApproval(authorizeUrl);
    await browser.closeApproval();
    await flush();
    expect(firstDismissed).not.toHaveBeenCalled();
    expect(record.windowId).toBeNull();

    await browser.openApproval(authorizeUrl);
    const stored = record.windowId;
    const restarted = installChrome({ parent: parentWindow });
    const dismissed = vi.fn();
    const restoredBrowser = new ChromeIdentityCenterApprovalWindowBrowser(
      dismissed,
      undefined,
      undefined,
      undefined,
      record,
    );
    await restoredBrowser.closeApproval();
    await flush();
    expect(restarted.windowsRemove).toHaveBeenCalledWith(stored);
    expect(dismissed).not.toHaveBeenCalled();
    expect(record.windowId).toBeNull();
  });

  it("constructs lazy authorization areas without chrome", () => {
    Reflect.deleteProperty(globalThis, "chrome");
    expect(() => chromeIdentityCenterAuthorizationAreas()).not.toThrow();
  });

  it("persists the sign-in in session storage only and nothing of it in local", async () => {
    expect(pending.state).toMatch(PKCE_VALUE_PATTERN);
    expect(pending.codeVerifier).toMatch(PKCE_VALUE_PATTERN);
    const local = memoryArea();
    const session = memoryArea();
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: { storage: { local: local.area, session: session.area } },
    });
    const store = new ChromeIdentityCenterAuthorizationStore(
      chromeIdentityCenterAuthorizationAreas(),
    );
    await expect(store.writeClient(client)).resolves.toBeUndefined();
    await expect(store.writePending(pending)).resolves.toBeUndefined();
    await expect(store.writeApprovalWindow(901)).resolves.toBeUndefined();
    expect(Object.keys(local.items)).toEqual([]);
    expect(Object.keys(session.items).sort()).toEqual(
      [
        IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
        IDENTITY_CENTER_CLIENTS_KEY,
        IDENTITY_CENTER_PENDING_KEY,
      ].sort(),
    );

    Object.assign(local.items, JSON.parse(JSON.stringify(local.items)));
    Object.assign(session.items, JSON.parse(JSON.stringify(session.items)));
    const reread = new ChromeIdentityCenterAuthorizationStore(
      chromeIdentityCenterAuthorizationAreas(),
    );
    await expect(
      reread.readClient(client.region, client.issuerUrl),
    ).resolves.toEqual(client);
    await expect(reread.readPending(pending.providerId)).resolves.toEqual(
      pending,
    );
    await expect(reread.readApprovalWindow()).resolves.toBe(901);
  });

  it("rejects pending and window writes without session storage instead of falling back to local", async () => {
    const local = memoryArea();
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: { storage: { local: local.area } },
    });
    const store = new ChromeIdentityCenterAuthorizationStore(
      chromeIdentityCenterAuthorizationAreas(),
    );
    await expect(
      store.writePending(pending).then(
        () => "written",
        () => "rejected",
      ),
    ).resolves.toBe("rejected");
    await expect(
      store.writeApprovalWindow(901).then(
        () => "written",
        () => "rejected",
      ),
    ).resolves.toBe("rejected");
    const localContents = JSON.stringify([local.items, local.writes]);
    expect(localContents).not.toContain(IDENTITY_CENTER_PENDING_KEY);
    expect(localContents).not.toContain(IDENTITY_CENTER_APPROVAL_WINDOW_KEY);
    expect(localContents).not.toContain(pending.codeVerifier);
  });
});
