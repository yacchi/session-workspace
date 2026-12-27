import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import {
  createSessionAdvancedSection,
  type SessionAdvancedSectionDeps,
} from "../src/application/session-advanced-section";
import { lifecycleCopy } from "../src/application/lifecycle-view-controller";
import { popupCopy } from "../src/application/popup-localization";
import type { SessionResponse } from "../src/shared/messages";
import type {
  LifecycleActionViewRow,
  SessionViewPayload,
  SessionViewRow,
} from "../src/shared/session-view-messages";

// The session details window's two blocks, driven rather than read as text.
//
// The window is opened to look at sessions, so both blocks are always on
// screen and each says what state it is in — "nothing observed" and "could not
// observe" included, which in the popup's fold were left unsaid.

const copy = popupCopy("en");

const workspaceResponse = (
  sessions: Array<{
    profileName: string | null;
    matchKind: "exact" | "heuristic";
    presence?: "listed" | "unlisted" | "unknown";
    here?: boolean;
  }>,
  multiSessionState: "enabled" | "disabled" | "unknown" = "enabled",
  canReturnToBasis = false,
): SessionResponse =>
  ({
    protocolVersion: 1,
    requestId: "r1",
    ok: true,
    workspace: {
      canReturnToBasis,
      awsReportedSessionCount: sessions.length,
      observedTabCount: sessions.length,
      trackedSessionCount: sessions.length,
      multiSessionState,
      canAddIdentity: true,
      capacity: "available",
      sessions: sessions.map((session) => ({
        here: session.here ?? false,
        presence: session.presence ?? "listed",
        label:
          session.profileName === null
            ? null
            : {
                profileName: session.profileName,
                matchKind: session.matchKind,
              },
      })),
    },
  }) as unknown as SessionResponse;

const action = (profileName: string): SessionViewRow => ({
  rowId: "console.aws.amazon.com|222222222222-one",
  instance: {
    identitySlotKey: "console.aws.amazon.com|222222222222-one",
    activationEpoch: 1,
  },
  parent: null,
  depth: 0,
  route: "from-session",
  status: "inactive",
  attribution: "resolved",
  profileName,
  entryProfileName: profileName,
  resolution: "confirmed-current",
  accountId: "222222222222",
  principalLabel: "Role",
  expiresAt: null,
  commands: [{ kind: "START_HARD_REACTIVATION", actionId: "reactivate-1" }],
});

const lifecycleResponse = (
  rows: SessionViewRow[],
  locale: "en" | "ja" = "en",
): SessionViewPayload => ({
  requestId: "r1",
  locale,
  refusal: null,
  operation: null,
  rows,
  recoveries: [],
  actions: [],
});

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

const fake = (element: unknown): FakeElement => element as FakeElement;

const findByClass = (
  element: FakeElement,
  className: string,
): FakeElement | null => {
  if (element.className.split(" ").includes(className)) return element;
  for (const child of element.children) {
    const found = findByClass(child, className);
    if (found) return found;
  }
  return null;
};

// The control that enables multi-session, found by its label rather than by a
// class it does not have. `textOf` cannot stand in for this: the label is
// written on the button whether or not the button is on screen, so only its own
// `hidden` says whether the reader can reach it.
const remedyOf = (workspace: FakeElement | null): FakeElement | null =>
  workspace?.children.find(
    (child) => child.textContent === copy.turnOnMultiSession,
  ) ?? null;

const textOf = (element: FakeElement): string =>
  [element.textContent ?? "", ...element.children.map(textOf)].join(" ");

type SectionLocale = Parameters<SessionAdvancedSectionDeps["onLocale"]>[0];

const sectionWith = (
  options: {
    session?: (type: string) => Promise<SessionResponse>;
    lifecycle?: (type: string, payload: unknown) => Promise<SessionViewPayload>;
  } = {},
) => {
  const locales: SectionLocale[] = [];
  let locale: SectionLocale = "en";
  const sent: string[] = [];
  const runs: unknown[] = [];
  const section = createSessionAdvancedSection({
    document,
    locale: () => locale,
    sendSession: (type) => {
      sent.push(type);
      return (
        options.session?.(type) ??
        Promise.reject(new Error("no session observation"))
      );
    },
    sendSessionView: (type, payload) => {
      sent.push(type);
      if (type === "RUN_SESSION_VIEW_COMMAND") runs.push(payload);
      return (
        options.lifecycle?.(type, payload) ??
        Promise.reject(new Error("no lifecycle"))
      );
    },
    onLocale: (next) => {
      locale = next;
      locales.push(next);
      section.applyLocale();
    },
  });
  const element = fake(section.element);
  return {
    section,
    element,
    locales,
    sent,
    runs,
    workspace: () => findByClass(element, "session-workspace"),
    lifecycle: () => findByClass(element, "session-lifecycle"),
  };
};

