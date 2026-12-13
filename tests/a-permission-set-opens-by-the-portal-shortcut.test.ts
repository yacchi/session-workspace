import { afterEach, describe, expect, it, vi } from "vitest";

import type { ConsoleSessionIssueRequest } from "../src/application/elevation-coordinator";
import type { IssuingChoice } from "../src/background/provider-runtime-controller";
import type {
  PortalShortcutAccess,
  PortalShortcutSession,
} from "../src/domain/portal-shortcut";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const START_URL = "https://example.awsapps.com/start";
const ARRIVED =
  "https://abcd1234.us-east-1.console.aws.amazon.com/console/home?region=us-east-1";
const HOME_SHORTCUT =
  "https://example.awsapps.com/start/#/console?account_id=111111111111&role_name=ExampleAdmin&destination=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3Fregion%3Dus-east-1";

type TabStore = "arrived" | { url: string } | "closed";

const stubTabs = (
  options: {
    createThrows?: boolean;
    updateThrows?: boolean;
    stores?: TabStore;
    initial?: Record<number, string>;
  } = {},
) => {
  const urls = new Map<number, string>(
    Object.entries(options.initial ?? {}).map(([id, url]) => [Number(id), url]),
  );
  const created: unknown[] = [];
  const updated: { id: number; props: unknown }[] = [];
  const removed: number[] = [];
  let next = 42;
  const store = (id: number): void => {
    const stores = options.stores ?? "arrived";
    if (stores === "arrived") urls.set(id, ARRIVED);
    else if (stores !== "closed") urls.set(id, stores.url);
  };
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({ sessions: [] }),
  }));
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      create: async (props: unknown) => {
        if (options.createThrows) throw new Error("no tab");
        created.push(props);
        const id = next;
        next += 1;
        store(id);
        return { id };
      },
      update: async (id: number, props: unknown) => {
        if (options.updateThrows) throw new Error("no tab");
        updated.push({ id, props });
        store(id);
        return { id };
      },
      get: async (id: number) => {
        if (!urls.has(id)) throw new Error("absent");
        return { id, url: urls.get(id) };
      },
      remove: async (id: number) => {
        removed.push(id);
        if (!urls.has(id)) throw new Error("absent");
        urls.delete(id);
      },
      sendMessage: async () => null,
    },
  });
  return { created, updated, removed };
};

const refusingIssuer = () => ({
  issue: vi.fn(async () => ({
    ok: false,
    code: "SESSION_ISSUE_ROLE_REFUSED",
  })),
});

const listedSession = (index: number) => ({
  differentiator: `111111111111-abcd000${index}`,
  principalArn: `arn:aws:sts::111111111111:assumed-role/ExampleAdmin/s${index}`,
  accountAlias: null,
  expiresAt: 0,
  sessionId: null,
  authenticatedAt: null,
});

const issuePayload = (
  overrides: Partial<ConsoleSessionIssueRequest> = {},
): ConsoleSessionIssueRequest => ({
  transitionId: "t1",
  targetProfileName: "team-admin",
  accountRef: "111111111111",
  roleName: "ExampleAdmin",
  displayName: null,
  color: null,
  identityCenterBase: null,
  roleSessionName: null,
  region: "us-east-1",
  sourceWindow: null,
  shape: "assignment",
  ...overrides,
});

const createBrowser = async (
  options: {
    answer?: PortalShortcutSession;
    startUrl?: string;
    listed?: number;
    portalShortcut?: () => PortalShortcutAccess | null;
  } = {},
) => {
  const events: { code: string; level: string; detail?: string }[] = [];
  const sessions = Array.from({ length: options.listed ?? 0 }, (_, index) =>
    listedSession(index),
  );
  const listing = {
    read: vi.fn(async () => ({ kind: "listed", sessions })),
  };
  const issuer = refusingIssuer();
  const access = {
    startUrl: options.startUrl ?? START_URL,
    session: vi.fn(
      async (): Promise<PortalShortcutSession> =>
        options.answer ?? { kind: "signed-in" },
    ),
  };
  const portalShortcut = vi.fn(options.portalShortcut ?? (() => access));
  const { ChromeElevationBrowser } = await import(
    "../src/background/message-router"
  );
  const browser = new ChromeElevationBrowser(
    {
      append: async (event: {
        code: string;
        level: string;
        detail?: string;
      }) => {
        events.push({
          code: event.code,
          level: event.level,
          detail: event.detail,
        });
      },
    } as never,
    undefined,
    undefined,
    listing as never,
  );
  browser.enableSessionIssuing({
    base: { read: async () => null, write: async () => undefined },
    issuer: async (): Promise<IssuingChoice> => ({
      kind: "issuer",
      providerId: "p1",
      issuer: issuer as never,
    }),
    portalShortcut,
  });
  return { browser, events, issuer, access, portalShortcut };
};

