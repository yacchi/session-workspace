import { describe, expect, it, vi } from "vitest";
import {
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  IDENTITY_CENTER_REDIRECT_URI,
} from "../src/domain/identity-center-authorization";
import type { PkceMaterial } from "../src/domain/identity-center-pkce";
import {
  IDENTITY_CENTER_CALLBACK_HEARTBEAT_MS,
  IdentityCenterPendingAuthorizations,
} from "../src/application/identity-center-pending-authorization";
import {
  ChromeIdentityCenterAuthorizationStore,
  IDENTITY_CENTER_PENDING_KEY,
  type PendingIdentityCenterAuthorization,
} from "../src/infrastructure/identity-center-authorization-store";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

type Call = ["get" | "set" | "remove", string];

const memoryArea = () => {
  const stored = new Map<string, string>();
  const calls: Call[] = [];
  const area: LocalOnlyArea & {
    calls: Call[];
    stored: Map<string, string>;
  } = {
    calls,
    stored,
    async get(key: string) {
      calls.push(["get", key]);
      return stored.has(key)
        ? { [key]: JSON.parse(stored.get(key) as string) as unknown }
        : {};
    },
    async set(items: Record<string, unknown>) {
      for (const [key, value] of Object.entries(items)) {
        calls.push(["set", key]);
        stored.set(key, JSON.stringify(value));
      }
    },
    async remove(key: string) {
      calls.push(["remove", key]);
      stored.delete(key);
    },
  };
  return area;
};

const setup = () => {
  const local = memoryArea();
  const session = memoryArea();
  const store = new ChromeIdentityCenterAuthorizationStore({ local, session });
  let now = 1_000_000;
  let nextPkce = 0;
  const sleepers: Array<() => void> = [];
  const sleepCalls: number[] = [];
  const pkce = async (): Promise<PkceMaterial> => {
    nextPkce += 1;
    return {
      state: `s${nextPkce}`.padEnd(43, "s"),
      codeVerifier: `v${nextPkce}`.padEnd(43, "v"),
      codeChallenge: `c${nextPkce}`.padEnd(43, "c"),
    };
  };
  const sleep = async (milliseconds: number): Promise<void> => {
    sleepCalls.push(milliseconds);
    await new Promise<void>((resolve) => {
      sleepers.push(resolve);
    });
  };
  const pending = new IdentityCenterPendingAuthorizations(
    store,
    pkce,
    () => now,
    sleep,
  );
  const start = (providerId = "p1") => ({
    providerId,
    region: "us-east-1",
    issuerUrl: "https://example.awsapps.com/start",
    clientId: "client",
    clientSecret: "secret",
    redirectUri: IDENTITY_CENTER_REDIRECT_URI,
  });
  const tick = async () => {
    const resolve = sleepers.shift();
    expect(resolve).toBeDefined();
    resolve?.();
    await new Promise<void>((resolveTick) => {
      setImmediate(resolveTick);
    });
  };
  return {
    local,
    session,
    store,
    pending,
    start,
    tick,
    sleepCalls,
    setNow: (value: number) => {
      now = value;
    },
    now: () => now,
  };
};

const storedPending = (session: ReturnType<typeof memoryArea>) =>
  JSON.parse(
    session.stored.get(IDENTITY_CENTER_PENDING_KEY) as string,
  ) as Record<string, PendingIdentityCenterAuthorization>;

