import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionIssueResult } from "../src/application/identity-center-session-issuer";
import { SessionService } from "../src/application/session-service";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";
import { resolveConfiguration } from "../src/domain/configuration";
import { SESSIONS_LIST_URL } from "../src/domain/console-federation";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import { extractIdentitySlotKey } from "../src/domain/session";
import { ConsoleSessionListingSource } from "../src/infrastructure/console-session-listing";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

// A MOVE BETWEEN ROLES OF ONE ACCOUNT TAKES THE PAGE IT WAS PRESSED ON.
//
// 実測 on the harness (build 2bef241): pressing "close and move" opened a tab
// at AWS's logout, the reader's page showed its session as signed out for
// three seconds, and only then was it carried to the new slot. The reader was
// told the page they are on goes with them and the count does not grow.
//
// So: with room for one more, the reader's page lands in the new session, the
// session's other pages follow it, and only once AWS lists the new session is
// the old one signed out. With no room, the old one is signed out first.
// Either way no tab is opened for the arrival.
//
// Everything below is the real coordinator over the real browser adapter, the
// real registry and the real list cache; only `chrome.tabs`, the network and
// the issuer are simulated.

const rawIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base

[org-alpha-readonly]
aws_account_id = 222222222222
role_name = ReadOnlyAccess
source_profile = sso-base
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 7,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const WINDOW = 1;
const OLD = "222222222222-old00001";
const pageOf = (differentiator: string, rest = "/ec2/home#Instances:") =>
  `https://${differentiator}.ap-northeast-1.console.aws.amazon.com${rest}`;
const LOGIN = "https://signin.aws.amazon.com/federation?Action=login&t=1";
const LOGOUT =
  /^https:\/\/signin\.aws\.amazon\.com\/sessions\/([^/]+)\/v1\/logout$/;
const readOnly = "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/reader";
const admin =
  "arn:aws:sts::222222222222:assumed-role/AdministratorAccess/reader";

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  events: ProviderDiagnosticEvent[] = [];
  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
  detail(code: string): string | undefined {
    return this.events.find((event) => event.code === code)?.detail;
  }
  codes(): string[] {
    return this.events.map((event) => event.code);
  }
}

type Tab = { id: number; url: string; windowId: number; active: boolean };

