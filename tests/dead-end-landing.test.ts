import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { SessionService } from "../src/application/session-service";
import {
  ChromeElevationBrowser,
  registerMessageRouter,
} from "../src/background/message-router";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  validateElevationRequest,
  type ElevationResponse,
} from "../src/shared/messages";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

const ACCOUNT = "210987654321";
const OTHER_ACCOUNT = "111111111111";
const REGION = "ap-northeast-1";
const SLOT = `${ACCOUNT}-abcd1234`;
const DEAD_END_TAB = 31;
const DESTINATION = `https://${REGION}.console.aws.amazon.com/systems-manager/x?region=${REGION}`;
const LANDING = `https://${SLOT}.${REGION}.console.aws.amazon.com/systems-manager/x?region=${REGION}`;

const deadEndUrl = (account: string): string => {
  const redirect = `https://${account}.${REGION}.console.aws.amazon.com/systems-manager/x?ca-oauth-flow-id=9e42&hashArgs=%23&isauthcode=true&region=${REGION}&state=hashArgsFromTB_${REGION}_e136`;
  return `https://${REGION}.signin.aws.amazon.com/oauth?client_id=arn&response_type=code&redirect_uri=${encodeURIComponent(redirect)}`;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the wire carries only the dead-end tab id", () => {
  const request = (payload: Record<string, unknown>) => ({
    protocolVersion: ELEVATION_PROTOCOL_VERSION,
    requestId: "r1",
    windowId: REGULAR_WINDOW_ID,
    type: "START_DIRECT_SWITCH",
    payload: { targetProfileName: "working", ...payload },
  });

  it("accepts a positive integer tab id", () => {
    expect(validateElevationRequest(request({ deadEndTabId: 7 }))).not.toBe(
      null,
    );
  });

  it.each([0, -3, 1.5, "7", Number.MAX_SAFE_INTEGER + 1])(
    "refuses %s as a tab id",
    (deadEndTabId) => {
      expect(validateElevationRequest(request({ deadEndTabId }))).toBeNull();
    },
  );

  it("refuses a tab id together with a slot to replace", () => {
    expect(
      validateElevationRequest(
        request({
          deadEndTabId: 7,
          replaceSlotKey: `console.aws.amazon.com|${SLOT}`,
        }),
      ),
    ).toBeNull();
  });

  it("refuses a URL sent beside the tab id", () => {
    expect(
      validateElevationRequest(
        request({ deadEndTabId: 7, deadEndUrl: deadEndUrl(ACCOUNT) }),
      ),
    ).toBeNull();
  });
});

const rawIni = `[credential]
aws_account_id = ${OTHER_ACCOUNT}
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::${ACCOUNT}:role/WorkingRole
`;

const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 4,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const transitions = (): PendingTransitionRepository => {
  const values = new Map<string, unknown>();
  return {
    readAll: async () => [...values.values()] as never,
    save: async (value) => {
      values.set(value.transitionId, value);
    },
    remove: async (id) => {
      values.delete(id);
    },
  };
};

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

const pressFromDeadEnd = async (deadEnd: string | null) => {
  const listeners: Listener[] = [];
  const created: string[] = [];
  const updated: { id: number; props: chrome.tabs.UpdateProperties }[] = [];
  const posted: { redirectUri: string }[] = [];
  const consoleTab = {
    id: 7,
    url: "https://source-slot.us-east-1.console.aws.amazon.com/ec2/home",
    incognito: false,
  };
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      onMessage: {
        addListener: (listener: Listener) => listeners.push(listener),
      },
    },
    tabs: {
      query: async () => [consoleTab],
      create: async ({ url }: { url: string }) => {
        created.push(url);
        return { id: 42 };
      },
      update: async (id: number, props: chrome.tabs.UpdateProperties) => {
        updated.push({ id, props });
        return { id };
      },
      get: async (id: number) => {
        if (id === DEAD_END_TAB) {
          if (deadEnd === null) throw new Error("No tab with id");
          return { id, url: deadEnd, incognito: false };
        }
        return consoleTab;
      },
      sendMessage: async () => undefined,
      remove: async () => undefined,
    },
    storage: {
      local: { get: async () => ({}), set: async () => undefined },
      session: { get: async () => ({}), set: async () => undefined },
    },
    windows: windowsStub(),
  });
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    if (String(url).includes("/sessions/v1/list"))
      return { status: 200, ok: true, json: async () => ({ sessions: [] }) };
    posted.push(JSON.parse(init?.body ?? "{}"));
    return {
      status: 200,
      ok: true,
      json: async () => ({ destination: LANDING }),
    };
  });
  const service = new ConfigurationService({
    read: async () => active(),
    write: async () => undefined,
  });
  const sessions = new SessionService();
  registerMessageRouter(
    service,
    {},
    {
      sessions,
      elevation: new ElevationCoordinator(
        service,
        sessions,
        transitions(),
        new ChromeElevationBrowser(),
      ),
      lifecycle: {} as SessionLifecycleCoordinator,
    },
  );
  const response = await new Promise<ElevationResponse>((resolve) => {
    listeners[0](
      {
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "dead-end-press",
        windowId: REGULAR_WINDOW_ID,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "working", deadEndTabId: DEAD_END_TAB },
      },
      {
        id: "test-extension",
        documentId: "popup-document",
        url: "chrome-extension://test-extension/popup.html",
      },
      (answer) => resolve(answer as ElevationResponse),
    );
  });
  return { response, created, updated, posted };
};

