import { describe, expect, it, vi } from "vitest";
import {
  validateConsoleLifecycleRequest,
  validateExactRecoverySubmitRequest,
} from "../src/shared/lifecycle-messages";
import {
  parseSessionViewRequest,
  parseSessionViewResponse,
  type RecoveryViewRow,
  type LifecycleActionViewRow,
  type SessionViewPayload,
  type SessionViewRow,
} from "../src/shared/session-view-messages";
import {
  lifecycleChoices,
  reduceLifecycleView,
  renderLifecycleView,
  type LifecycleViewState,
} from "../src/application/lifecycle-view-controller";
import { popupCopy } from "../src/application/popup-localization";
import { MutationReplayCache } from "../src/background/message-router";
import { validateSessionSender } from "../src/shared/messages";
import { SessionService } from "../src/application/session-service";
import type { SessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import type { AwsSessionRecord } from "../src/domain/session";

describe("Phase 4 least-disclosure message boundary", () => {
  it("accepts only exact popup lifecycle commands without profile names or return URLs", () => {
    const valid = {
      protocolVersion: 2,
      requestId: "request",
      windowId: 11,
      type: "RUN_SESSION_VIEW_COMMAND",
      payload: {
        actionId: "opaque-action",
        kind: "START_SIGN_OUT",
        target: {
          identitySlotKey: "console.aws.amazon.com|222222222222-work",
          activationEpoch: 1,
        },
        source: null,
      },
    };
    expect(parseSessionViewRequest(valid)).toEqual({
      kind: "request",
      request: valid,
    });
    // The session the token names is already in the binding; a name beside it
    // is a second way to say which session, and the two can disagree.
    expect(
      parseSessionViewRequest({
        ...valid,
        payload: { ...valid.payload, profileName: "working" },
      }),
    ).toBeNull();
    expect(
      parseSessionViewRequest({
        ...valid,
        payload: { ...valid.payload, returnUrl: "https://example.test" },
      }),
    ).toBeNull();
  });

  it("accepts exact worker-to-Console Sign out evidence and rejects extras", () => {
    const request = {
      protocolVersion: 1,
      requestId: "request",
      type: "OPEN_EXACT_SIGN_OUT_DIALOG",
      payload: {
        operationId: "operation",
        identitySlotKey: "console.aws.amazon.com|target-slot",
        accountId: "222222222222",
        roleName: "WorkingRole",
      },
    };
    expect(validateConsoleLifecycleRequest(request)).toEqual(request);
    expect(
      validateConsoleLifecycleRequest({
        ...request,
        payload: { ...request.payload, confirmation: true },
      }),
    ).toBeNull();
  });

  it("requires the complete consume-bound exact recovery payload", () => {
    const request = {
      protocolVersion: 1,
      requestId: "request",
      type: "SUBMIT_EXACT_RECOVERY",
      payload: {
        operationId: "operation",
        sourceIdentitySlotKey: "console.aws.amazon.com|source-slot",
        sourceAccountRef: "111111111111",
        sourceRoleName: "MainRole",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
        evidenceObservedAt: 110,
        locale: "en",
      },
    };
    expect(validateExactRecoverySubmitRequest(request)).toEqual(request);
    expect(request.payload).not.toHaveProperty("configurationRevision");
    expect(request.payload).not.toHaveProperty("targetIdentitySlotKey");
    expect(request.payload).not.toHaveProperty("authorizedAt");
    const missing = { ...request.payload };
    delete (missing as Partial<typeof request.payload>).evidenceObservedAt;
    expect(
      validateExactRecoverySubmitRequest({ ...request, payload: missing }),
    ).toBeNull();
  });

  it("binds popup responses to the request ID and authorizes only popup senders", () => {
    vi.stubGlobal("chrome", { runtime: { id: "extension-id" } });
    const response = {
      protocolVersion: 2,
      requestId: "request",
      ok: true,
      sections: [{ kind: "locale", locale: "en" }],
    };
    expect(parseSessionViewResponse(response, "request").accepted).toBe(true);
    expect(parseSessionViewResponse(response, "other").accepted).toBe(false);
    expect(
      parseSessionViewResponse({ ...response, extra: true }, "request")
        .accepted,
    ).toBe(false);
    expect(
      validateSessionSender({
        id: "extension-id",
        url: "chrome-extension://extension-id/popup.html",
      } as chrome.runtime.MessageSender),
    ).toBe("popup");
    expect(
      validateSessionSender({
        id: "foreign",
        url: "chrome-extension://foreign/popup.html",
      } as chrome.runtime.MessageSender),
    ).toBeNull();
  });

  it("deduplicates in-flight and completed mutations and rejects collisions", async () => {
    const cache = new MutationReplayCache();
    let effects = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const request = {
      requestId: "same",
      type: "RUN_SESSION_VIEW_COMMAND",
      payload: { actionId: "opaque-action", kind: "START_SIGN_OUT" },
    };
    const execute = async () => {
      effects++;
      await held;
      return { ok: true };
    };
    const first = cache.run("popup", request, execute, () => ({ ok: false }));
    const duplicate = cache.run("popup", request, execute, () => ({
      ok: false,
    }));
    const collision = await cache.run(
      "popup",
      {
        ...request,
        payload: { ...request.payload, kind: "START_HARD_REACTIVATION" },
      },
      execute,
      () => ({ ok: false }),
    );
    expect(collision).toEqual({ ok: false });
    release();
    await expect(Promise.all([first, duplicate])).resolves.toEqual([
      { ok: true },
      { ok: true },
    ]);
    await expect(
      cache.run("popup", request, execute, () => ({ ok: false })),
    ).resolves.toEqual({ ok: true });
    expect(effects).toBe(1);
  });
});

const viewRow = (over: Partial<SessionViewRow> = {}): SessionViewRow => ({
  rowId: "console.aws.amazon.com|222222222222-work",
  instance: {
    identitySlotKey: "console.aws.amazon.com|222222222222-work",
    activationEpoch: 1,
  },
  parent: null,
  depth: 0,
  route: "from-session",
  status: "active",
  attribution: "resolved",
  profileName: "working",
  entryProfileName: "working",
  resolution: "confirmed-current",
  accountId: "222222222222",
  principalLabel: "WorkingRole",
  expiresAt: null,
  commands: [
    { kind: "START_SIGN_OUT", actionId: "sign-out-action" },
    { kind: "START_HARD_REACTIVATION", actionId: "reactivate-action" },
  ],
  ...over,
});
const viewOf = (
  over: Partial<SessionViewPayload> = {},
): SessionViewPayload => ({
  requestId: "request",
  locale: "en",
  refusal: null,
  operation: null,
  rows: [viewRow()],
  recoveries: [],
  actions: [],
  ...over,
});

describe("Phase 4 lifecycle UI terminal states", () => {
  it("reaches success, empty, and failure terminal states", () => {
    expect(
      reduceLifecycleView({ kind: "loading", token: 1 }, 1, viewOf()).kind,
    ).toBe("success");
    expect(
      reduceLifecycleView(
        { kind: "loading", token: 2 },
        2,
        viewOf({ rows: [] }),
      ).kind,
    ).toBe("empty");
    expect(
      reduceLifecycleView({ kind: "loading", token: 3 }, 3, null).kind,
    ).toBe("failure");
    // A refusal is a failure however many rows came with it: the answer is
    // "this was not done", and drawing the list beside it says otherwise.
    expect(
      reduceLifecycleView(
        { kind: "loading", token: 4 },
        4,
        viewOf({ refusal: "CAPABILITY_REJECTED" }),
      ).kind,
    ).toBe("failure");
  });

  it("ignores stale asynchronous responses", () => {
    const current = { kind: "loading" as const, token: 5 };
    expect(reduceLifecycleView(current, 4, viewOf())).toEqual(current);
  });
});

class RenderFake {
  textContent: string | null = "";
  dataset: Record<string, string> = {};
  children: RenderFake[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, () => void>();
  type = "";
  focused = 0;
  constructor(readonly tagName: string) {}
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  append(child: RenderFake): void {
    this.children.push(child);
  }
  replaceChildren(...children: RenderFake[]): void {
    this.children = children;
  }
  addEventListener(name: string, listener: () => void): void {
    this.listeners.set(name, listener);
  }
  querySelectorAll(): RenderFake[] {
    const result: RenderFake[] = [];
    const visit = (node: RenderFake) => {
      if (node.tagName === "button" && node.dataset.rowId) result.push(node);
      node.children.forEach(visit);
    };
    this.children.forEach(visit);
    return result;
  }
  focus(): void {
    this.focused++;
  }
}

describe("Phase 4 localized lifecycle rendering", () => {
  const render = (
    locale: "en" | "ja",
    state: LifecycleViewState,
    focusRowId?: string,
  ) => {
    const section = new RenderFake("section");
    const status = new RenderFake("p");
    const body = new RenderFake("div");
    renderLifecycleView({
      document: {
        createElement: (tag: string) => new RenderFake(tag),
      } as unknown as Pick<Document, "createElement">,
      section: section as unknown as HTMLElement,
      status: status as unknown as HTMLElement,
      body: body as unknown as HTMLElement,
      state,
      locale,
      onAction: () => undefined,
      focusRowId,
    });
    return { section, status, body };
  };
  const success = (view: SessionViewPayload): LifecycleViewState => ({
    kind: "success",
    token: 1,
    view,
  });
  const text = (node: RenderFake): string =>
    [node.textContent ?? "", ...node.children.map(text)].join(" ");

  it("renders localized loading, empty, and failure terminal states", () => {
    expect(
      render("en", { kind: "loading", token: 1 }).status.textContent,
    ).toContain("Loading");
    expect(
      render("ja", { kind: "empty", token: 1 }).status.textContent,
    ).toContain("ありません");
    const failed = render("ja", { kind: "failure", token: 1 });
    expect(failed.section.dataset.lifecycleState).toBe("failure");
    expect(failed.status.attrs.get("role")).toBe("alert");
  });

  it.each([
    ["en" as const, "Loading", "en"],
    ["ja" as const, "読み込んでいます", "ja"],
  ])("sets html.lang and localized loading for %s", (locale, text, lang) => {
    const html = { lang: "" };
    const section = new RenderFake("section");
    const status = new RenderFake("p");
    const body = new RenderFake("div");
    renderLifecycleView({
      document: {
        createElement: (tag: string) => new RenderFake(tag),
        documentElement: html,
      } as unknown as Pick<Document, "createElement">,
      section: section as unknown as HTMLElement,
      status: status as unknown as HTMLElement,
      body: body as unknown as HTMLElement,
      state: { kind: "loading", token: 1 },
      locale,
      onAction: () => undefined,
    });
    expect(status.textContent).toContain(text);
    expect(html.lang).toBe(lang);
  });

  // WHAT A PRESS LOOKS LIKE WHILE IT IS STILL RUNNING, and what it looks like
  // once it did not work. Neither was drawn at all: an act ran to completion
  // and the card it was pressed on said exactly what it had said before, which
  // is the whole of 実測 2026-08-26.
  it("draws an accepted act on the row it names, and never a refusal in a success's words", () => {
    const rowId = "console.aws.amazon.com|222222222222-work";
    const acting = (
      over: Partial<LifecycleActionViewRow>,
    ): LifecycleActionViewRow => ({
      targetRowId: rowId,
      target: { identitySlotKey: rowId, activationEpoch: 1 },
      kind: "RETURN_TO_WORKING_ROLE",
      state: "pending",
      failureCode: null,
      retry: true,
      ...over,
    });

    const running = render("ja", success(viewOf({ actions: [acting({})] })));
    expect(text(running.body)).toContain("再開しています");

    const refused = render(
      "ja",
      success(
        viewOf({
          actions: [
            acting({
              state: "failed",
              failureCode: "ISSUE_DECLINED",
              retry: false,
            }),
          ],
        }),
      ),
    );
    expect(text(refused.body)).toContain("再開できませんでした");
    // Whether it may be pressed again is said out loud, and the words of a
    // completion are nowhere near it.
    expect(text(refused.body)).toContain("この操作はもう行えません");
    expect(text(refused.body)).not.toContain("再開しました");
  });

  // A RECOVERY'S ACTS ARE DRAWN ON THE ROW IT NAMES, and they come from the
  // recoveries section rather than from the row's own commands.
  it("renders mutually exclusive EN and JA actions with accessible labels and focus", () => {
    const view = viewOf({
      rows: [viewRow({ status: "expired", commands: [] })],
      recoveries: [
        {
          targetRowId: "console.aws.amazon.com|222222222222-work",
          target: {
            identitySlotKey: "console.aws.amazon.com|222222222222-work",
            activationEpoch: 1,
          },
          state: "manual_fallback",
          expiresAt: 9_000,
          commands: [
            {
              kind: "CONFIRM_DIFFERENT_SLOT_RECOVERY",
              actionId: "confirm-action",
            },
          ],
        },
      ],
    });
    const en = render(
      "en",
      success(view),
      "console.aws.amazon.com|222222222222-work",
    );
    const enButtons = en.body.querySelectorAll();
    expect(enButtons).toHaveLength(1);
    expect(enButtons[0].dataset.lifecycleCommand).toBe(
      "CONFIRM_DIFFERENT_SLOT_RECOVERY",
    );
    expect(enButtons[0].attrs.get("aria-label")).toContain("working");
    expect(enButtons[0].focused).toBe(1);
    const ja = render("ja", success(view));
    expect(ja.body.textContent).not.toContain("Return to the working role");
    expect(ja.body.querySelectorAll()[0].textContent).toContain(
      "別のセッションでページを開く",
    );
  });

  // WHAT A PRESS SAYS IT IS ACTING ON. The row restates the plan's parent, and
  // a recovery restates nothing: where its switch would be posted from is on
  // the side that can read the recovery.
  it("restates the session each act names, and no source for a recovery", () => {
    const row = viewRow({
      parent: {
        identitySlotKey: "console.aws.amazon.com|111111111111-source",
        activationEpoch: 4,
      },
      commands: [
        { kind: "START_HARD_REACTIVATION", actionId: "reactivate-action" },
      ],
    });
    const recoveries: RecoveryViewRow[] = [
      {
        targetRowId: row.rowId,
        target: { identitySlotKey: row.rowId, activationEpoch: 1 },
        state: "detected",
        expiresAt: 9_000,
        commands: [
          { kind: "RETURN_TO_WORKING_ROLE", actionId: "return-action" },
        ],
      },
    ];
    const [reactivate, ret] = lifecycleChoices(row, recoveries, "en");
    expect(reactivate.request.target).toEqual(row.instance);
    expect(reactivate.request.source).toEqual(row.parent);
    expect(ret.request.target).toEqual(recoveries[0].target);
    expect(ret.request.source).toBeNull();
  });

  it("localizes lifecycle status without exposing enum tokens", () => {
    const inactive = viewOf({
      rows: [
        viewRow({
          status: "inactive",
          route: "detached",
          commands: [],
        }),
      ],
    });
    const ja = render("ja", success(inactive));
    expect(text(ja.body)).toContain("無効");
    expect(text(ja.body)).not.toContain("inactive");
    const en = render("en", success(inactive));
    expect(text(en.body)).toContain("Inactive");
  });

  it("provides EN and JA copy for every popup async surface and action", () => {
    const en = popupCopy("en");
    const ja = popupCopy("ja");
    for (const key of [
      "configurationLoading",
      "configurationLoaded",
      "configurationUnable",
      "configurationUnreadable",
      "sessionLoading",
      "observationsLoaded",
      "sessionFailure",
      "refreshSessions",
      "turnOnMultiSession",
      "turnOn",
    ] as const) {
      expect(en[key]).toBeTruthy();
      expect(ja[key]).toBeTruthy();
      expect(ja[key]).not.toBe(en[key]);
    }
  });
});

describe("Phase 4 serialized service mutations", () => {
  it("memoizes registry load and preserves deterministic mutation order", async () => {
    let reads = 0;
    const writes: AwsSessionRecord[][] = [];
    const repository: SessionRegistryRepository = {
      read: async () => {
        reads++;
        return [];
      },
      commit: async (mutate) => {
        const next = mutate([]);
        writes.push(structuredClone([...next]));
        return next;
      },
    };
    const sessions = new SessionService(undefined, repository);
    const order: number[] = [];
    await Promise.all([
      sessions.serialize(async () => {
        order.push(1);
        await Promise.resolve();
        order.push(2);
      }),
      sessions.serialize(() => {
        order.push(3);
      }),
      sessions.load(),
    ]);
    expect(reads).toBe(1);
    expect(order).toEqual([1, 2, 3]);
    expect(writes).toHaveLength(2);
  });
});

// A LIVE SESSION THAT CANNOT BE SIGNED OUT IS A REAL SHAPE.
//
// The invariant read `canSignOut === true` for anything active, which made the
// basis — an IAM user no profile names — a contradiction. The validator threw
// the whole answer away, so the popup lost its sessions AND its locale, and
// came up in English listing nothing. 実測 2026-08-25.
//
// Here rather than in the coordinator's tests, because that is where the gap
// was: both sides were tested and the contract between them was not.
describe("A session no profile names", () => {
  const answer = (over: Partial<SessionViewRow>) => ({
    protocolVersion: 2,
    requestId: "unnamed",
    ok: true,
    sections: [
      { kind: "locale", locale: "ja" },
      {
        kind: "sessions",
        rows: [
          {
            rowId: "console.aws.amazon.com|222222222222-basis",
            instance: {
              identitySlotKey: "console.aws.amazon.com|222222222222-basis",
              activationEpoch: 1,
            },
            parent: null,
            depth: 0,
            route: "detached",
            status: "active",
            attribution: "unconfirmed",
            profileName: null,
            entryProfileName: null,
            resolution: "none",
            accountId: "222222222222",
            principalLabel: "someone",
            expiresAt: null,
            commands: [{ kind: "START_SIGN_OUT", actionId: "sign-out-action" }],
            ...over,
          },
        ],
      },
    ],
  });

  it("crosses the boundary with the one act that needs no name", () => {
    const parsed = parseSessionViewResponse(answer({}), "unnamed");
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    expect(parsed.value.locale).toBe("ja");
    expect(parsed.value.rows[0].profileName).toBeNull();
    expect(parsed.value.rows[0].commands.map((item) => item.kind)).toEqual([
      "START_SIGN_OUT",
    ]);
  });

  // AND THE ROW IS DRAWN WITH ITS BUTTON. The old wire withheld every act from
  // a row it could not name, because acting meant naming a profile in the
  // request; the token names the session, so there is nothing left to withhold.
  it("is offered its sign-out on screen", () => {
    const parsed = parseSessionViewResponse(answer({}), "unnamed");
    if (!parsed.accepted) throw new Error("unreachable");
    const section = new RenderFake("section");
    const status = new RenderFake("p");
    const body = new RenderFake("div");
    renderLifecycleView({
      document: {
        createElement: (tag: string) => new RenderFake(tag),
      } as unknown as Pick<Document, "createElement">,
      section: section as unknown as HTMLElement,
      status: status as unknown as HTMLElement,
      body: body as unknown as HTMLElement,
      state: { kind: "success", token: 1, view: parsed.value },
      locale: "en",
      onAction: () => undefined,
    });
    expect(
      body.querySelectorAll().map((button) => button.dataset.lifecycleCommand),
    ).toEqual(["START_SIGN_OUT"]);
  });
});
