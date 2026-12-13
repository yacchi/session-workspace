import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProjectEntryOpenRequest } from "../src/application/elevation-coordinator";
import type { ListedSession } from "../src/domain/console-federation";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const MATERIAL = {
  iamRoleArn: "arn:aws:iam::111111111111:role/managed/AccountFullAccessRole",
  idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
};

const HOME_ENTRY =
  "https://signin.aws.amazon.com/v1/authenticate?iamRoleArn=arn%3Aaws%3Aiam%3A%3A111111111111%3Arole%2Fmanaged%2FAccountFullAccessRole&redirectUrl=https%3A%2F%2Fconsole.aws.amazon.com%2Fconsole%2Fhome%3Fregion%3Dus-east-1&idcInstanceArn=arn%3Aaws%3Asso%3A%3A%3Ainstance%2Fssoins-example000000000";

const LANDING_ENTRY =
  "https://signin.aws.amazon.com/v1/authenticate?iamRoleArn=arn%3Aaws%3Aiam%3A%3A111111111111%3Arole%2Fmanaged%2FAccountFullAccessRole&redirectUrl=https%3A%2F%2Fus-east-1.console.aws.amazon.com%2Fec2%2Fhome%3Fregion%3Dus-east-1&idcInstanceArn=arn%3Aaws%3Asso%3A%3A%3Ainstance%2Fssoins-example000000000";

const ARRIVED =
  "https://abcd1234.us-east-1.console.aws.amazon.com/console/home?region=us-east-1";

type TabStore = "arrived" | { url: string } | "closed";

const stubTabs = (
  options: {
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
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      create: async (props: unknown) => {
        created.push(props);
        const id = next;
        next += 1;
        store(id);
        return { id };
      },
      update: async (id: number, props: unknown) => {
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

const listedSession = (index: number): ListedSession => ({
  differentiator: `111111111111-abcd000${index}`,
  principalArn: `arn:aws:sts::111111111111:assumed-role/AccountFullAccessRole/s${index}`,
  accountAlias: null,
  expiresAt: 0,
  sessionId: null,
  authenticatedAt: null,
});

const projectPayload = (
  overrides: Partial<ProjectEntryOpenRequest> = {},
): ProjectEntryOpenRequest => ({
  transitionId: "t1",
  targetProfileName: "project-root",
  accountRef: "111111111111",
  roleName: "AccountFullAccessRole",
  displayName: null,
  color: null,
  identityCenterBase: null,
  roleSessionName: null,
  region: "us-east-1",
  sourceWindow: null,
  projectEntry: MATERIAL,
  ...overrides,
});

const createBrowser = async (options: { listed?: number } = {}) => {
  const events: { code: string; level: string; detail?: string }[] = [];
  const sessions = Array.from({ length: options.listed ?? 0 }, (_, index) =>
    listedSession(index),
  );
  const listing = {
    read: vi.fn(async () => ({ kind: "listed", sessions })),
  };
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
  return { browser, events };
};

const ok = (tabId: number | null) => ({
  ok: true,
  tabId,
  issuedAt: expect.any(Number),
  expiresAt: null,
  route: "project",
  opener: "project-entry",
});

describe("the router opens the project entry", () => {
  it("opens a quiet press in an inactive tab, waits for arrival, removes the tab and answers no tab id", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser();

    const dispatch = await browser.openProjectEntry(
      projectPayload({ quietly: true }),
    );

    expect(tabs.created).toEqual([{ url: HOME_ENTRY, active: false }]);
    expect(tabs.removed).toEqual([42]);
    expect(dispatch).toEqual(ok(null));
  });

  it("answers an endpoint refusal and removes the helper tab when a quiet helper never arrives", async () => {
    const tabs = stubTabs({ stores: "closed" });
    const { browser } = await createBrowser();

    const dispatch = await browser.openProjectEntry(
      projectPayload({ quietly: true }),
    );

    expect(tabs.removed).toEqual([42]);
    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
  });

  it("updates the landing dead-end tab into the entry and activates it", async () => {
    const tabs = stubTabs({
      initial: {
        9: "https://us-east-1.console.aws.amazon.com/ec2/home?region=us-east-1",
      },
    });
    const { browser } = await createBrowser();

    const dispatch = await browser.openProjectEntry(
      projectPayload({
        region: null,
        landing: {
          tabId: 9,
          destination:
            "https://us-east-1.console.aws.amazon.com/ec2/home?region=us-east-1",
        },
      }),
    );

    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([
      { id: 9, props: { url: LANDING_ENTRY, active: true } },
    ]);
    expect(dispatch).toEqual(ok(9));
  });

  it("updates a replaced tab without activating it", async () => {
    const tabs = stubTabs({ initial: { 7: "https://example.com/" } });
    const { browser } = await createBrowser();

    const dispatch = await browser.openProjectEntry(
      projectPayload({ replacing: { intoTab: 7 } }),
    );

    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([{ id: 7, props: { url: HOME_ENTRY } }]);
    expect(dispatch).toEqual(ok(7));
  });

  it("points the entry at the Console home for the region on a plain press", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser();

    const dispatch = await browser.openProjectEntry(projectPayload());

    expect(tabs.created).toEqual([{ url: HOME_ENTRY, active: true }]);
    expect(tabs.updated).toEqual([]);
    expect(dispatch).toEqual(ok(42));
  });

  it("refuses at the session limit without opening or updating any tab", async () => {
    const tabs = stubTabs();
    const { browser } = await createBrowser({ listed: 5 });

    const dispatch = await browser.openProjectEntry(projectPayload());

    expect(tabs.created).toEqual([]);
    expect(tabs.updated).toEqual([]);
    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });
  });

  it.each([
    ["an invalid IdC instance", { ...MATERIAL, idcInstanceArn: "bogus" }],
    [
      "a non-role IAM principal",
      {
        ...MATERIAL,
        iamRoleArn: "arn:aws:iam::111111111111:user/someone",
      },
    ],
  ])(
    "refuses %s as a target without opening or updating a tab",
    async (_label, projectEntry) => {
      const tabs = stubTabs();
      const { browser } = await createBrowser();

      const dispatch = await browser.openProjectEntry(
        projectPayload({ projectEntry }),
      );

      expect(tabs.created).toEqual([]);
      expect(tabs.updated).toEqual([]);
      expect(dispatch).toEqual({
        ok: false,
        code: "CONSOLE_SWITCH_TARGET_INVALID",
      });
    },
  );

  it("looks up the entry material with credentials included from the connected-accounts endpoint", async () => {
    stubTabs();
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            roles: [
              {
                accountId: "111111111111",
                roleArn: MATERIAL.iamRoleArn,
                idcInstanceArn: MATERIAL.idcInstanceArn,
                isProject: true,
              },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { browser } = await createBrowser();

    const lookup = await browser.lookUpProjectEntry({
      accountRef: "111111111111",
      roleName: "AccountFullAccessRole",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://signin.aws.amazon.com/sessions/v1/connected-accounts",
      expect.objectContaining({ credentials: "include" }),
    );
    expect(lookup).toEqual({ kind: "listed", material: MATERIAL });
  });

  it("reports an unavailable lookup when the connected-accounts endpoint answers 404", async () => {
    stubTabs();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(null, { status: 404 })),
    );
    const { browser } = await createBrowser();

    const lookup = await browser.lookUpProjectEntry({
      accountRef: "111111111111",
      roleName: "AccountFullAccessRole",
    });

    expect(lookup).toEqual({ kind: "unavailable", status: "404" });
  });
});