describe("the worker reads the dead end off the tab itself", () => {
  it("refuses when the tab is gone", async () => {
    const { response, posted, updated } = await pressFromDeadEnd(null);
    expect(response).toMatchObject({
      ok: false,
      code: "CONSOLE_SWITCH_TARGET_INVALID",
    });
    expect(posted).toEqual([]);
    expect(updated).toEqual([]);
  });

  it("refuses when the tab is not a dead end", async () => {
    const { response, posted } = await pressFromDeadEnd(DESTINATION);
    expect(response).toMatchObject({
      ok: false,
      code: "CONSOLE_SWITCH_TARGET_INVALID",
    });
    expect(posted).toEqual([]);
  });

  it("refuses a dead end of another account", async () => {
    const { response, posted } = await pressFromDeadEnd(
      deadEndUrl(OTHER_ACCOUNT),
    );
    expect(response).toMatchObject({
      ok: false,
      code: "CONSOLE_SWITCH_TARGET_INVALID",
    });
    expect(posted).toEqual([]);
  });

  it("posts toward the destination and lands in the dead-end tab", async () => {
    const { response, posted, created, updated } = await pressFromDeadEnd(
      deadEndUrl(ACCOUNT),
    );
    expect(response).toMatchObject({ ok: true });
    expect(posted.map((body) => body.redirectUri)).toEqual([DESTINATION]);
    expect(created).toEqual([]);
    expect(updated).toEqual([
      { id: DEAD_END_TAB, props: { url: LANDING, active: true } },
    ]);
  });
});

const listedTarget = {
  read: async () =>
    ({
      kind: "listed" as const,
      sessions: [
        {
          differentiator: SLOT,
          principalArn: `arn:aws:sts::${ACCOUNT}:assumed-role/WorkingRole/someone`,
          accountAlias: null,
          expiresAt: 1,
          sessionId: null,
          authenticatedAt: null,
        },
      ],
    }) as const,
};

describe("a session already open", () => {
  it("navigates the dead-end tab instead of showing the slot's own tab", async () => {
    const created: unknown[] = [];
    const updated: { id: number; props: chrome.tabs.UpdateProperties }[] = [];
    const focused: number[] = [];
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async () => [
          {
            id: 5,
            url: `https://${SLOT}.us-east-1.console.aws.amazon.com/ec2/home`,
            active: false,
            windowId: 11,
            incognito: false,
          },
        ],
        create: async (props: unknown) => {
          created.push(props);
          return { id: 99 };
        },
        update: async (id: number, props: chrome.tabs.UpdateProperties) => {
          updated.push({ id, props });
          return { id };
        },
      },
      windows: {
        update: async (id: number) => {
          focused.push(id);
          return { id };
        },
      },
    });
    const result = await new ChromeElevationBrowser(
      { append: async () => undefined } as never,
      () => 1,
      undefined,
      listedTarget,
    ).arriveAtConsoleSession({
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: ACCOUNT,
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region: null,
      sourceWindow: verifiedRegularWindow({
        verified: true,
        realm: "regular",
        windowId: 11,
      }),
      landing: { tabId: DEAD_END_TAB, destination: DESTINATION },
    });

    expect(result).toMatchObject({ ok: true, tabId: DEAD_END_TAB });
    expect(updated).toEqual([
      { id: DEAD_END_TAB, props: { url: LANDING, active: true } },
    ]);
    expect(created).toEqual([]);
    expect(focused).toEqual([]);
  });
});

describe("an issued session", () => {
  it("lands in the dead-end tab, not a new one", async () => {
    const created: string[] = [];
    const updated: { id: number; props: chrome.tabs.UpdateProperties }[] = [];
    const urls = new Map<number, string>([[DEAD_END_TAB, deadEndUrl(ACCOUNT)]]);
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("Action=login"))
        return {
          ok: true,
          url: `https://${REGION}.console.aws.amazon.com/console/home?login_hint=${SLOT}`,
        };
      return { ok: true, json: async () => ({ sessions: [] }) };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42 };
        },
        get: async (id: number) => ({ id, url: urls.get(id) }),
        update: async (id: number, props: chrome.tabs.UpdateProperties) => {
          updated.push({ id, props });
          if (props.url) urls.set(id, props.url);
          return { id };
        },
      },
    });
    const browser = new ChromeElevationBrowser({
      append: async () => undefined,
    } as never);
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: {
          issue: async (requested) => {
            const request = await requested;
            return request
              ? {
                  ok: true,
                  loginUrl:
                    "https://signin.aws.amazon.com/federation?Action=login",
                  expiresAt: 2,
                }
              : ({ ok: false, aborted: true } as const);
          },
        },
      }),
    });
    const dispatch = await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: ACCOUNT,
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      identityCenterBase: null,
      roleSessionName: null,
      region: null,
      sourceWindow: null,
      shape: "assignment",
      landing: { tabId: DEAD_END_TAB, destination: DESTINATION },
    });

    expect(dispatch).toMatchObject({ ok: true, tabId: DEAD_END_TAB });
    expect(created).toEqual([]);
    expect(updated).toEqual([
      { id: DEAD_END_TAB, props: { url: LANDING, active: true } },
    ]);
  });
});
