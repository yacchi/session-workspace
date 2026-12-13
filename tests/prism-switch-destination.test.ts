import { describe, expect, it, vi } from "vitest";

import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
  type ObservedIdentity,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

// A multi-session Console switches by FETCH, not by navigation.
//
// So the page that asks is not consumed by asking: it is still showing whatever
// the user was reading. Two things follow, and both are the difference between
// a switch that works and one that opens a tab, reloads it, and changes
// nothing.
//
// The request has to be made from a page of the identity the profile assumes
// FROM — a switch is made from a session — and the granted session has to be
// opened by the extension, because nothing else will.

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

const destination =
  "https://target-slot.us-east-1.console.aws.amazon.com/ec2/home";

// Two tabs, deliberately different: on a multi-session Console the session AWS
// grants never lands in the tab the switch was asked from.
const ASKING_TAB_ID = 7;
const LANDED_TAB_ID = 21;

// Which tab the result landed in is the protocol's answer, not something the
// coordinator works out: prism opens a tab because its post did not navigate,
// legacy names none because its post WAS the navigation.
const run = async (landedTabId: number | null) => {
  const postedInto: number[] = [];
  const browser: ElevationBrowser = {
    resolveConsoleTab: async () => ({ tabId: ASKING_TAB_ID, opened: false }),
    submitConsoleSwitch: async (tabId) => {
      postedInto.push(tabId);
      return {
        ok: true as const,
        submittedAt: 1_700_000_000_000,
        tokenSource: landedTabId ? ("prism" as const) : ("prism" as const),
        landedTabId,
      };
    },
  };
  const configuration = new ConfigurationService({
    read: async () => active(),
    write: async () => undefined,
  });
  const result = await new ElevationCoordinator(
    configuration,
    new SessionService(),
    new MemoryTransitions(),
    browser,
  ).startDirect("working");
  return { result, postedInto };
};

describe("A switch on a multi-session Console", () => {
  it("is asked for from the page that can ask, and watched in the tab it landed in", async () => {
    const { result, postedInto } = await run(LANDED_TAB_ID);

    // Asked for in the Console tab that already exists...
    expect(postedInto).toEqual([ASKING_TAB_ID]);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    // ...and what is watched for the result is the tab the granted session is
    // in, never the page that asked — which keeps the identity it had.
    expect(result.transition.consoleTabId).toBe(LANDED_TAB_ID);
    // The reader is told a tab appeared, rather than one appearing unexplained.
    expect(result.openedConsoleTab).toBe(true);
  });

  // A single-session Console has no destination to open: the post IS the
  // navigation, and the tab that made it has already gone.
  it("keeps watching the asking tab when the post was the navigation", async () => {
    const { result, postedInto } = await run(null);

    expect(postedInto).toEqual([ASKING_TAB_ID]);
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    // That tab IS the new session there, so it is also what confirms it.
    expect(result.transition.consoleTabId).toBe(ASKING_TAB_ID);
    expect(result.openedConsoleTab).toBe(false);
  });
});

