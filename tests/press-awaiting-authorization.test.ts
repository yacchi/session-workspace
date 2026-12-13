import { describe, expect, it } from "vitest";

import {
  PRESS_AWAITING_AUTHORIZATION_MAX_AGE_MS,
  PressAwaitingAuthorization,
  type AuthorizationOutcome,
  type HeldPress,
  type HeldPressDrop,
} from "../src/application/press-awaiting-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const until = async (condition: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 100 && !condition(); attempt += 1)
    await new Promise((done) => setTimeout(done, 5));
};

const sink = (events: ProviderDiagnosticEvent[]) => ({
  read: async () => [...events],
  append: async (event: ProviderDiagnosticEvent) => {
    events.push(event);
  },
  clear: async () => {
    events.length = 0;
  },
});

const press = (
  name: string,
  record: {
    resumed: string[];
    dropped: Array<[string, HeldPressDrop]>;
  },
  overrides: Partial<Pick<HeldPress, "resume" | "dropped">> = {},
): HeldPress => ({
  target: { profileName: name, roleName: null, account: null },
  resume: async () => {
    record.resumed.push(name);
  },
  dropped: (reason) => {
    record.dropped.push([name, reason]);
  },
  ...overrides,
});

const newRecord = () => ({
  resumed: [] as string[],
  dropped: [] as Array<[string, HeldPressDrop]>,
});

describe("A press held for a sign-in", () => {
  it("is resumed once when the sign-in is approved", async () => {
    const record = newRecord();
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(() => signIn.promise);

    held.hold(press("working", record));
    signIn.resolve({ ok: true });
    await until(() => record.resumed.length > 0);

    expect(record.resumed).toEqual(["working"]);
    expect(record.dropped).toEqual([]);
  });

  it("is dropped as too old once approved after the sign-in could no longer be pending", async () => {
    let now = 1_000;
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(
      () => signIn.promise,
      sink(events),
      () => now,
    );

    held.hold(press("working", record));
    now += PRESS_AWAITING_AUTHORIZATION_MAX_AGE_MS + 1;
    signIn.resolve({ ok: true });
    await until(() => record.dropped.length > 0);

    expect(record.dropped).toEqual([["working", "too-old"]]);
    expect(record.resumed).toEqual([]);
    expect(events.map((event) => event.detail)).toContain(
      "profile=working status=too-old",
    );
  });

  it("is dropped as authorization-failed when the sign-in is refused", async () => {
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(
      () => signIn.promise,
      sink(events),
    );

    held.hold(press("working", record));
    signIn.resolve({ ok: false, code: "AUTHORIZATION_CANCELLED" });
    await until(() => record.dropped.length > 0);

    expect(record.dropped).toEqual([["working", "authorization-failed"]]);
    expect(record.resumed).toEqual([]);
    expect(events.map((event) => event.detail)).toContain(
      "code=AUTHORIZATION_CANCELLED profile=working status=authorization-failed",
    );
  });

  it("is dropped as authorization-failed when the sign-in attempt rejects", async () => {
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const held = new PressAwaitingAuthorization(
      () => Promise.reject(new Error("network down")),
      sink(events),
    );

    held.hold(press("working", record));
    await until(() => record.dropped.length > 0);

    expect(record.dropped).toEqual([["working", "authorization-failed"]]);
    expect(events.map((event) => event.detail)).toContain(
      "code=AUTHORIZATION_THREW profile=working status=authorization-failed",
    );
  });

  it("is replaced by a later press, which the earlier one is told about", async () => {
    const first = newRecord();
    const second = newRecord();
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(() => signIn.promise);

    held.hold(press("first", first));
    held.hold(press("second", second));
    signIn.resolve({ ok: true });
    await until(() => second.resumed.length > 0);

    expect(first.dropped).toEqual([["first", "replaced"]]);
    expect(first.resumed).toEqual([]);
    expect(second.resumed).toEqual(["second"]);
  });

  it("joins the sign-in already running instead of starting another", () => {
    const record = newRecord();
    const authorize: string[] = [];
    const held = new PressAwaitingAuthorization((target) => {
      authorize.push(target.profileName);
      return deferred<AuthorizationOutcome>().promise;
    });

    held.hold(press("first", record));
    held.hold(press("second", record));

    expect(authorize).toEqual(["first"]);
  });

  it("starts a new sign-in once the previous one has ended", async () => {
    const record = newRecord();
    const signIns: Array<ReturnType<typeof deferred<AuthorizationOutcome>>> =
      [];
    const held = new PressAwaitingAuthorization(() => {
      const signIn = deferred<AuthorizationOutcome>();
      signIns.push(signIn);
      return signIn.promise;
    });

    held.hold(press("first", record));
    signIns[0].resolve({ ok: false, code: "AUTHORIZATION_CANCELLED" });
    await until(() => record.dropped.length > 0);
    held.hold(press("second", record));

    expect(signIns).toHaveLength(2);
  });

  it("is not dropped when no sign-in could be started", () => {
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const held = new PressAwaitingAuthorization(() => null, sink(events));

    const accepted = held.hold(press("working", record));

    expect(accepted).toBe(false);
    expect(record.dropped).toEqual([]);
    expect(events).toEqual([]);
  });

  it("is not resumed twice when a later press starts a second sign-in while it resumes", async () => {
    const first = newRecord();
    const second = newRecord();
    const attempts: Array<ReturnType<typeof deferred<AuthorizationOutcome>>> =
      [];
    const resumeGate = deferred<void>();
    const held = new PressAwaitingAuthorization(() => {
      const attempt = deferred<AuthorizationOutcome>();
      attempts.push(attempt);
      return attempt.promise;
    });

    held.hold(
      press("first", first, {
        resume: async () => {
          first.resumed.push("first");
          await resumeGate.promise;
        },
      }),
    );
    attempts[0].resolve({ ok: true });
    await until(() => first.resumed.length > 0);

    held.hold(press("second", second));
    expect(attempts).toHaveLength(2);

    attempts[1].resolve({ ok: true });
    await until(() => second.resumed.length > 0);
    resumeGate.resolve();

    expect(first.resumed).toEqual(["first"]);
    expect(second.resumed).toEqual(["second"]);
  });

  it("records a failed resume instead of letting it escape", async () => {
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(
      () => signIn.promise,
      sink(events),
    );

    held.hold(
      press("working", record, {
        resume: async () => {
          throw new Error("lock busy");
        },
      }),
    );
    signIn.resolve({ ok: true });
    await until(() =>
      events.some(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_RESUME_FAILED",
      ),
    );

    expect(
      events.find(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_RESUME_FAILED",
      )?.detail,
    ).toContain("profile=working");
  });

  it("records a failed drop instead of letting it escape", async () => {
    const record = newRecord();
    const events: ProviderDiagnosticEvent[] = [];
    const signIn = deferred<AuthorizationOutcome>();
    const held = new PressAwaitingAuthorization(
      () => signIn.promise,
      sink(events),
    );

    held.hold(
      press("first", record, {
        dropped: () => {
          throw new Error("window gone");
        },
      }),
    );
    held.hold(press("second", record));
    signIn.resolve({ ok: true });
    await until(() =>
      events.some(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_DROP_FAILED",
      ),
    );

    expect(
      events.find(
        (event) => event.code === "SWITCH_ROLE_AUTHORIZATION_DROP_FAILED",
      )?.detail,
    ).toContain("profile=first");
  });
});
