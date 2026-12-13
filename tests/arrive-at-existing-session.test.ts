import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import {
  ChromeElevationBrowser,
  coordinateSessionWorkspace,
  registerMessageRouter,
} from "../src/background/message-router";
import { resolveConfiguration } from "../src/domain/configuration";
import { withSessionDifferentiator } from "../src/domain/console-switch";
import { parseIni } from "../src/domain/ini";
import { listedSessionForTarget } from "../src/domain/session-list-snapshot";
import { extractIdentitySlotKey } from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";
import { ELEVATION_PROTOCOL_VERSION } from "../src/shared/messages";

// A switch has two branches, and the extension only ever took the second.
//
//   existing = sessions().find(matches target)
//   existing ? arrive at it : grant it
//
// Arriving cannot be refused for permissions and spends no session slot, so
// every re-switch back to somewhere already held was paying for a grant it did
// not need — and, on a multi-session Console, risking the 401 that a grant from
// the wrong slot answers with.

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return { schemaVersion: 1, rawIni, revision: 4, graph, diagnostics: [] };
};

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

afterEach(() => vi.unstubAllGlobals());

describe("Re-addressing a page to a session this browser already holds", () => {
  // Measured: the path and the fragment survive. That is what makes arrival
  // usable for in-place elevation — the reader keeps the page they were on.
  it("swaps the slot label and keeps everything else", () => {
    expect(
      withSessionDifferentiator(
        "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:",
        "bbbbbbbb",
      ),
    ).toBe(
      "https://bbbbbbbb.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:",
    );
  });

  // An unprefixed Console host holds no slot, and the session chooser is not a
  // session. Neither is a page that can be re-addressed to somewhere else.
  it.each([
    [
      "no slot label to replace",
      "https://ap-northeast-1.console.aws.amazon.com/ec2",
    ],
    ["not a Console at all", "https://signin.aws.amazon.com/sessions/selector"],
    ["not https", "http://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/"],
  ])("declines when there is %s", (_name, url) => {
    expect(withSessionDifferentiator(url, "bbbbbbbb")).toBeNull();
  });

  it("refuses a differentiator that is not one", () => {
    expect(
      withSessionDifferentiator(
        "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/",
        "not a label",
      ),
    ).toBeNull();
  });
});

describe("Finding the session that already IS the target", () => {
  const session = (differentiator: string, arn: string) => ({
    differentiator,
    principalArn: arn,
    accountAlias: null,
    expiresAt: 0,
    sessionId: null,
    authenticatedAt: null,
  });

  // The role is the SECOND segment of an assumed-role ARN. The last one is the
  // session name, and taking it compares a role against a person's name.
  it("reads the role out of an assumed-role principal", () => {
    const held = session(
      "bbbbbbbb",
      "arn:aws:sts::222222222222:assumed-role/WorkingRole/someone@example.com",
    );
    expect(listedSessionForTarget([held], "222222222222", "WorkingRole")).toBe(
      held,
    );
  });

  it("does not match another account's session of the same role", () => {
    const held = session(
      "bbbbbbbb",
      "arn:aws:sts::999999999999:assumed-role/WorkingRole/someone",
    );
    expect(
      listedSessionForTarget([held], "222222222222", "WorkingRole"),
    ).toBeNull();
  });

  // Arriving at the wrong one is not undoable, and asking AWS always remains
  // allowed. So an ambiguous list is declined rather than guessed at.
  it("declines to choose between two sessions of the same identity", () => {
    const arn = "arn:aws:sts::222222222222:assumed-role/WorkingRole/someone";
    expect(
      listedSessionForTarget(
        [session("bbbbbbbb", arn), session("cccccccc", arn)],
        "222222222222",
        "WorkingRole",
      ),
    ).toBeNull();
  });
});

