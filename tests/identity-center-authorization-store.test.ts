import { describe, expect, it } from "vitest";

import {
  IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
  IDENTITY_CENTER_CLIENTS_KEY,
  IDENTITY_CENTER_PENDING_KEY,
  ChromeIdentityCenterAuthorizationStore,
  type IdentityCenterClientRecord,
  type PendingIdentityCenterAuthorization,
  validateIdentityCenterClientRecord,
  validatePendingIdentityCenterAuthorization,
} from "../src/infrastructure/identity-center-authorization-store";
import { NEVER_SYNCED_STORAGE_KEYS } from "../src/domain/sync-storage";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

class MemoryArea implements LocalOnlyArea {
  readonly value: Record<string, unknown> = {};
  readonly removed: string[] = [];
  rejectGet = false;
  rejectSet = false;
  rejectRemove = false;

  async get(key: string): Promise<Record<string, unknown>> {
    await Promise.resolve();
    if (this.rejectGet) {
      throw new Error("get failed");
    }
    return structuredClone(
      this.value[key] === undefined ? {} : { [key]: this.value[key] },
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    await Promise.resolve();
    if (this.rejectSet) {
      throw new Error("set failed");
    }
    for (const [key, value] of Object.entries(items)) {
      this.value[key] = structuredClone(value);
    }
  }

  async remove(key: string): Promise<void> {
    await Promise.resolve();
    if (this.rejectRemove) {
      throw new Error("remove failed");
    }
    this.removed.push(key);
    delete this.value[key];
  }
}

const client = (
  overrides: Partial<IdentityCenterClientRecord> = {},
): IdentityCenterClientRecord => ({
  schemaVersion: 1,
  region: "us-east-1",
  issuerUrl: "https://example.awsapps.com/start",
  redirectUri: "http://127.0.0.1:53682/oauth/callback",
  clientId: "client-a",
  clientSecret: "secret-a",
  clientSecretExpiresAt: 1_800_000_000,
  ...overrides,
});

const pending = (
  overrides: Partial<PendingIdentityCenterAuthorization> = {},
): PendingIdentityCenterAuthorization => ({
  schemaVersion: 1,
  providerId: "ic-one",
  state: "S".repeat(43),
  codeVerifier: "V".repeat(43),
  region: "us-east-1",
  issuerUrl: "https://example.awsapps.com/start",
  clientId: "client-a",
  clientSecret: "secret-a",
  redirectUri: "http://127.0.0.1:53682/oauth/callback",
  expiresAt: 1_800_000_000_000,
  ...overrides,
});

const storeWith = (
  local = new MemoryArea(),
  session = new MemoryArea(),
): {
  store: ChromeIdentityCenterAuthorizationStore;
  local: MemoryArea;
  session: MemoryArea;
} => ({
  store: new ChromeIdentityCenterAuthorizationStore({ local, session }),
  local,
  session,
});

const clientKey = "us-east-1 https://example.awsapps.com/start";

describe("ChromeIdentityCenterAuthorizationStore", () => {
  it("keeps pending authorization in session storage", async () => {
    const { store, local, session } = storeWith();
    await store.writePending(pending());

    expect(local.value).toEqual({});
    expect(JSON.stringify(local.value)).not.toContain("V".repeat(43));
    expect(session.value[IDENTITY_CENTER_PENDING_KEY]).toEqual({
      "ic-one": pending(),
    });
  });

  it("keeps client registrations out of local storage", async () => {
    const { store, local, session } = storeWith();
    await store.writeClient(client());

    expect(local.value).toEqual({});
    expect(session.value[IDENTITY_CENTER_CLIENTS_KEY]).toEqual({
      [clientKey]: client(),
    });
  });

  it("removes a registration an earlier build left in local storage", async () => {
    const { store, local } = storeWith();
    local.value[IDENTITY_CENTER_CLIENTS_KEY] = { [clientKey]: client() };

    expect(await store.readClient(client().region, client().issuerUrl)).toBe(
      null,
    );
    expect(local.value[IDENTITY_CENTER_CLIENTS_KEY]).toBeUndefined();
  });

  it("fails closed for missing, rejecting, and synchronously throwing reads", async () => {
    const local = new MemoryArea();
    const rejecting = new MemoryArea();
    rejecting.rejectGet = true;
    const throwing = {
      get(): Promise<Record<string, unknown>> {
        throw new Error("sync get failed");
      },
      set: async () => undefined,
      remove: async () => undefined,
    } as LocalOnlyArea;

    expect(
      await new ChromeIdentityCenterAuthorizationStore({
        local,
        session: undefined as never,
      }).readPending("ic-one"),
    ).toBeNull();
    expect(
      await new ChromeIdentityCenterAuthorizationStore({
        local,
        session: rejecting,
      }).listPending(),
    ).toEqual([]);
    expect(
      await new ChromeIdentityCenterAuthorizationStore({
        local,
        session: throwing,
      }).readPending("ic-one"),
    ).toBeNull();
  });

  it("preserves other entries and serializes concurrent mutations", async () => {
    const { store } = storeWith();
    const first = pending();
    const second = pending({ providerId: "ic-two", state: "T".repeat(43) });
    await Promise.all([store.writePending(first), store.writePending(second)]);

    expect(await store.listPending()).toEqual([first, second]);

    const otherClient = client({
      region: "eu-west-1",
      issuerUrl: "https://example.awsapps.com/other",
    });
    await store.writeClient(client());
    await store.writeClient(otherClient);
    expect(await store.readClient(client().region, client().issuerUrl)).toEqual(
      client(),
    );
    expect(
      await store.readClient(otherClient.region, otherClient.issuerUrl),
    ).toEqual(otherClient);
  });

  it("ignores older, foreign, and mismatched shapes", async () => {
    const { store, session } = storeWith();
    session.value[IDENTITY_CENTER_CLIENTS_KEY] = {
      abc: "abc",
      short: { clientId: "x", clientSecret: "y" },
      old: { ...client(), schemaVersion: 2 },
      extra: { ...client(), refreshToken: "not-allowed" },
      mismatch: { ...client(), region: "eu-west-1" },
    };
    session.value[IDENTITY_CENTER_PENDING_KEY] = {
      bad: { ...pending(), providerId: "other" },
    };
    session.value[IDENTITY_CENTER_APPROVAL_WINDOW_KEY] = { windowId: 42 };

    expect(
      await store.readClient(client().region, client().issuerUrl),
    ).toBeNull();
    expect(await store.listPending()).toEqual([]);
    expect(await store.readApprovalWindow()).toBeNull();
  });

  it("rejects every lax write shape", async () => {
    const { store } = storeWith();
    const invalidClientCases: IdentityCenterClientRecord[] = [
      { ...client(), clientSecretExpiresAt: -1 },
      { ...client(), region: "US-EAST-1" },
      { ...client(), issuerUrl: "http://example.com" },
      { ...client(), clientSecret: "" },
      {
        ...client(),
        refreshToken: "not-allowed",
      } as IdentityCenterClientRecord,
    ];
    for (const value of invalidClientCases) {
      expect(validateIdentityCenterClientRecord(value)).toBe(false);
      await expect(store.writeClient(value)).rejects.toThrow(
        "Invalid Identity Center client registration",
      );
    }

    const invalidPendingCases: PendingIdentityCenterAuthorization[] = [
      { ...pending(), expiresAt: 1.5 },
      { ...pending(), codeVerifier: "short" },
      { ...pending(), state: "S".repeat(44) },
      { ...pending(), clientSecret: "" },
      {
        ...pending(),
        refreshToken: "not-allowed",
      } as PendingIdentityCenterAuthorization,
    ];
    for (const value of invalidPendingCases) {
      expect(validatePendingIdentityCenterAuthorization(value)).toBe(false);
      await expect(store.writePending(value)).rejects.toThrow(
        "Invalid pending Identity Center authorization",
      );
    }
    await expect(store.writeApprovalWindow(1.5)).rejects.toThrow(
      "Invalid approval window id",
    );
  });

  it("preserves client registration expiration values as seconds", async () => {
    const { store } = storeWith();
    const first = client({ clientSecretExpiresAt: 1_800_000_000 });
    const second = client({ clientSecretExpiresAt: 1_000_000_000 });

    await store.writeClient(first);
    expect(
      (await store.readClient(first.region, first.issuerUrl))
        ?.clientSecretExpiresAt,
    ).toBe(1_800_000_000);
    await store.writeClient(second);
    expect(
      (await store.readClient(second.region, second.issuerUrl))
        ?.clientSecretExpiresAt,
    ).toBe(1_000_000_000);
  });

  it("does not put field values in validation errors", async () => {
    const { store } = storeWith();
    const secret = "secret-that-must-not-be-mentioned";
    const invalid = pending({
      state: secret,
      codeVerifier: secret,
      clientSecret: secret,
      clientId: secret,
    });

    const error = await store
      .writePending(invalid)
      .catch((value: unknown) => value);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(secret);
    expect((error as Error).message).not.toContain(invalid.clientId);
  });

  it("removes the map key after clearing its last entry", async () => {
    const { store, session } = storeWith();
    await store.writeClient(client());
    await store.clearClient(client().region, client().issuerUrl);
    expect(session.removed).toContain(IDENTITY_CENTER_CLIENTS_KEY);
    expect(session.value[IDENTITY_CENTER_CLIENTS_KEY]).toBeUndefined();

    await store.writePending(pending());
    await store.writePending(
      pending({ providerId: "ic-two", state: "T".repeat(43) }),
    );
    await store.clearPending("ic-one");
    expect(session.removed).not.toContain(IDENTITY_CENTER_PENDING_KEY);
    expect(await store.readPending("ic-two")).toEqual(
      pending({ providerId: "ic-two", state: "T".repeat(43) }),
    );
    await store.clearPending("ic-two");
    expect(session.removed).toContain(IDENTITY_CENTER_PENDING_KEY);
  });

  it("finds only a counted pending entry with the requested state", async () => {
    const { store, session } = storeWith();
    session.value[IDENTITY_CENTER_PENDING_KEY] = {
      "ic-one": pending(),
      rejected: { ...pending({ providerId: "rejected" }), state: "short" },
    };

    expect(await store.findPendingByState("T".repeat(43))).toBeNull();
    expect(await store.findPendingByState("S".repeat(43))).toEqual(pending());
  });

  it("keeps all three Identity Center keys out of sync storage", () => {
    expect(NEVER_SYNCED_STORAGE_KEYS).toEqual(
      expect.arrayContaining([
        IDENTITY_CENTER_CLIENTS_KEY,
        IDENTITY_CENTER_PENDING_KEY,
        IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
      ]),
    );
  });

  it("stores and clears the approval window", async () => {
    const { store } = storeWith();
    await store.writeApprovalWindow(42);
    expect(await store.readApprovalWindow()).toBe(42);
    await store.clearApprovalWindow();
    expect(await store.readApprovalWindow()).toBeNull();
  });
});