describe("What the window says it observed", () => {
  // WHERE THE READER IS, in the list of what the browser holds. Without it the
  // reader had to work it out from the tab strip. 報告 2026-08-25.
  it("marks the session of the tab the reader was last on", async () => {
    const { section, element } = sectionWith({
      session: async () =>
        workspaceResponse([
          { profileName: "working", matchKind: "exact", here: true },
          { profileName: "other", matchKind: "exact" },
        ]),
    });

    await section.loadWorkspace();

    // One row carries it, and only one: the mark answers "which of these",
    // which it cannot do if every row has it.
    const marked = textOf(element).match(/The tab you are on/g) ?? [];
    expect(marked).toHaveLength(1);
  });

  // THE REGISTRY REMEMBERS; THE LIST DOES NOT HAVE TO.
  //
  // A record outlives its session on purpose — that retention is what lets an
  // expired session's provenance survive long enough to be renewed. Printing
  // all of it put twenty-four rows on screen, most of them dead and several of
  // them the same profile twice. 実測 2026-08-24.
  it("lists the sessions that exist, not every one ever held", async () => {
    const { section, element } = sectionWith({
      session: async () =>
        workspaceResponse([
          { profileName: "here", matchKind: "exact" },
          { profileName: "gone", matchKind: "exact", presence: "unlisted" },
        ]),
    });

    await section.loadWorkspace();

    expect(textOf(element)).toContain("here");
    expect(textOf(element)).not.toContain("gone");
  });

  // `unknown` is not `unlisted`. A Console with no session list to read says
  // nothing about any slot, and dropping those would empty the list on exactly
  // the browsers that have no other way to see what they hold.
  it("keeps a session the Console could not be asked about", async () => {
    const { section, element } = sectionWith({
      session: async () =>
        workspaceResponse([
          { profileName: "unasked", matchKind: "exact", presence: "unknown" },
        ]),
    });

    await section.loadWorkspace();

    expect(textOf(element)).toContain("unasked");
  });

  // A window opened to look at sessions answers the question it was opened
  // for, including when the answer is "none".
  it("says so when nothing was observed", async () => {
    const { section, workspace } = sectionWith({
      session: async () => workspaceResponse([]),
    });

    await section.loadWorkspace();

    expect(workspace()?.hidden).toBe(false);
    expect(workspace()?.dataset.sessionState).toBe("empty");
    expect(textOf(workspace()!)).toContain(copy.noObservedSessions);
  });

  it("says so when the workspace could not be observed", async () => {
    const { section, workspace } = sectionWith();

    await section.loadWorkspace();

    expect(workspace()?.dataset.sessionState).toBe("failure");
    expect(textOf(workspace()!)).toContain(copy.sessionFailure);
  });

  // NOT A WAY AROUND THE WINDOW. A worker that refuses the realm the request
  // came from is answered with nothing of the regular jar's: no row and no
  // remedy to press.
  it("draws no session when the worker refuses the window it came from", async () => {
    const { section, workspace } = sectionWith({
      session: async () =>
        ({
          protocolVersion: 2,
          requestId: "r1",
          ok: false,
          code: "UNSUPPORTED_SENDER",
          workspace: null,
        }) as SessionResponse,
    });

    await section.loadWorkspace();

    expect(workspace()?.dataset.sessionState).toBe("failure");
    expect(remedyOf(workspace())?.hidden).toBe(true);
    expect(workspace()?.querySelectorAll("li")).toHaveLength(0);
  });

  // A switch refused for `MULTI_SESSION_DISABLED` sends the reader here, and
  // on a Console nothing is matched to there is nothing to list — precisely
  // the moment the remedy is needed. So it is said first, with the control
  // directly beneath.
  it("names the precondition and offers the remedy when multi-session is off", async () => {
    const { section, workspace } = sectionWith({
      session: async () => workspaceResponse([], "disabled"),
    });

    await section.loadWorkspace();

    expect(remedyOf(workspace())?.hidden).toBe(false);
    expect(textOf(workspace()!)).toContain(copy.multiSessionRequiredNotice);
  });

  // The remedy is for a Console that HAS multi-session off. An unobserved one
  // has not said so.
  it("keeps the remedy away when AWS has not said multi-session is off", async () => {
    const { section, workspace } = sectionWith({
      session: async () => workspaceResponse([], "unknown"),
    });

    await section.loadWorkspace();

    expect(remedyOf(workspace())?.hidden).toBe(true);
  });
});