describe("A switch that finds the session already held", () => {
  const arrivedTab = 31;

  const run = async (
    arrival: Awaited<
      ReturnType<NonNullable<ElevationBrowser["arriveAtConsoleSession"]>>
    >,
  ) => {
    const asked: string[] = [];
    const transitions = new MemoryTransitions();
    const now = 1_000;
    const result = await new ElevationCoordinator(
      new ConfigurationService({
        read: async () => active(),
        write: async () => undefined,
      }),
      new SessionService(),
      transitions,
      {
        resolveConsoleTab: async () => {
          asked.push("resolveConsoleTab");
          return { tabId: 7, opened: false };
        },
        submitConsoleSwitch: async () => {
          asked.push("submitConsoleSwitch");
          return { ok: true as const, submittedAt: 1_100 };
        },
        arriveAtConsoleSession: async () => {
          asked.push("arriveAtConsoleSession");
          return arrival;
        },
      } satisfies ElevationBrowser,
      () => now,
      () => "arrive-1",
    ).startDirect("working");
    return { result, asked };
  };

  it("enters it without asking AWS for anything", async () => {
    const { result, asked } = await run({
      ok: true,
      tabId: arrivedTab,
      arrivedAt: 1_050,
      openedTab: false,
    });

    // Nothing was granted: no tab resolved to post from, no switch posted.
    expect(asked).toEqual(["arriveAtConsoleSession"]);
    expect(result).toMatchObject({
      ok: true,
      openedConsoleTab: false,
      transition: {
        state: "switch_submitted",
        // The tab that was re-addressed is the one the confirmation will come
        // from, exactly as a granted session's landing tab is.
        consoleTabId: arrivedTab,
        submitVerifiedAt: 1_050,
        targetProfileName: "working",
      },
    });
  });

  // Declining is not failing. AWS may hold no such session, or may not have
  // answered at all, and the switch has to go on to ask for one.
  it("falls through to granting when there is nothing to arrive at", async () => {
    const { result, asked } = await run(null);

    expect(asked).toEqual([
      "arriveAtConsoleSession",
      "resolveConsoleTab",
      "submitConsoleSwitch",
    ]);
    expect(result).toMatchObject({ ok: true });
  });
});

// AWS wants the redirect on a PLAIN Console host and puts the new session's own
// prefix back itself. Sending a prefixed one is refused — measured: the same
// request with a plain host is answered 200 with a destination.
//
// The strip used to be keyed on the slot being ASKED. That is the same label the
// page carries in every ordinary switch, so it worked; it stops being the same
// the moment a switch is addressed to a session no tab is showing, and then the
// borrowed page's own prefix survives into the request.
// The transition is written when the switch RETURNS, and the tab it names
// started loading before that. Everything else here is driven by tab events, so
// a tab that finishes inside that window fires all of them against a transition
// that does not exist yet — and then there is nothing left to fire.
describe("Telling the switch to go and get its own confirmation", () => {
  const started = async (
    result: Awaited<ReturnType<ElevationCoordinator["startDirect"]>>,
  ) => {
    const listeners: Array<
      (
        message: unknown,
        sender: chrome.runtime.MessageSender,
        respond: (response: unknown) => void,
      ) => boolean
    > = [];
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (l: (typeof listeners)[number]) => listeners.push(l),
        },
      },
      tabs: { query: async () => [], get: async () => ({ id: 1, url: "" }) },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    });
    const watched: number[] = [];
    registerMessageRouter(
      { getActive: async () => active() } as unknown as ConfigurationService,
      {},
      {
        sessions: new SessionService(),
        elevation: {
          startDirect: async () => result,
        } as unknown as ElevationCoordinator,
        lifecycle: {} as never,
        onSwitchAwaitingConfirmation: (tabId) => watched.push(tabId),
      },
    );
    let answered = false;
    listeners[0](
      {
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "await-probe",
        windowId: REGULAR_WINDOW_ID,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "working" },
      },
      {
        id: "test-extension",
        documentId: "popup-document",
        url: "chrome-extension://test-extension/popup.html",
      } as never,
      () => {
        answered = true;
      },
    );
    for (let attempt = 0; attempt < 50 && !answered; attempt += 1)
      await new Promise((done) => setTimeout(done, 10));
    return watched;
  };

  it("names the tab the confirmation has to come from", async () => {
    expect(
      await started({
        ok: true,
        openedConsoleTab: false,
        transition: { consoleTabId: 21 } as never,
      }),
    ).toEqual([21]);
  });

  // A refusal has nothing to confirm, and a transition bound to no tab has
  // nowhere to look. Neither is worth waking anything up for.
  it("says nothing when the switch did not happen", async () => {
    expect(
      await started({ ok: false, code: "CONSOLE_TAB_UNAVAILABLE" }),
    ).toEqual([]);
  });
});

describe("The redirect a switch asks AWS for", () => {
  const sent = async (tabUrl: string, postToSlotKey: string | null) => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body);
      return {
        status: 200,
        json: async () => ({
          destination: "https://console.aws.amazon.com/console/home",
        }),
      };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: { get: async () => ({ id: 3, url: tabUrl }) },
    });
    await new ChromeElevationBrowser({
      append: async () => undefined,
    } as never).submitConsoleSwitch(
      3,
      {
        transitionId: "t",
        targetProfileName: "working",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        region: null,
      },
      postToSlotKey as never,
    );
    return String(body.redirectUri);
  };

  it("is plain when the page lent to it belongs to another session", async () => {
    expect(
      await sent(
        "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/ec2",
        "console.aws.amazon.com|bbbbbbbb",
      ),
    ).toBe("https://ap-northeast-1.console.aws.amazon.com/ec2");
  });

  it("is plain in the ordinary case too", async () => {
    expect(
      await sent(
        "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/ec2",
        null,
      ),
    ).toBe("https://ap-northeast-1.console.aws.amazon.com/ec2");
  });
});