const ok = (tabId: number | null) => ({
  ok: true,
  tabId,
  issuedAt: expect.any(Number),
  expiresAt: null,
  route: "assignment",
  opener: "portal-shortcut",
});

describe("A permission set opens by the access-portal shortcut", () => {
  it("opens the shortcut in a new active tab without issuing", async () => {
    const tabs = stubTabs();
    const { browser, events, issuer, portalShortcut } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toEqual(ok(42));
    expect(tabs.created).toEqual([{ url: HOME_SHORTCUT, active: true }]);
    expect(tabs.updated).toEqual([]);
    expect(issuer.issue).not.toHaveBeenCalled();
    expect(portalShortcut.mock.calls).toEqual([["p1"]]);
    expect(events).toContainEqual(
      expect.objectContaining({
        code: "CONSOLE_DESTINATION_HOME_ABSENT",
        level: "info",
      }),
    );
  });

  it("never issues through a speculation it was pressed with", async () => {
    const tabs = stubTabs();
    const { browser, issuer, access } = await createBrowser();
    const speculation = browser.speculateConsoleSessionIssue({
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "ExampleAdmin",
      identityCenterBase: null,
      roleSessionName: null,
      shape: "assignment",
    });

    const dispatch = await browser.issueConsoleSession(
      issuePayload(),
      speculation ?? undefined,
    );

    expect(dispatch).toEqual(ok(42));
    expect(tabs.created).toEqual([{ url: HOME_SHORTCUT, active: true }]);
    const adopted = await (
      speculation as unknown as {
        adopt(
          listing: Promise<unknown>,
          destination: Promise<unknown>,
        ): Promise<unknown>;
      }
    ).adopt(Promise.resolve([]), Promise.resolve(null));
    expect(adopted).toBeNull();
    expect(issuer.issue).not.toHaveBeenCalled();
    expect(access.session).toHaveBeenCalledTimes(1);
  });

  it("refuses at the session limit before asking for the portal session", async () => {
    const tabs = stubTabs();
    const { browser, access } = await createBrowser({ listed: 5 });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });
    expect(access.session).not.toHaveBeenCalled();
    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([]);
  });

  it("asks for authorization when the portal is signed out", async () => {
    const tabs = stubTabs();
    const { browser, events } = await createBrowser({
      answer: { kind: "signed-out" },
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toEqual({
      ok: false,
      code: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
    });
    expect(tabs.created).toEqual([]);
    const note = events.find(
      (event) => event.code === "SESSION_ISSUE_UNAUTHORIZED",
    );
    expect(note?.level).toBe("error");
    expect(note?.detail).toContain("status=AUTHORIZATION_EXPIRED");
  });

  it("reports an unreadable portal session without opening a tab", async () => {
    const tabs = stubTabs();
    const { browser, events } = await createBrowser({
      answer: { kind: "failed", code: "AUTH_UNREADABLE" },
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toEqual({
      ok: false,
      code: "SOURCE_IDENTITY_UNAVAILABLE",
    });
    expect(tabs.created).toEqual([]);
    const note = events.find(
      (event) => event.code === "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
    );
    expect(note?.level).toBe("error");
    expect(note?.detail).toContain("status=AUTH_UNREADABLE");
  });

  it("declines without issuing while the portal session is unready", async () => {
    const tabs = stubTabs();
    const { browser, events, issuer } = await createBrowser({
      answer: { kind: "unready" },
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toBeNull();
    expect(events).toContainEqual(
      expect.objectContaining({
        code: "SESSION_ISSUE_PROVIDER_UNREADY",
        level: "info",
      }),
    );
    expect(issuer.issue).not.toHaveBeenCalled();
    expect(tabs.created).toEqual([]);
  });

  it("opens a quiet press in an inactive helper and closes it on arrival", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(
      issuePayload({ quietly: true }),
    );

    expect(dispatch).toEqual(ok(null));
    expect(tabs.created).toEqual([{ url: HOME_SHORTCUT, active: false }]);
    expect(tabs.updated).toEqual([]);
    expect(tabs.removed).toEqual([42]);
  });

  it("closes a quiet helper that never arrives", async () => {
    const tabs = stubTabs({ stores: { url: HOME_SHORTCUT } });
    const { browser } = await createBrowser();
    const { CONSOLE_TAB_READY_ATTEMPTS, CONSOLE_TAB_READY_INTERVAL_MS } =
      await import("../src/background/message-router");
    vi.useFakeTimers();

    const pending = browser.issueConsoleSession(
      issuePayload({ quietly: true }),
    );
    await vi.advanceTimersByTimeAsync(
      CONSOLE_TAB_READY_ATTEMPTS * CONSOLE_TAB_READY_INTERVAL_MS,
    );

    expect(await pending).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
    expect(tabs.removed).toEqual([42]);
  });

  it("answers unanswered when the quiet helper was closed first", async () => {
    const tabs = stubTabs({ stores: "closed" });
    const { browser } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(
      issuePayload({ quietly: true }),
    );

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
    expect(tabs.removed).toEqual([42]);
  });

  it("issues an assumed press or one without a shape", async () => {
    for (const payload of [
      issuePayload({
        shape: "assumed",
        accountRef: "222222222222",
        roleName: "ExampleOps",
        identityCenterBase: {
          accountId: "111111111111",
          roleName: "ExampleAdmin",
        },
      }),
      (() => {
        const unshaped = issuePayload();
        delete unshaped.shape;
        return unshaped;
      })(),
    ]) {
      const tabs = stubTabs();
      const { browser, issuer, access } = await createBrowser();

      const dispatch = await browser.issueConsoleSession(payload);

      expect(dispatch).toEqual({
        ok: false,
        code: "TARGET_IDENTITY_MISMATCH",
      });
      expect(issuer.issue).toHaveBeenCalled();
      expect(access.session).not.toHaveBeenCalled();
      expect(tabs.created).toEqual([]);
    }
  });

  it("issues when the connection has no portal shortcut or it throws", async () => {
    for (const portalShortcut of [
      () => null,
      () => {
        throw new Error("unavailable");
      },
    ]) {
      stubTabs();
      const { browser, issuer } = await createBrowser({ portalShortcut });

      const dispatch = await browser.issueConsoleSession(issuePayload());

      expect(dispatch).toEqual({
        ok: false,
        code: "TARGET_IDENTITY_MISMATCH",
      });
      expect(issuer.issue).toHaveBeenCalled();
    }
  });

  it("names the permission set rather than the reserved role", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser();

    await browser.issueConsoleSession(
      issuePayload({
        roleName: "AWSReservedSSO_ReadOnly_0123456789abcdef",
        identityCenterBase: {
          accountId: "111111111111",
          roleName: "ReadOnly",
        },
      }),
    );

    expect(tabs.created).toEqual([
      {
        url: HOME_SHORTCUT.replace(
          "role_name=ExampleAdmin",
          "role_name=ReadOnly",
        ),
        active: true,
      },
    ]);
  });

  it("activates the reader's dead-end tab with the shortcut to its destination", async () => {
    const tabs = stubTabs({
      initial: { 9: "https://example.awsapps.com/start/" },
    });
    const { browser, events } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(
      issuePayload({
        region: null,
        landing: {
          tabId: 9,
          destination:
            "https://us-east-1.console.aws.amazon.com/ec2/home?region=us-east-1",
        },
      } as Partial<ConsoleSessionIssueRequest>),
    );

    expect(dispatch).toEqual(ok(9));
    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([
      {
        id: 9,
        props: {
          url: "https://example.awsapps.com/start/#/console?account_id=111111111111&role_name=ExampleAdmin&destination=https%3A%2F%2Fus-east-1.console.aws.amazon.com%2Fec2%2Fhome%3Fregion%3Dus-east-1",
          active: true,
        },
      },
    ]);
    expect(
      events.some((event) => event.code.startsWith("CONSOLE_DESTINATION_HOME")),
    ).toBe(false);
  });

  it("replaces a dead-end tab without activating it", async () => {
    const tabs = stubTabs({
      initial: { 7: "https://example.awsapps.com/start/" },
    });
    const { browser } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(
      issuePayload({ replacing: { intoTab: 7 } }),
    );

    expect(dispatch).toEqual(ok(7));
    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([{ id: 7, props: { url: HOME_SHORTCUT } }]);
  });

  it("opens a new active tab when there is no tab to replace", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser();

    const dispatch = await browser.issueConsoleSession(
      issuePayload({ replacing: { intoTab: null } }),
    );

    expect(dispatch).toEqual(ok(42));
    expect(tabs.created).toEqual([{ url: HOME_SHORTCUT, active: true }]);
    expect(tabs.updated).toEqual([]);
  });

  it("answers tab unavailable when the tab cannot be opened", async () => {
    for (const [stub, payload] of [
      [{ createThrows: true }, issuePayload()],
      [{ createThrows: true }, issuePayload({ quietly: true })],
      [
        {
          updateThrows: true,
          initial: { 7: "https://example.awsapps.com/start/" },
        },
        issuePayload({ replacing: { intoTab: 7 } }),
      ],
    ] as const) {
      stubTabs(stub);
      const { browser } = await createBrowser();

      const dispatch = await browser.issueConsoleSession(payload);

      expect(dispatch).toEqual({
        ok: false,
        code: "CONSOLE_TAB_UNAVAILABLE",
      });
    }
  });

  it("refuses a start URL that is not https", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser({
      startUrl: "http://example.awsapps.com/start",
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_TARGET_INVALID",
    });
    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([]);
  });
});