const world = async (options: {
  // Sessions of another account held beside the one being given up.
  besides?: number;
  issued?: SessionIssueResult;
  // AWS answers the logout and keeps the session anyway.
  logoutIgnored?: boolean;
  // The target role is already held, in a slot of its own.
  targetHeldIn?: string;
}) => {
  // What AWS holds, by differentiator, in the order it was made.
  const aws = new Map<string, string>([[OLD, readOnly]]);
  if (options.targetHeldIn) {
    aws.set(options.targetHeldIn, admin);
  }
  for (let index = 0; index < (options.besides ?? 0); index += 1) {
    aws.set(
      `333333333333-fill000${index}`,
      "arn:aws:sts::333333333333:assumed-role/ReadOnlyAccess/reader",
    );
  }
  const tabs = new Map<number, Tab>([
    [7, { id: 7, url: pageOf(OLD), windowId: WINDOW, active: true }],
    [
      8,
      {
        id: 8,
        url: pageOf(OLD, "/s3/home"),
        windowId: WINDOW,
        active: false,
      },
    ],
  ]);
  // Every act on the browser and on AWS, in the order it happened.
  const acts: string[] = [];
  const created: { url: string; active: boolean }[] = [];
  const updated: { id: number; url: string }[] = [];
  let minted = 0;
  let nextTab = 100;

  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      query: async (query: { windowId?: number; active?: boolean }) =>
        [...tabs.values()]
          .filter(
            (tab) =>
              (query.windowId === undefined ||
                tab.windowId === query.windowId) &&
              (query.active === undefined || tab.active === query.active),
          )
          .map((tab) => ({ ...tab, incognito: false })),
      get: async (id: number) => {
        const tab = tabs.get(id);
        if (!tab) {
          throw new Error("No tab with id");
        }
        return { ...tab, status: "complete", incognito: false };
      },
      create: async ({ url, active }: { url: string; active: boolean }) => {
        created.push({ url, active });
        const id = nextTab++;
        acts.push(`open:${id}`);
        tabs.set(id, { id, url, windowId: WINDOW, active });
        return { id };
      },
      update: async (id: number, { url }: { url: string }) => {
        const tab = tabs.get(id);
        if (!tab) {
          throw new Error("No tab with id");
        }
        updated.push({ id, url });
        acts.push(`move:${id}`);
        tab.url = url;
        return { ...tab };
      },
      remove: async (id: number) => {
        tabs.delete(id);
      },
    },
  });
  // The login and the logout are both requests from the worker: the login
  // mints a session, the logout drops the slot unless told to ignore it.
  const logouts: { url: string; credentials: unknown }[] = [];
  const logins: { url: string; credentials: unknown; redirect: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    async (
      url: string,
      init?: { credentials?: unknown; redirect?: unknown },
    ) => {
      if (String(url) === LOGIN) {
        logins.push({
          url: String(url),
          credentials: init?.credentials,
          redirect: init?.redirect,
        });
        acts.push("login");
        const differentiator = `222222222222-new0000${++minted}`;
        aws.set(differentiator, admin);
        return new Response(null, { status: 200 });
      }
      const logout = LOGOUT.exec(String(url));
      if (!logout) throw new Error(`unexpected fetch ${url}`);
      logouts.push({ url: String(url), credentials: init?.credentials });
      acts.push(`logout:${logout[1]}`);
      if (!options.logoutIgnored) aws.delete(logout[1]);
      return new Response(null, { status: 200 });
    },
  );
  // AWS's own list, asked through the real cache — the one whose remembered
  // answer a capacity check must not be handed after a logout.
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const fetched = vi.fn(async (url: string) => {
    if (url !== SESSIONS_LIST_URL) {
      throw new Error(`unexpected fetch ${url}`);
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({
        sessions: [...aws].map(([differentiator, principal]) => ({
          differentiator,
          principal_arn: principal,
          expiry,
          session_id: `s-${differentiator}`,
        })),
      }),
    };
  });
  const listing = new ConsoleSessionListingSource(
    fetched as unknown as typeof fetch,
  );

  const { ChromeElevationBrowser, observeSessionListing } = await import(
    "../src/background/message-router"
  );
  const diagnostics = new MemoryDiagnostics();
  const configuration = new ConfigurationService({
    read: async () => active(),
    write: async () => undefined,
  });
  const sessions = new SessionService();
  const browser = new ChromeElevationBrowser(
    diagnostics,
    Date.now,
    () => [],
    listing,
  );
  const issued = vi.fn(
    async (requested: unknown): Promise<SessionIssueResult> => {
      await requested;
      return (
        options.issued ?? {
          ok: true,
          loginUrl: LOGIN,
          expiresAt: Date.now() + 3_600_000,
        }
      );
    },
  );
  browser.enableSessionIssuing({
    issuer: async () => ({
      kind: "issuer",
      providerId: "p1",
      issuer: { issue: issued },
    }),
    base: {
      read: async () => ({
        accountId: "111111111111",
        roleName: "AdministratorAccess",
        sessionName: "reader",
      }),
      write: async () => undefined,
    },
  });
  // As the worker wires it.
  browser.observeSessionsWith(() => {
    listing.forget();
    return observeSessionListing(sessions, configuration, listing);
  });
  const coordinator = new ElevationCoordinator(
    configuration,
    sessions,
    new MemoryTransitions(),
    browser,
    Date.now,
    () => crypto.randomUUID(),
    undefined,
    diagnostics,
  );
  // The session the reader is in, as the popup last saw it.
  await observeSessionListing(sessions, configuration, listing);
  listing.forget();
  const slot = extractIdentitySlotKey(pageOf(OLD))!;
  const press = () =>
    coordinator.startDirect(
      "org-alpha-admin",
      slot,
      verifiedRegularWindow({
        verified: true,
        realm: "regular",
        windowId: WINDOW,
      }),
    );
  return {
    aws,
    tabs,
    acts,
    created,
    logouts,
    logins,
    updated,
    diagnostics,
    issued,
    press,
    record: (key = slot) =>
      sessions.records().find((record) => record.identitySlotKey === key),
  };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a move while AWS has room for one more session", () => {
  it("signs in from the worker, lands the reader's page in the new session, carries the rest, and signs out after", async () => {
    const w = await world({});

    expect(await w.press()).toMatchObject({ ok: true });

    // The new session first; the old one only once AWS lists the new one.
    expect(w.acts).toEqual(["login", "move:7", "move:8", `logout:${OLD}`]);
    // The page they pressed on, once, and never as a carried page as well.
    expect(w.updated.filter((move) => move.id === 7)).toEqual([
      { id: 7, url: pageOf("222222222222-new00001") },
    ]);
    expect(w.tabs.get(7)?.url).toBe(pageOf("222222222222-new00001"));
    expect(w.tabs.get(8)?.url).toBe(
      pageOf("222222222222-new00001", "/s3/home"),
    );
    expect([...w.aws.keys()]).toEqual(["222222222222-new00001"]);
    expect(w.record()).toMatchObject({ status: "inactive" });
    expect(
      w.record(extractIdentitySlotKey(pageOf("222222222222-new00001"))!),
    ).toMatchObject({
      status: "active",
      matchedProfileName: "org-alpha-admin",
      credentialOrigin: "issue",
    });
  });

  // NO TAB ANYWHERE: the login and the sign-out are requests from the worker,
  // and the arrival lands in the reader's page.
  it("opens no tab at all; the login and the sign-out are requests from the worker", async () => {
    const w = await world({});

    await w.press();

    expect(w.created).toEqual([]);
    expect(w.logins).toEqual([
      { url: LOGIN, credentials: "include", redirect: "follow" },
    ]);
    expect(w.updated.some((move) => move.url === LOGIN)).toBe(false);
    expect(w.logouts).toEqual([
      {
        url: `https://signin.aws.amazon.com/sessions/${OLD}/v1/logout`,
        credentials: "include",
      },
    ]);
    expect(w.acts.some((act) => act.startsWith("open:"))).toBe(false);
  });

  it("says which order it took and how many pages followed", async () => {
    const w = await world({});

    await w.press();

    expect(w.diagnostics.detail("SWITCH_ROLE_REPLACING")).toBe(
      "count=2 order=issue-first profile=org-alpha-admin",
    );
    expect(w.diagnostics.detail("CONSOLE_SESSION_LANDED")).toMatch(
      /^count=1 .*order=issue-first .*slot=222222222222-new00001$/,
    );
    expect(w.diagnostics.codes()).toContain("SWITCH_ROLE_REPLACE_SIGNED_OUT");
  });

  // NOTHING WAS SIGNED OUT, so a refused issue costs the reader nothing.
  it("leaves the old session and every page where they were when the issue is refused", async () => {
    const w = await world({
      issued: { ok: false, code: "SESSION_ISSUE_ROLE_REFUSED" },
    });

    expect(await w.press()).toMatchObject({
      ok: false,
      code: "TARGET_IDENTITY_MISMATCH",
    });

    expect(w.acts).toEqual([]);
    expect([...w.aws.keys()]).toEqual([OLD]);
    expect(w.tabs.get(7)?.url).toBe(pageOf(OLD));
    expect(w.tabs.get(8)?.url).toBe(pageOf(OLD, "/s3/home"));
    expect(w.record()).toMatchObject({ status: "active" });
  });

  it("leaves the old session when the reader closed their page before the login", async () => {
    const w = await world({});
    const original = (
      globalThis as unknown as {
        chrome: { tabs: { get: (id: number) => Promise<unknown> } };
      }
    ).chrome.tabs;
    const get = original.get;
    // Gone between the press and the login.
    original.get = async (id: number) => {
      if (id === 7 && w.issued.mock.calls.length > 0) {
        w.tabs.delete(7);
      }
      return get(id);
    };

    expect(await w.press()).toMatchObject({
      ok: false,
      code: "CONSOLE_TAB_UNAVAILABLE",
    });

    expect(w.acts).toEqual([]);
    expect(w.logins).toEqual([]);
    expect([...w.aws.keys()]).toEqual([OLD]);
    expect(w.record()).toMatchObject({ status: "active" });
  });
});