describe("identity center pending authorization", () => {
  it("writes the session record before returning the authorize URL", async () => {
    const { pending, session, local, start } = setup();

    const result = await pending.begin(start());

    expect(result.ok).toBe(true);
    expect(session.stored.get(IDENTITY_CENTER_PENDING_KEY)).toBeDefined();
    expect(storedPending(session).p1.codeVerifier).toBe("v1".padEnd(43, "v"));
    expect(local.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    expect(local.calls).toEqual([]);
  });

  it("clears a record when writing it fails", async () => {
    const { pending, session, local, start } = setup();
    const set = session.set.bind(session);
    session.set = async (items) => {
      await set(items);
      throw new Error("write failed");
    };

    await expect(pending.begin(start())).resolves.toEqual({
      ok: false,
      code: "RUNTIME_INVALID",
    });

    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    expect(local.stored.size).toBe(0);
  });

  it("rejects an unknown state without cancelling a live sign-in", async () => {
    const { pending, session, start, tick } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }

    expect(
      await pending.deliver({
        state: "x".padEnd(43, "x"),
        code: "foreign",
      }),
    ).toEqual({ kind: "rejected" });
    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(true);
    expect(
      await Promise.race([begun.outcome, Promise.resolve("pending")]),
    ).toBe("pending");
    await tick();
    expect(
      await pending.deliver({ state: "s1".padEnd(43, "s"), code: "code-1" }),
    ).toEqual({ kind: "live", providerId: "p1" });
  });

  it("delivers a matching code with the stored pending record", async () => {
    const { pending, session, start } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const record = storedPending(session).p1;

    expect(
      await pending.deliver({ state: record.state, code: "code-1" }),
    ).toEqual({ kind: "live", providerId: "p1" });
    expect(await begun.outcome).toEqual({
      kind: "code",
      code: "code-1",
      pending: record,
    });
    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
  });

  it("rejects a live callback at the deadline and lets the heartbeat expire it", async () => {
    const { pending, session, start, setNow, tick } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const record = storedPending(session).p1;
    setNow(record.expiresAt);

    expect(
      await pending.deliver({ state: record.state, code: "code-1" }),
    ).toEqual({ kind: "rejected" });
    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(true);
    await tick();
    expect(await begun.outcome).toEqual({ kind: "expired" });
    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
  });

  it("consumes a state before the next queued delivery can use it", async () => {
    const { pending, session, start } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const state = storedPending(session).p1.state;
    const results = await Promise.all([
      pending.deliver({ state, code: "code-1" }),
      pending.deliver({ state, code: "code-2" }),
    ]);

    expect(results.filter((result) => result.kind === "live")).toHaveLength(1);
    expect(results.filter((result) => result.kind === "rejected")).toHaveLength(
      1,
    );
    expect((await begun.outcome).kind).toBe("code");
  });

  it("hands a stored record to a worker without a live wait", async () => {
    const first = setup();
    const begun = await first.pending.begin(first.start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const record = storedPending(first.session).p1;
    const second = new IdentityCenterPendingAuthorizations(
      first.store,
      async () => ({
        state: record.state,
        codeVerifier: record.codeVerifier,
        codeChallenge: "c1".padEnd(43, "c"),
      }),
      first.now,
    );
    const callback = { state: record.state, code: "code-1" } as const;

    expect(await second.deliver(callback)).toEqual({
      kind: "cold",
      pending: record,
      callback,
    });
    expect(first.session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    await first.tick();
    expect(await begun.outcome).toEqual({ kind: "abandoned" });
  });

  it("rejects a callback when no record exists", async () => {
    const { pending } = setup();

    await expect(
      pending.deliver({ state: "s1".padEnd(43, "s"), error: "access_denied" }),
    ).resolves.toEqual({ kind: "rejected" });
  });

  it("abandons and clears a live wait idempotently", async () => {
    const { pending, session, start } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }

    await pending.abandon("p1");
    await expect(begun.outcome).resolves.toEqual({ kind: "abandoned" });
    expect(session.stored.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    await expect(pending.abandon("p1")).resolves.toBeUndefined();
  });

  it("abandons the earlier wait before replacing its record", async () => {
    const { pending, start } = setup();
    const first = await pending.begin(start());
    if (!first.ok) {
      throw new Error("first begin failed");
    }
    const second = await pending.begin(start());
    if (!second.ok) {
      throw new Error("second begin failed");
    }

    await expect(first.outcome).resolves.toEqual({ kind: "abandoned" });
    await pending.deliver({
      state: "s2".padEnd(43, "s"),
      error: "access_denied",
    });
    await expect(second.outcome).resolves.toEqual({
      kind: "denied",
      error: "access_denied",
    });
  });

  it("reads only its own record at each heartbeat", async () => {
    const { pending, session, start, tick, sleepCalls } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    session.calls.length = 0;
    sleepCalls.length = 0;

    await tick();
    expect(session.calls).toEqual([["get", IDENTITY_CENTER_PENDING_KEY]]);
    expect(sleepCalls).toEqual([IDENTITY_CENTER_CALLBACK_HEARTBEAT_MS]);
  });

  it("stops the heartbeat after the outcome is resolved", async () => {
    const { pending, session, start, tick, sleepCalls } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const record = storedPending(session).p1;
    await pending.deliver({ state: record.state, code: "code-1" });
    session.calls.length = 0;
    sleepCalls.length = 0;

    await tick();

    expect(session.calls).toEqual([]);
    expect(sleepCalls).toEqual([]);
  });

  it("sweeps expired records and keeps an unexpired record", async () => {
    const { store, session, pending, setNow } = setup();
    await store.writePending({
      schemaVersion: 1,
      providerId: "expired",
      state: "e1".padEnd(43, "e"),
      codeVerifier: "v1".padEnd(43, "v"),
      region: "us-east-1",
      issuerUrl: "https://example.awsapps.com/start",
      clientId: "client",
      clientSecret: "secret",
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      expiresAt: 1_000_000,
    });
    await store.writePending({
      schemaVersion: 1,
      providerId: "fresh",
      state: "f1".padEnd(43, "f"),
      codeVerifier: "v2".padEnd(43, "v"),
      region: "us-east-1",
      issuerUrl: "https://example.awsapps.com/start",
      clientId: "client",
      clientSecret: "secret",
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      expiresAt: 1_000_001,
    });
    setNow(1_000_000);

    await pending.sweep();

    expect(storedPending(session).expired).toBeUndefined();
    expect(storedPending(session).fresh).toBeDefined();
  });

  it("does not log authorization material", async () => {
    const spies = [
      vi.spyOn(console, "log"),
      vi.spyOn(console, "info"),
      vi.spyOn(console, "warn"),
      vi.spyOn(console, "error"),
      vi.spyOn(console, "debug"),
    ];
    const { pending, session, start } = setup();
    const begun = await pending.begin(start());
    if (!begun.ok) {
      throw new Error("begin failed");
    }
    const record = storedPending(session).p1;
    await pending.deliver({ state: record.state, code: "code-1" });

    expect(spies.every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it("uses the ten minute authorization deadline", async () => {
    const { pending, start, now } = setup();
    const begun = await pending.begin(start());

    expect(begun.ok && begun.deadline).toBe(
      now() + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
    );
  });
});