describe("A refresh the user pressed", () => {
  // Silence in response to a press reads as a broken button.
  it("gets an answer when it fails", async () => {
    const { section, element, workspace } = sectionWith();

    await section.loadWorkspace(true);

    expect(workspace()?.dataset.sessionState).toBe("failure");
    expect(textOf(element)).toContain(copy.sessionFailure);
  });

  it("leaves the button usable however it ended", async () => {
    const { section, element } = sectionWith();

    await section.loadWorkspace(true);

    const button = element
      .querySelectorAll("button")
      .find((candidate) => candidate.textContent === copy.refreshSessions);
    expect(button?.disabled).toBe(false);
  });

  it("is what the button actually does", async () => {
    const { section, element, sent } = sectionWith({
      session: async () => workspaceResponse([]),
    });
    await section.loadWorkspace();
    sent.length = 0;

    element
      .querySelectorAll("button")
      .find((candidate) => candidate.textContent === copy.refreshSessions)
      ?.dispatch("click");
    await Promise.resolve();

    expect(sent).toEqual(["REFRESH_SESSION_WORKSPACE"]);
  });
});

describe("Turning AWS's own multi-session on", () => {
  it("is offered only when AWS says it is off", async () => {
    const off = sectionWith({
      session: async () =>
        workspaceResponse(
          [{ profileName: "prod", matchKind: "exact" }],
          "disabled",
        ),
    });
    await off.section.loadWorkspace();
    const on = sectionWith({
      session: async () =>
        workspaceResponse(
          [{ profileName: "prod", matchKind: "exact" }],
          "enabled",
        ),
    });
    await on.section.loadWorkspace();

    const buttonOf = (element: FakeElement) =>
      element
        .querySelectorAll("button")
        .find((candidate) => candidate.textContent === copy.turnOnMultiSession);
    expect(buttonOf(off.element)?.hidden).toBe(false);
    expect(buttonOf(on.element)?.hidden).toBe(true);
  });

  const press = async (off: boolean) => {
    const { section, workspace } = sectionWith({
      session: async (type) =>
        type === "ENABLE_MULTI_SESSION"
          ? ({
              ...workspaceResponse([], off ? "disabled" : "enabled"),
              multiSessionOff: off,
            } as SessionResponse)
          : type === "REFRESH_SESSION_WORKSPACE"
            ? ({
                protocolVersion: 2,
                requestId: "r1",
                ok: false,
                code: "UNSUPPORTED_ADAPTER",
                workspace: null,
              } as SessionResponse)
            : workspaceResponse([], "disabled"),
    });
    await section.loadWorkspace();
    remedyOf(workspace())?.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));
    return workspace();
  };

  it("shows the result even when no Console tab can be read", async () => {
    const workspace = await press(false);
    expect(remedyOf(workspace)?.hidden).toBe(true);
    expect(workspace?.dataset.sessionState).toBe("empty");
  });

  it("keeps the button when it could not be turned on", async () => {
    const workspace = await press(true);
    expect(remedyOf(workspace)?.hidden).toBe(false);
    expect(textOf(workspace!)).toContain(copy.nativeEnableFallback);
  });
});

describe("The lifecycle state of each session", () => {
  it("says there is nothing to act on", async () => {
    const { section, lifecycle } = sectionWith({
      lifecycle: async () => lifecycleResponse([]),
    });

    await section.loadLifecycle();

    expect(lifecycle()?.hidden).toBe(false);
    expect(lifecycle()?.dataset.lifecycleState).toBe("empty");
  });

  it("says so when it could not be read", async () => {
    const { section, lifecycle } = sectionWith();

    await section.loadLifecycle();

    expect(lifecycle()?.dataset.lifecycleState).toBe("failure");
  });

  it("draws each session with its state and its acts", async () => {
    const { section, element, lifecycle } = sectionWith({
      lifecycle: async () => lifecycleResponse([action("prod")]),
    });

    await section.loadLifecycle();

    expect(lifecycle()?.dataset.lifecycleState).toBe("success");
    expect(textOf(element)).toContain("prod");
    expect(textOf(element)).toContain("State: Inactive");
  });

  // The lifecycle answer is where the whole page learns which language to
  // speak, so the locale it carries has to leave this block.
  it("hands the locale it was answered in back to the page", async () => {
    const { section, locales, element } = sectionWith({
      lifecycle: async () => lifecycleResponse([action("prod")], "ja"),
    });

    await section.loadLifecycle();

    expect(locales).toEqual(["ja"]);
    // And this block is speaking it too, rather than staying in the language
    // it was built in.
    expect(textOf(element)).toContain(popupCopy("ja").sessionWorkspace);
  });
});