// A switch nobody can confirm is a switch the extension did not make.
//
// The confirmation matches an observation to a transition BY TAB ID. On a
// multi-session Console the granted session lands in a tab of its own and the
// asking tab keeps the identity it had, so a transition still pointing at the
// asking tab can never be matched: the switch worked in the browser, the
// extension never learned it did, and the transition expired unconfirmed —
// taking with it the session's label, its confidence, and its standing as the
// source of the next switch.
describe("Confirming the session a multi-session switch granted", () => {
  const grantedKey = extractIdentitySlotKey(destination)!;
  const grantedIdentity: ObservedIdentity = {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:iam::222222222222:role/WorkingRole",
  };
  // AFTER the switch went out and before the tab reports it, because that is
  // the order the moments actually happen in — and a landing is checked
  // against it: a session that began before the instruction cannot be what the
  // instruction produced.
  const landed = (): AwsSessionSnapshot => ({
    adapterVersion: 1,
    observedAt: 1_400,
    current: {
      slotKey: grantedKey,
      identity: grantedIdentity,
      isCurrent: true,
      expiresAt: null,
    },
    otherSessions: [],
    awsReportedSessionCount: 2,
    canAddIdentity: true,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  });

  const switched = async () => {
    let now = 1_000;
    const sessions = new SessionService();
    const configuration = new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    });
    const coordinator = new ElevationCoordinator(
      configuration,
      sessions,
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({
          tabId: ASKING_TAB_ID,
          opened: false,
        }),
        submitConsoleSwitch: async () => ({
          ok: true as const,
          submittedAt: 1_100,
          tokenSource: "prism" as const,
          landedTabId: LANDED_TAB_ID,
        }),
      } satisfies ElevationBrowser,
      () => now,
      () => "prism-1",
    );
    // AWS's own answer before the instruction: the granted slot is not held
    // yet. Without a read taken beforehand there is nothing to say the slot
    // was empty, and the landing is refused rather than assumed.
    sessions.observe(
      { ...landed(), observedAt: 900, current: null },
      [],
      Object.values(active().graph.profilesByName),
      4,
    );
    const result = await coordinator.startDirect("working");
    // The granted session is what the new tab shows; the asking tab is
    // untouched, which is exactly why it cannot be the one that confirms.
    sessions.observe(
      landed(),
      [{ id: LANDED_TAB_ID, url: destination }],
      Object.values(active().graph.profilesByName),
      4,
    );
    now = 2_000;
    return { coordinator, result };
  };

  it("watches the tab the session landed in, not the one that asked", async () => {
    const { result } = await switched();

    expect(result).toMatchObject({
      ok: true,
      transition: { state: "switch_submitted", consoleTabId: LANDED_TAB_ID },
    });
  });

  it("reaches confirmed on the granted tab's own observation", async () => {
    const { coordinator } = await switched();

    expect(
      await coordinator.confirmConsoleObservation({
        tabId: LANDED_TAB_ID,
        identitySlotKey: grantedKey,
        identity: grantedIdentity,
        observedAt: 1_500,
      }),
    ).toMatchObject({
      state: "confirmed",
      resultingIdentitySlotKey: grantedKey,
    });
  });

  // The asking tab still shows the identity it always had. Confirming from it
  // would be confirming that nothing happened.
  it("is not confirmed by the tab that asked", async () => {
    const { coordinator } = await switched();

    expect(
      await coordinator.confirmConsoleObservation({
        tabId: ASKING_TAB_ID,
        identitySlotKey: grantedKey,
        identity: grantedIdentity,
        observedAt: 1_500,
      }),
    ).toBeNull();
  });
});

