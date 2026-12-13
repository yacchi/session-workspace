import { describe, expect, it, vi } from "vitest";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import type {
  AwsCredentialDeployment,
  CreateTokenResponse,
  IdentityCenterProtocolTransport,
  SignedInUser,
} from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticsSink } from "../src/domain/provider-diagnostics";
import { SplitProviderAuthRuntimeStore } from "../src/infrastructure/provider-auth-runtime-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};
const user: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: "11111111-2222-3333-4444-555555555555",
};
const tokens = (): CreateTokenResponse => ({
  accessToken: "example-access-token",
  tokenType: "Bearer",
  expiresIn: 28_800,
  refreshToken: "example-refresh-token",
});

const memoryArea = (): LocalOnlyArea & { values: Map<string, unknown> } => {
  const values = new Map<string, unknown>();
  return {
    values,
    get: async (key) => (values.has(key) ? { [key]: values.get(key) } : {}),
    set: async (items) => {
      for (const [key, value] of Object.entries(items))
        values.set(key, structuredClone(value));
    },
    remove: async (key) => {
      values.delete(key);
    },
  };
};

const deferred = () => {
  let resolve!: (value: SignedInUser | null) => void;
  const promise = new Promise<SignedInUser | null>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

type Read = SignedInUser | null | "throw" | Promise<SignedInUser | null>;

const harness = (reads: Read[] = [user]) => {
  const session = memoryArea();
  const store = new SplitProviderAuthRuntimeStore(session, memoryArea());
  const repository = store.for("s3-main");
  const clock = Date.parse("2025-01-02T03:04:05.000Z");
  const getSignedInUser = vi.fn(async () => {
    const next = await (reads.shift() ?? null);
    if (next === "throw") throw new Error("offline");
    return next;
  });
  const transport = {
    createToken: async () => ({ ok: true as const, value: tokens() }),
    getSignedInUser,
  } as unknown as IdentityCenterProtocolTransport;
  const sink: ProviderDiagnosticsSink = { append: async () => undefined };
  const ports = {
    clients: { clearClient: async () => undefined },
    pending: { abandon: async () => undefined },
  } as unknown as IdentityCenterAuthorizationPorts;
  const provider = new IdentityCenterAuthorizationProvider(
    "s3-main",
    deployment,
    { openApproval: async () => true },
    transport,
    repository,
    sink,
    ports,
    async () => null,
    null,
    () => clock,
  );
  const pending = {
    schemaVersion: 1 as const,
    providerId: "s3-main",
    state: "example-state",
    codeVerifier: "example-verifier",
    region: deployment.oidcRegion,
    issuerUrl: deployment.startUrl,
    clientId: "example-client-id",
    clientSecret: "example-client-secret",
    redirectUri: "http://127.0.0.1:53682/oauth/callback",
    expiresAt: clock + 60_000,
  };
  return {
    provider,
    repository,
    session,
    getSignedInUser,
    connect: () =>
      provider.finishAuthorization(pending, {
        state: "example-state",
        code: "example",
      }),
    settled: () => provider.credentials(),
  };
};

describe("the signed-in identity of an Identity Center provider", () => {
  it("is read once when the sign-in completes and kept with the session", async () => {
    const h = harness();
    expect((await h.connect()).kind).toBe("connected");
    await h.settled();
    expect(h.getSignedInUser).toHaveBeenCalledExactlyOnceWith({
      region: deployment.oidcRegion,
      accessToken: "example-access-token",
    });
    expect(await h.repository.readSignedIn?.()).toEqual(user);
    expect(
      [...h.session.values.keys()].some((key) => key.includes("signedIn")),
    ).toBe(true);
  });

  it("reports the sign-in as complete before the user read answers", async () => {
    const gate = deferred();
    const h = harness([gate.promise]);
    expect((await h.connect()).kind).toBe("connected");
    expect(h.provider.status().phase).toBe("success");
    gate.resolve(user);
    await h.settled();
    expect(await h.repository.readSignedIn?.()).toEqual(user);
  });

  it("drops a user read that answers after a disconnect or a cancel", async () => {
    for (const end of ["disconnect", "cancel"] as const) {
      const gate = deferred();
      const h = harness([gate.promise]);
      await h.connect();
      await vi.waitFor(() =>
        expect(h.getSignedInUser).toHaveBeenCalledTimes(1),
      );
      await h.provider[end]();
      gate.resolve(user);
      await h.settled();
      expect(await h.repository.readSignedIn?.()).toBeNull();
    }
  });

  it("stays absent, without failing the sign-in, when the read fails or throws", async () => {
    for (const read of [null, "throw"] as const) {
      const h = harness([read]);
      expect((await h.connect()).kind).toBe("connected");
      await h.settled();
      expect(await h.repository.readSignedIn?.()).toBeNull();
    }
  });

  it("does not keep the previous identity when a reconnect cannot read the new one", async () => {
    const h = harness([user, null]);
    await h.connect();
    await h.settled();
    await h.connect();
    await h.settled();
    expect(await h.repository.readSignedIn?.()).toBeNull();
  });

  it("is cleared on disconnect", async () => {
    const h = harness();
    await h.connect();
    await h.settled();
    await h.provider.disconnect();
    expect(await h.repository.readSignedIn?.()).toBeNull();
  });

  it("is cleared when the auth state is purged", async () => {
    const h = harness();
    await h.connect();
    await h.settled();
    await h.repository.clear();
    expect(await h.repository.readSignedIn?.()).toBeNull();
    expect([...h.session.values.keys()]).toEqual([]);
  });

  it("is dropped when what is stored is not a signed-in user", async () => {
    const h = harness();
    await h.connect();
    await h.settled();
    const key = [...h.session.values.keys()].find((k) =>
      k.includes("signedIn"),
    )!;
    h.session.values.set(key, { email: 1, groups: ["x"] });
    expect(await h.repository.readSignedIn?.()).toBeNull();
  });
});
