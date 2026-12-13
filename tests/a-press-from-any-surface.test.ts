import { describe, expect, it } from "vitest";

import {
  lifecycleCopy,
  lifecyclePressLine,
  pressLifecycleAction,
  withoutSpentSignOut,
  type LifecycleActionRequest,
} from "../src/application/lifecycle-view-controller";
import type {
  LifecycleActionViewRow,
  SessionViewPayload,
} from "../src/shared/session-view-messages";

// ONE PRESS, WHEREVER IT IS MADE.
//
// The sign-out is offered on the popup's row and on the details window's card.
// Both carry it out through the same runner and say it in the same words, so
// the reader cannot tell two presses apart that were only ever one act.

const slot = "console.aws.amazon.com|222222222222-one" as const;
const request: LifecycleActionRequest = {
  command: { kind: "START_SIGN_OUT", actionId: "token-1" },
  target: { identitySlotKey: slot, activationEpoch: 3 },
  source: null,
};
const answer = (
  over: Partial<SessionViewPayload> = {},
): SessionViewPayload => ({
  requestId: "r1",
  locale: "ja",
  refusal: null,
  operation: null,
  rows: [],
  recoveries: [],
  actions: [],
  ...over,
});

describe("pressing an act", () => {
  it("sends the token for the session it names, and reloads before the act answers", async () => {
    const order: string[] = [];
    let release: (value: SessionViewPayload) => void = () => undefined;
    const sent: unknown[] = [];
    const pressed = pressLifecycleAction({
      send: (payload) => {
        sent.push(payload);
        order.push("send");
        return new Promise((resolve) => {
          release = resolve;
        });
      },
      request,
      reload: async () => {
        order.push("reload");
      },
    });
    for (let index = 0; index < 5; index++) await Promise.resolve();

    expect(order).toEqual(["send", "reload"]);
    expect(sent).toEqual([
      {
        actionId: "token-1",
        kind: "START_SIGN_OUT",
        target: { identitySlotKey: slot, activationEpoch: 3 },
        source: null,
      },
    ]);

    release(answer());
    expect(await pressed).toBe("accepted");
  });

  it("tells a refusal, a hand-off to the manual path and a failed send apart", async () => {
    const press = (send: () => Promise<SessionViewPayload>) =>
      pressLifecycleAction({ send, request, reload: async () => undefined });

    expect(
      await press(async () => answer({ refusal: "CAPABILITY_REJECTED" })),
    ).toBe("refused");
    expect(
      await press(async () =>
        answer({
          operation: {
            kind: "sign_out",
            state: "manual_fallback",
            target: null,
          },
        }),
      ),
    ).toBe("manual");
    expect(
      await press(() => Promise.reject(new Error("the worker is gone"))),
    ).toBe("refused");
  });
});

describe("what a press says on a status line", () => {
  const acted = (
    over: Partial<LifecycleActionViewRow> = {},
  ): LifecycleActionViewRow => ({
    targetRowId: slot,
    target: request.target,
    kind: "START_SIGN_OUT",
    state: "handed-off",
    failureCode: null,
    retry: false,
    ...over,
  });

  it("uses the lifecycle block's own words", () => {
    const copy = lifecycleCopy("ja");

    expect(
      lifecyclePressLine("refused", undefined, "ja", "START_SIGN_OUT"),
    ).toEqual({
      text: copy.failure,
      alert: true,
    });
    expect(
      lifecyclePressLine("manual", undefined, "ja", "START_SIGN_OUT"),
    ).toEqual({
      text: copy.manual,
      alert: false,
    });
    expect(
      lifecyclePressLine("accepted", acted(), "ja", "START_SIGN_OUT"),
    ).toEqual({
      text: copy.acting.signOut["handed-off"],
      alert: false,
    });
    expect(
      lifecyclePressLine(
        "accepted",
        acted({ state: "awaiting-sign-in" }),
        "ja",
        "START_SIGN_OUT",
      )?.text,
    ).toBe(copy.acting.signOut["awaiting-sign-in"]);
    expect(
      lifecyclePressLine(
        "accepted",
        acted({ state: "failed", failureCode: "TARGET_UNSAFE", retry: true }),
        "ja",
        "START_SIGN_OUT",
      ),
    ).toEqual({
      text: `${copy.acting.signOut.failed} ${copy.actingRetry}`,
      alert: true,
    });
  });

  it("says a finished act from its own answer, and a failed sign-out in its own words", () => {
    const copy = lifecycleCopy("en");

    // The row the act was pressed on has left the list, and its line with it.
    expect(
      lifecyclePressLine("completed", undefined, "en", "START_SIGN_OUT"),
    ).toEqual({ text: copy.acting.signOut.completed, alert: false });
    expect(
      lifecyclePressLine(
        "completed",
        undefined,
        "en",
        "START_HARD_REACTIVATION",
      )?.text,
    ).toBe(copy.acting.resume.completed);
    // The manual steps are for a Switch Role finished by hand, not for this.
    expect(
      lifecyclePressLine(
        "manual",
        acted({
          state: "failed",
          failureCode: "AWS_STATE_UNCONFIRMED",
          retry: true,
        }),
        "en",
        "START_SIGN_OUT",
      ),
    ).toEqual({
      text: `${copy.acting.signOut.failed} ${copy.actingRetry}`,
      alert: true,
    });
  });

  // An accepted press whose answer named no act has nothing to report, and a
  // success is not invented for it.
  it("says nothing when the answer named no act", () => {
    expect(
      lifecyclePressLine("accepted", undefined, "en", "START_SIGN_OUT"),
    ).toBeNull();
  });

  it("judges the press by its own answer when the reload beside it fails", async () => {
    expect(
      await pressLifecycleAction({
        send: async () => answer(),
        request,
        reload: async () => {
          throw new Error("render failed");
        },
      }),
    ).toBe("accepted");
  });

  it("stops offering a sign-out whose act is already under way for that very session", () => {
    const command = (kind: string) => ({ actionId: "t", kind });
    const row = (epoch: number) =>
      ({
        rowId: slot,
        instance: { identitySlotKey: slot, activationEpoch: epoch },
        commands: [command("START_SIGN_OUT"), command("SHOW_MANUAL_RECOVERY")],
      }) as never;
    const action = (state: string, epoch = 3) =>
      ({
        targetRowId: slot,
        target: { identitySlotKey: slot, activationEpoch: epoch },
        kind: "START_SIGN_OUT",
        state,
      }) as never;
    const kinds = (rows: ReturnType<typeof withoutSpentSignOut>) =>
      rows[0].commands.map((item) => item.kind);

    expect(kinds(withoutSpentSignOut([row(3)], [action("pending")]))).toEqual([
      "SHOW_MANUAL_RECOVERY",
    ]);
    // A failed act is offered again; so is a session AWS has refilled.
    expect(kinds(withoutSpentSignOut([row(3)], [action("failed")]))).toEqual([
      "START_SIGN_OUT",
      "SHOW_MANUAL_RECOVERY",
    ]);
    expect(kinds(withoutSpentSignOut([row(4)], [action("pending")]))).toEqual([
      "START_SIGN_OUT",
      "SHOW_MANUAL_RECOVERY",
    ]);
  });
});