// The measurement this makes possible, recorded from a real Console instead of
// guessed at: whether AWS replaced the role IN the slot that asked, or granted
// a separate one. The first means a role can be swapped in place — which is
// what "another role of this account, in this tab" needs, with no exit step at
// all. The second means the role has to be left first.
describe("What AWS did with the session slot", () => {
  const askedFrom = "https://slot-a.us-east-1.console.aws.amazon.com/ec2";

  // A multi-session switch is made by the background itself — measured: the
  // sign-in host never answers a request carrying a Console page's Origin, and
  // answers this worker's in half a second — so what is stubbed here is the
  // fetch.
  //
  // There used to be a third case here, "does not use slots at all", reached by
  // giving the tab a host with no slot in it so the legacy protocol was chosen.
  // Legacy is gone, and with it the note it wrote: a switch that reaches AWS
  // now always has a slot to compare.
  const observe = async (grantedDestination: string | null) => {
    const events: Array<[string, string]> = [];
    const tabUrl = askedFrom;
    vi.stubGlobal("fetch", async () => ({
      status: 200,
      json: async () => ({ destination: grantedDestination }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({ id: 7, url: tabUrl }),
        create: async () => ({ id: LANDED_TAB_ID }),
        sendMessage: async (
          _tabId: number,
          message: { requestId: string },
        ) => ({
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          submittedAt: 1_700_000_000_000,
          tokenSource: "prism",
        }),
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    await new ChromeElevationBrowser({
      append: async (event: { code: string; level: string }) => {
        events.push([event.code, event.level]);
      },
    } as never).submitConsoleSwitch(7, {
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region: null,
    });
    vi.unstubAllGlobals();
    return events;
  };

  it.each([
    {
      name: "replaced the role in the slot that asked",
      destination: "https://slot-a.us-east-1.console.aws.amazon.com/home",
      code: "CONSOLE_SWITCH_SLOT_REPLACED_IN_PLACE",
    },
    {
      name: "granted a separate slot",
      destination: "https://slot-b.us-east-1.console.aws.amazon.com/home",
      code: "CONSOLE_SWITCH_SLOT_SEPARATE",
    },
  ])("records that it $name", async ({ destination: granted, code }) => {
    expect(await observe(granted)).toContainEqual([code, "info"]);
  });
});

// What AWS says when it will not grant the switch, and what the reader is told.
// Every status here was returned by the real endpoint.
describe("What the background does with a refusal", () => {
  const attempt = async (answer: {
    status?: number;
    body?: unknown;
    throws?: boolean;
  }) => {
    vi.stubGlobal("fetch", async () => {
      if (answer.throws) throw new TypeError("Failed to fetch");
      return {
        status: answer.status ?? 200,
        json: async () => answer.body ?? {},
      };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({
          id: 7,
          url: "https://slot-a.us-east-1.console.aws.amazon.com/ec2",
        }),
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const dispatch = await new ChromeElevationBrowser({
      append: async () => {},
    } as never).submitConsoleSwitch(7, {
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region: null,
    });
    vi.unstubAllGlobals();
    return dispatch;
  };

  // Measured: asking from a slot whose identity may not assume the target is a
  // prompt 401 with a sentence, not a silence. Which slot asks decides the
  // authorisation, because prism resolves the switch against THAT slot rather
  // than against the basis the way legacy's switchFromBasis does.
  // Its own answer, because its remedy is its own. Reported as "the
  // destination was refused", it sent the reader to look at the destination —
  // and the destination is fine. What is wrong is which identity asked: a
  // multi-session switch resolves against the slot in the request path, so from
  // a role there is no way to reach another role.
  it("reports a role the asking session may not assume as unauthorised", async () => {
    expect(
      await attempt({ status: 401, body: { errorCode: "UNAUTHORIZED" } }),
    ).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_UNAUTHORIZED",
    });
  });

  it("keeps the session ceiling its own answer, because its remedy is its own", async () => {
    expect(
      await attempt({
        status: 400,
        body: { errorCode: "SESSION_LIMIT_EXCEEDED" },
      }),
    ).toEqual({ ok: false, code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED" });
  });

  // "AWS said no" and "nothing came back" call for opposite next steps, and
  // arrived as one code for as long as the request was made from the page.
  it("tells a request that never completed apart from one that was refused", async () => {
    expect(await attempt({ throws: true })).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
  });

  it("refuses a 200 that names no destination", async () => {
    expect(await attempt({ body: { destination: null } })).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_DESTINATION_REFUSED",
    });
  });
});

// Who opens the tab the granted session lands in.
//
// The caller used to, by noticing that the dispatch carried a destination — so
// "which Console is this" was re-derived from a string's shape somewhere that
// has no business knowing it. It belongs to prism, because the REASON belongs
// to prism: the switch was a fetch, so the page that asked was not consumed by
// it and the granted session has nowhere else to be.
describe("The tab a multi-session switch lands in", () => {
  const postedFrom = "https://slot-a.us-east-1.console.aws.amazon.com/ec2";
  const askedFromSlot = postedFrom;
  const opened: string[] = [];
  const submit = async (createFails: boolean) => {
    opened.length = 0;
    vi.stubGlobal("fetch", async () => ({
      status: 200,
      json: async () => ({ destination }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({ id: 7, url: postedFrom }),
        create: async ({ url }: { url: string }) => {
          if (createFails) throw new Error("no window to open into");
          opened.push(url);
          return { id: LANDED_TAB_ID };
        },
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const dispatch = await new ChromeElevationBrowser().submitConsoleSwitch(7, {
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region: null,
    });
    vi.unstubAllGlobals();
    return dispatch;
  };

  it("is opened by the protocol that granted it, and named in the answer", async () => {
    const dispatch = await submit(false);

    expect(opened).toEqual([destination]);
    expect(dispatch).toEqual({
      ok: true,
      submittedAt: expect.any(Number),
      tokenSource: "prism",
      // The slot in the request path, reported back: it is what AWS resolved
      // the assume-role against, so it is this session's credential source.
      postedFromSlotKey: extractIdentitySlotKey(postedFrom),
      landedTabId: LANDED_TAB_ID,
    });
  });

  // The anchor case: the browser had no Console page to borrow, so an empty tab
  // was made to give the transition something to name. Creating a SECOND tab
  // for the granted session would leave that blank one sitting beside it.
  it("navigates the empty anchor instead of opening a tab beside it", async () => {
    const navigated: Array<[number, string]> = [];
    vi.stubGlobal("fetch", async () => ({
      status: 200,
      json: async () => ({ destination }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({ id: 41, url: "about:blank" }),
        update: async (tabId: number, { url }: { url: string }) => {
          navigated.push([tabId, url]);
        },
        create: async () => {
          throw new Error("nothing should be created");
        },
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const dispatch = await new ChromeElevationBrowser().submitConsoleSwitch(
      41,
      {
        transitionId: "t1",
        targetProfileName: "working",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        region: null,
      },
      extractIdentitySlotKey(askedFromSlot),
    );
    vi.unstubAllGlobals();

    expect(navigated).toEqual([[41, destination]]);
    expect(dispatch).toMatchObject({ ok: true, landedTabId: 41 });
  });

  // And when AWS refuses, the anchor is taken away again. Left open it is a
  // blank tab the user did not ask for and cannot explain.
  it("closes the empty anchor when the switch is refused", async () => {
    const removed: number[] = [];
    vi.stubGlobal("fetch", async () => ({
      status: 401,
      json: async () => ({ errorCode: "UNAUTHORIZED" }),
    }));
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        get: async () => ({ id: 41, url: "about:blank" }),
        remove: async (tabId: number) => {
          removed.push(tabId);
        },
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const dispatch = await new ChromeElevationBrowser().submitConsoleSwitch(
      41,
      {
        transitionId: "t1",
        targetProfileName: "working",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        region: null,
      },
      extractIdentitySlotKey(askedFromSlot),
    );
    vi.unstubAllGlobals();

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_UNAUTHORIZED",
    });
    expect(removed).toEqual([41]);
  });

  // The switch itself SUCCEEDED — AWS granted the session and it exists. Losing
  // the tab is a reason to have nothing to watch, not a reason to report a
  // switch that did not happen.
  it("still reports the switch as made when no tab could be opened", async () => {
    const dispatch = await submit(true);

    expect(dispatch).toMatchObject({ ok: true, landedTabId: null });
  });
});

describe("What may be opened", () => {
  // The destination is a string a PAGE handed over. It is validated where it
  // crosses back — the same rule the page world's answer was held to — so a
  // page that answered with somewhere else cannot send a browser there.
  it("is only ever an AWS host", async () => {
    vi.resetModules();
    const { resolvePrismDestination } = await import(
      "../src/domain/console-switch"
    );

    expect(resolvePrismDestination(destination)).toBe(destination);
    for (const hostile of [
      "https://evil.example.test/",
      "http://console.aws.amazon.com/",
      "javascript:alert(1)",
      "https://console.aws.amazon.com.evil.test/",
    ])
      expect(resolvePrismDestination(hostile)).toBeNull();
  });
});