// PRESSED, AND SAYING SO BEFORE THE ANSWER ARRIVES.
//
// The act writes down that it was accepted before it asks AWS anything, so the
// list can be asked for again straight away and will already carry it. The
// window did not do that: it sent the command, waited for the round trip, and
// in between drew exactly the card it had drawn before — 実測 2026-08-26, a
// recovery that worked and looked like a button that did nothing.
describe("what the window shows between the press and the answer", () => {
  it("asks for the list again without waiting for the act, and draws the accepted act", async () => {
    const accepted: LifecycleActionViewRow = {
      targetRowId: "console.aws.amazon.com|222222222222-one",
      target: {
        identitySlotKey: "console.aws.amazon.com|222222222222-one",
        activationEpoch: 1,
      },
      kind: "START_HARD_REACTIVATION",
      state: "pending",
      failureCode: null,
      retry: true,
    };
    let answered = 0;
    const s = sectionWith({
      lifecycle: () => {
        answered += 1;
        // The act itself never answers: the assertion is about what is on
        // screen while it has not.
        if (answered === 2) return new Promise<SessionViewPayload>(() => {});
        return Promise.resolve({
          ...lifecycleResponse([action("working")]),
          actions: answered === 1 ? [] : [accepted],
        });
      },
    });
    await s.section.loadLifecycle();

    const button = fake(s.lifecycle()!)
      .querySelectorAll("button")
      .find((candidate) => candidate.dataset.lifecycleCommand !== undefined)!;
    button.dispatch("click");
    for (let index = 0; index < 20; index++) await Promise.resolve();

    expect(s.sent).toEqual([
      "GET_SESSION_VIEW",
      "RUN_SESSION_VIEW_COMMAND",
      "GET_SESSION_VIEW",
    ]);
    expect(textOf(fake(s.lifecycle()!))).toContain("Resuming…");
    // Still not pressable: the act it belongs to is still running, and a
    // redrawn list that handed the button back would offer a second press of
    // something already in flight.
    expect(
      fake(s.lifecycle()!)
        .querySelectorAll("button")
        .every((candidate) => candidate.disabled),
    ).toBe(true);
  });
});

describe("a refused press", () => {
  const failure = lifecycleCopy("en").failure;
  const row: SessionViewRow = {
    ...action("prod"),
    commands: [{ kind: "START_HARD_REACTIVATION", actionId: "reactivate-1" }],
  };
  const statusOf = (section: FakeElement): FakeElement =>
    section.children.find(
      (child) => child.getAttribute("aria-live") === "polite",
    )!;

  const pressReactivate = async (run: () => Promise<SessionViewPayload>) => {
    const s = sectionWith({
      lifecycle: async (type) =>
        type === "GET_SESSION_VIEW" ? lifecycleResponse([row]) : run(),
    });
    await s.section.loadLifecycle();
    fake(s.lifecycle()!)
      .querySelectorAll("button")
      .find((candidate) => candidate.dataset.lifecycleCommand !== undefined)!
      .dispatch("click");
    for (let index = 0; index < 50; index++) await Promise.resolve();
    return s;
  };

  it("says the failure line as an alert after the list is reloaded", async () => {
    const s = await pressReactivate(async () => ({
      ...lifecycleResponse([]),
      refusal: "OPERATION_REFUSED",
    }));

    const status = statusOf(s.lifecycle()!);
    expect(status.textContent).toBe(failure);
    expect(status.getAttribute("role")).toBe("alert");
    expect(
      fake(s.lifecycle()!)
        .querySelectorAll("button")
        .every((candidate) => !candidate.disabled),
    ).toBe(true);
  });

  it("says the failure line when the send throws", async () => {
    const s = await pressReactivate(() => Promise.reject(new Error("down")));

    const status = statusOf(s.lifecycle()!);
    expect(status.textContent).toBe(failure);
    expect(status.getAttribute("role")).toBe("alert");
    expect(
      fake(s.lifecycle()!)
        .querySelectorAll("button")
        .every((candidate) => !candidate.disabled),
    ).toBe(true);
  });
});
