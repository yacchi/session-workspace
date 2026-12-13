import { describe, expect, it } from "vitest";
import {
  PROVIDER_SCHEMA_VERSION,
  sanitizeProviderFailureCode,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  PROVIDER_ACCESS_TOKENS_KEY,
  PROVIDER_AUTH_STORAGE_KEY,
  ProviderAuthReadError,
  SplitProviderAuthRuntimeRepository,
  SplitProviderAuthRuntimeStore,
  type ProviderAuthRuntimeStorageEvent,
} from "../src/infrastructure/provider-auth-runtime-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const RECORD_KEY = `${PROVIDER_AUTH_STORAGE_KEY}.identity-center`;
const runtime: ProviderAuthRuntime = {
  schemaVersion: PROVIDER_SCHEMA_VERSION,
  providerId: "identity-center",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: 1_000,
  expiresAt: 3_601_000,
};
const user = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: "11111111-2222-3333-4444-555555555555",
};

type Failing = { get?: boolean; set?: boolean; remove?: boolean };

const memoryArea = (
  failing: Failing = {},
): LocalOnlyArea & { values: Map<string, unknown> } => {
  const values = new Map<string, unknown>();
  const fail = (on: boolean | undefined): void => {
    if (on) throw new Error("storage down");
  };
  return {
    values,
    get: async (key) => {
      fail(failing.get);
      return values.has(key) ? { [key]: structuredClone(values.get(key)) } : {};
    },
    set: async (items) => {
      fail(failing.set);
      for (const [key, value] of Object.entries(items))
        values.set(key, structuredClone(value));
    },
    remove: async (key) => {
      fail(failing.remove);
      values.delete(key);
    },
  };
};

const repositoryWith = (
  session: LocalOnlyArea = memoryArea(),
  events: ProviderAuthRuntimeStorageEvent[] = [],
) =>
  new SplitProviderAuthRuntimeRepository(
    session,
    memoryArea(),
    (event) => events.push(event),
    ".identity-center",
  );

describe("portal session storage", () => {
  const isPortal = (providerId: string): boolean => providerId === "portal";

  it("keeps a portal record after a simulated restart clears session storage", async () => {
    const session = memoryArea();
    const local = memoryArea();
    const first = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".portal",
      isPortal,
    );

    await first.write({ ...runtime, providerId: "portal" });
    session.values.clear();

    const restarted = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".portal",
      isPortal,
    );
    await expect(restarted.read()).resolves.toEqual({
      ...runtime,
      providerId: "portal",
    });
  });

  it("migrates a portal record from session to local and leaves one copy", async () => {
    const session = memoryArea();
    const local = memoryArea();
    const portalRuntime = { ...runtime, providerId: "portal" };
    session.values.set(`${PROVIDER_AUTH_STORAGE_KEY}.portal`, portalRuntime);
    const repository = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".portal",
      isPortal,
    );

    await expect(repository.read()).resolves.toEqual(portalRuntime);
    expect(session.values.has(`${PROVIDER_AUTH_STORAGE_KEY}.portal`)).toBe(
      false,
    );
    expect(local.values.get(`${PROVIDER_AUTH_STORAGE_KEY}.portal`)).toEqual(
      portalRuntime,
    );
  });

  it("keeps an OIDC record in session storage instead of local storage", async () => {
    const session = memoryArea();
    const local = memoryArea();
    const stored = { ...runtime, providerId: "oidc" };
    const repository = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".oidc",
      isPortal,
    );

    await repository.write(stored);

    expect(session.values.get(`${PROVIDER_AUTH_STORAGE_KEY}.oidc`)).toEqual(
      stored,
    );
    expect(local.values.has(`${PROVIDER_AUTH_STORAGE_KEY}.oidc`)).toBe(false);
    await expect(repository.read()).resolves.toEqual(stored);
  });

  it("clears both copies of a portal record", async () => {
    const session = memoryArea();
    const local = memoryArea();
    const key = `${PROVIDER_AUTH_STORAGE_KEY}.portal`;
    const portalRuntime = { ...runtime, providerId: "portal" };
    session.values.set(key, portalRuntime);
    local.values.set(key, portalRuntime);
    const repository = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".portal",
      isPortal,
    );

    await repository.clear();
    expect(session.values.has(key)).toBe(false);
    expect(local.values.has(key)).toBe(false);
  });

  it("routes a store portal provider to local storage", async () => {
    const session = memoryArea();
    const local = memoryArea();
    const store = new SplitProviderAuthRuntimeStore(
      session,
      local,
      undefined,
      isPortal,
    );

    await store.for("portal").write({ ...runtime, providerId: "portal" });
    expect(local.values.has(`${PROVIDER_AUTH_STORAGE_KEY}.portal`)).toBe(true);
    expect(session.values.has(`${PROVIDER_AUTH_STORAGE_KEY}.portal`)).toBe(
      false,
    );
  });
});