describe("A multi-session switch whose source session is open in no tab", () => {
  const otherSlot =
    "https://bbbbbbbb.ap-northeast-1.console.aws.amazon.com/ec2";
  const wanted = extractIdentitySlotKey(
    "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/",
  )!;

  const resolve = async (holds: boolean) => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        sessions: holds
          ? [
              {
                differentiator: "aaaaaaaa",
                principal_arn: "arn:aws:iam::111111111111:user/someone",
                account_alias: null,
                expiry: 0,
              },
            ]
          : [],
      }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async (query: { active?: boolean }) =>
          query.active ? [] : [{ id: 5, url: otherSlot, incognito: false }],
        create: async () => ({ id: 1000 }),
      },
    });
    return new ChromeElevationBrowser({
      append: async () => undefined,
    } as never).resolveConsoleTab(wanted);
  };

  // The premise the refusal rested on — that a switch has to be asked from a
  // PAGE — is gone. The request names its asking session in its own path, so
  // what matters is whether AWS still holds that session.
  it("proceeds, addressed to the session AWS still holds", async () => {
    expect(await resolve(true)).toEqual({
      tabId: 5,
      opened: false,
      postToSlotKey: wanted,
    });
  });

  // AWS does not hold it either, so no request would be answered. That is a
  // refusal worth making, and it names something the user can act on.
  it("still refuses when AWS does not hold it", async () => {
    expect(await resolve(false)).toEqual({
      refusedBecause: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
  });

  // Any Console page serves as the anchor, but "any" was spelled `tabs[0]` —
  // whatever Chrome listed first. The page in front is the one whose window the
  // result appears beside.
  it("anchors on the page in front rather than whichever sorts first", async () => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        sessions: [
          {
            differentiator: "aaaaaaaa",
            principal_arn: "arn:aws:iam::111111111111:user/someone",
            account_alias: null,
            expiry: 0,
          },
        ],
      }),
    }));
    const front = "https://cccccccc.ap-northeast-1.console.aws.amazon.com/s3";
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async (query: { active?: boolean }) =>
          query.active
            ? [{ id: 9, url: front, incognito: false }]
            : [
                { id: 5, url: otherSlot, incognito: false },
                { id: 9, url: front, incognito: false },
              ],
        create: async () => ({ id: 1000 }),
      },
    });

    expect(
      await new ChromeElevationBrowser({
        append: async () => undefined,
      } as never).resolveConsoleTab(wanted),
    ).toEqual({ tabId: 9, opened: false, postToSlotKey: wanted });
  });

  // The re-switch that kept failing.
  //
  // A direct switch names no source, so the tab list is put in preference ORDER
  // rather than filtered — and an order always has a first element. With the
  // preferred session on no screen, the post went out as whatever sorted first,
  // which after one switch is the destination's own role slot. Measured, AWS
  // answers that with `401 UNAUTHORIZED, user not authorized to switch to that
  // role`: a multi-session switch resolves against the identity in the path.
  it("posts as the preferred session rather than whatever tab sorts first", async () => {
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        sessions: [
          {
            differentiator: "aaaaaaaa",
            principal_arn: "arn:aws:iam::111111111111:user/someone",
            account_alias: null,
            expiry: 0,
          },
        ],
      }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async (query: { active?: boolean }) =>
          query.active ? [] : [{ id: 5, url: otherSlot, incognito: false }],
        create: async () => ({ id: 1000 }),
      },
    });

    expect(
      await new ChromeElevationBrowser({
        append: async () => undefined,
      } as never).resolveConsoleTab(null, wanted),
    ).toEqual({ tabId: 5, opened: false, postToSlotKey: wanted });
  });
});