// ENTERING A SESSION THAT ALREADY EXISTS is the same move: the reader's page
// goes there itself, and it is not opened beside them as an ordinary arrival
// would be.
describe("a move to a role the browser already holds", () => {
  it("re-addresses the reader's page, carries the rest, and signs out after", async () => {
    const held = "222222222222-adm00001";
    const w = await world({ targetHeldIn: held });

    expect(await w.press()).toMatchObject({ ok: true });

    expect(w.acts).toEqual(["move:7", "move:8", `logout:${OLD}`]);
    expect(w.tabs.get(7)?.url).toBe(pageOf(held));
    expect(w.tabs.get(8)?.url).toBe(pageOf(held, "/s3/home"));
    expect(w.issued).not.toHaveBeenCalled();
    expect(w.record()).toMatchObject({ status: "inactive" });
  });
});

describe("a move while AWS lists the browser as full", () => {
  it("signs the old session out first, then signs in and lands the reader's page in the new session", async () => {
    const w = await world({ besides: 4 });

    expect(await w.press()).toMatchObject({ ok: true });

    expect(w.acts).toEqual([`logout:${OLD}`, "login", "move:7", "move:8"]);
    expect(w.updated.filter((move) => move.id === 7)).toEqual([
      { id: 7, url: pageOf("222222222222-new00001") },
    ]);
    expect(w.aws.has(OLD)).toBe(false);
    expect(w.aws.size).toBe(5);
    expect(w.record()).toMatchObject({ status: "inactive" });
    expect(w.diagnostics.detail("SWITCH_ROLE_REPLACING")).toBe(
      "count=2 order=sign-out-first profile=org-alpha-admin",
    );
  });

  // The capacity check after the logout reads the list the logout changed,
  // not the one remembered from the press a moment earlier.
  it("is let through by a list read after the logout", async () => {
    const w = await world({ besides: 4 });

    await w.press();

    expect(w.issued).toHaveBeenCalledTimes(1);
    expect(w.diagnostics.codes()).not.toContain(
      "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    );
  });

  // AWS STILL HOLDS IT, so the browser is as full as it was: issuing would
  // only put AWS's session-limit page in the reader's tab.
  it("stops before the login when AWS still lists the session after the logout", async () => {
    const w = await world({ besides: 4, logoutIgnored: true });

    expect(await w.press()).toMatchObject({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });

    expect(w.acts).toEqual([`logout:${OLD}`]);
    expect(w.tabs.get(7)?.url).toBe(pageOf(OLD));
    expect(w.record()).toMatchObject({ status: "active" });
    expect(
      w.diagnostics.detail("SWITCH_ROLE_REPLACE_SIGN_OUT_UNCONFIRMED"),
    ).toBe(`code=AWS_STATE_UNCONFIRMED slot=${OLD}`);
  });
});