describe("read", () => {
  it("throws ProviderAuthReadError when the session read rejects, without clearing", async () => {
    const events: ProviderAuthRuntimeStorageEvent[] = [];
    const session = memoryArea({ get: true });
    session.values.set(RECORD_KEY, runtime);
    const repository = repositoryWith(session, events);

    const failure = await repository.read().catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(ProviderAuthReadError);
    expect((failure as Error).name).toBe("ProviderAuthReadError");
    expect(events).toEqual(["read-error"]);
    expect(session.values.has(RECORD_KEY)).toBe(true);
  });

  it("clears an invalid present record and returns null", async () => {
    const events: ProviderAuthRuntimeStorageEvent[] = [];
    const session = memoryArea();
    session.values.set(RECORD_KEY, { ...runtime, extra: 1 });
    const repository = repositoryWith(session, events);

    await expect(repository.read()).resolves.toBeNull();
    expect(events).toEqual(["read-invalid", "clear"]);
    expect(session.values.has(RECORD_KEY)).toBe(false);
  });

  it("returns a valid present record and reports read-ok", async () => {
    const events: ProviderAuthRuntimeStorageEvent[] = [];
    const session = memoryArea();
    session.values.set(RECORD_KEY, runtime);
    const repository = repositoryWith(session, events);

    await expect(repository.read()).resolves.toEqual(runtime);
    expect(events).toEqual(["read-ok"]);
  });

  it("round-trips through the session key", async () => {
    const session = memoryArea();
    const repository = new SplitProviderAuthRuntimeRepository(
      session,
      memoryArea(),
      undefined,
      ".identity-center",
    );

    await repository.write(runtime);

    expect(session.values.get(RECORD_KEY)).toEqual(runtime);
    await expect(repository.read()).resolves.toEqual(runtime);
  });
});

describe("sanitizeProviderFailureCode", () => {
  it.each(["AUTH_UNREADABLE"])("keeps %s", (code) => {
    expect(sanitizeProviderFailureCode(code)).toBe(code);
  });
});

describe("access tokens", () => {
  const token = (accessToken: string) => ({
    accessToken,
    expiresAt: 9_000_000,
  });

  it("keeps both providers' entries when they write concurrently", async () => {
    const session = memoryArea();
    const store = new SplitProviderAuthRuntimeStore(session, memoryArea());
    const a = store.for("identity-center");
    const b = store.for("s3-provider");

    await Promise.all([
      a.writeAccessToken?.(token("token-a")),
      b.writeAccessToken?.(token("token-b")),
    ]);

    expect(session.values.get(PROVIDER_ACCESS_TOKENS_KEY)).toEqual({
      "identity-center": token("token-a"),
      "s3-provider": token("token-b"),
    });
  });

  it("removes the whole key once the last entry is cleared", async () => {
    const session = memoryArea();
    const store = new SplitProviderAuthRuntimeStore(session, memoryArea());
    const a = store.for("identity-center");
    const b = store.for("s3-provider");
    await a.writeAccessToken?.(token("token-a"));
    await b.writeAccessToken?.(token("token-b"));

    await a.clearAccessToken?.();
    expect(session.values.get(PROVIDER_ACCESS_TOKENS_KEY)).toEqual({
      "s3-provider": token("token-b"),
    });
    await b.clearAccessToken?.();
    expect(session.values.has(PROVIDER_ACCESS_TOKENS_KEY)).toBe(false);
  });

  it("rejects a write whose read fails and keeps the other entries", async () => {
    const existing = {
      "s3-provider": token("token-b"),
    };
    const session = memoryArea({ get: true });
    session.values.set(PROVIDER_ACCESS_TOKENS_KEY, existing);
    const repository = new SplitProviderAuthRuntimeStore(
      session,
      memoryArea(),
    ).for("identity-center");

    await expect(
      repository.writeAccessToken?.(token("token-a")),
    ).rejects.toThrow("storage down");
    expect(session.values.get(PROVIDER_ACCESS_TOKENS_KEY)).toEqual(existing);
  });

  it("rejects clearAccessToken when a remaining entry cannot be written", async () => {
    const session = memoryArea({ set: true });
    session.values.set(PROVIDER_ACCESS_TOKENS_KEY, {
      "identity-center": token("token-a"),
      "s3-provider": token("token-b"),
    });
    const repository = new SplitProviderAuthRuntimeStore(
      session,
      memoryArea(),
    ).for("identity-center");

    await expect(repository.clearAccessToken?.()).rejects.toThrow(
      "storage down",
    );
    expect(session.values.get(PROVIDER_ACCESS_TOKENS_KEY)).toEqual({
      "identity-center": token("token-a"),
      "s3-provider": token("token-b"),
    });
  });

  it("reads null when the get fails", async () => {
    const session = memoryArea({ get: true });
    const repository = new SplitProviderAuthRuntimeStore(
      session,
      memoryArea(),
    ).for("identity-center");

    await expect(repository.readAccessToken?.()).resolves.toBeNull();
  });
});

describe("clear", () => {
  it("leaves the session empty after a full cycle", async () => {
    const session = memoryArea();
    const store = new SplitProviderAuthRuntimeStore(session, memoryArea());
    const repository = store.for("identity-center");

    await repository.write(runtime);
    await repository.writeAccessToken?.({ accessToken: "t", expiresAt: 9e6 });
    await repository.writeSignedIn?.(user);
    await repository.clear();

    expect([...session.values.keys()]).toEqual([]);
  });

  it("resolves even when every session removal rejects", async () => {
    const session = memoryArea({ remove: true });
    const repository = new SplitProviderAuthRuntimeStore(
      session,
      memoryArea(),
    ).for("identity-center");

    await expect(repository.clear()).resolves.toBeUndefined();
  });

  it("removes the local copy even when the session removal rejects", async () => {
    const session = memoryArea({ remove: true });
    const local = memoryArea();
    session.values.set(RECORD_KEY, runtime);
    local.values.set(RECORD_KEY, runtime);
    const repository = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".identity-center",
    );

    await expect(repository.clear()).resolves.toBeUndefined();
    expect(local.values.has(RECORD_KEY)).toBe(false);
  });
});