// All single-session Console tabs share ONE session, and a page rendered before
// a switch goes on showing the identity it had. Whichever tab the extension
// asked therefore decided the answer — measured: three tabs saying the old
// identity and a fourth saying the truth.
//
// Nothing on the page says when it was drawn. The background knows, because it
// watches these tabs load.
describe("Which page is asked which session the browser holds", () => {
  const stale = "https://ap-northeast-1.console.aws.amazon.com/ec2";
  const fresh = "https://ap-northeast-1.console.aws.amazon.com/s3";

  const asked = async (
    loadedAt: Map<number, number>,
    preferredTabId?: number,
  ) => {
    const seen: number[] = [];
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async (query: { active?: boolean }) =>
          query.active
            ? [{ id: 1, url: stale, incognito: false }]
            : [
                { id: 1, url: stale, incognito: false },
                { id: 2, url: fresh, incognito: false },
              ],
        sendMessage: async (tabId: number, message: { requestId: string }) => {
          seen.push(tabId);
          return {
            protocolVersion: 1,
            requestId: message.requestId,
            ok: true,
            result: { kind: "unsupported", code: "INCOMPATIBLE_STRUCTURE" },
          };
        },
      },
    });
    await coordinateSessionWorkspace(
      new SessionService(),
      { getActive: async () => active() } as unknown as ConfigurationService,
      true,
      preferredTabId,
      undefined,
      { read: async () => ({ kind: "absent" as const }) },
      loadedAt,
    );
    // Labels are distributed to every tab afterwards; only the FIRST message is
    // the one that decides which page is believed.
    return seen[0];
  };

  it("asks the tab that loaded most recently, not the one in front", async () => {
    expect(
      await asked(
        new Map([
          [1, 1_000],
          [2, 2_000],
        ]),
      ),
    ).toBe(2);
  });

  // The tab a reconcile is ABOUT outranks freshness: it is the one whose event
  // started this, and it is a fact rather than an inference.
  it("asks the tab it was told about, whatever loaded last", async () => {
    expect(
      await asked(
        new Map([
          [1, 1_000],
          [2, 9_000],
        ]),
        1,
      ),
    ).toBe(1);
  });

  // Nothing known: the worker was torn down, or these tabs predate it. Back to
  // the page in front, which is where this was before load times were kept.
  it("falls back to the page in front when nothing is known", async () => {
    expect(await asked(new Map())).toBe(1);
  });
});

// WHICH PROTOCOL a switch uses is a property of the browser, not of the tab
// that happened to be picked.
//
// It used to be decided by whether that tab's host carried a slot prefix.
// Observed after opting back into multi-session: a leftover unprefixed tab was
// chosen as the source, so the switch went out as a legacy form POST on a
// browser AWS was serving multi-session — the protocol had become a side effect
// of tab selection.
describe("Which protocol a switch is made with", () => {
  const unprefixed = "https://ap-northeast-1.console.aws.amazon.com/ec2";
  const payload = {
    transitionId: "t",
    targetProfileName: "working",
    accountRef: "222222222222",
    roleName: "WorkingRole",
    displayName: null,
    color: null,
    region: null,
  };

  const submitFrom = async (listing: {
    kind: string;
    sessions?: unknown[];
  }) => {
    let posted: string | null = null;
    let messaged = false;
    vi.stubGlobal("fetch", async (url: string) => {
      posted = String(url);
      return {
        status: 200,
        json: async () => ({
          destination: "https://console.aws.amazon.com/console/home",
        }),
      };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({ id: 3, url: unprefixed }),
        sendMessage: async (_tabId: number, message: { requestId: string }) => {
          messaged = true;
          return {
            protocolVersion: 1,
            requestId: message.requestId,
            ok: true,
            submittedAt: 1_700_000_000_000,
            tokenSource: "prism",
          };
        },
        reload: async () => undefined,
      },
    });
    await new ChromeElevationBrowser(
      { append: async () => undefined } as never,
      undefined,
      undefined,
      { read: async () => listing as never },
    ).submitConsoleSwitch(
      3,
      payload,
      "console.aws.amazon.com|aaaaaaaa" as never,
    );
    return { posted, messaged };
  };

  // The tab has no slot in its host, so the old rule called this legacy.
  it("posts to the sign-in host when AWS is serving multi-session", async () => {
    const { posted, messaged } = await submitFrom({
      kind: "listed",
      sessions: [],
    });

    expect(posted).toContain("/sessions/aaaaaaaa/v1/switchrole");
    expect(messaged).toBe(false);
  });

  // AWS answered 404: there is no list because there is one session. That used
  // to select the page-side switch — the form, the token bridge, the post that
  // replaces the one session the reader is in. The extension requires
  // multi-session now, so the same answer is a refusal, and the page is not
  // asked for anything.
  it("refuses when AWS says there is one session", async () => {
    const { posted, messaged } = await submitFrom({ kind: "absent" });

    expect(posted).toBeNull();
    expect(messaged).toBe(false);
  });
});
