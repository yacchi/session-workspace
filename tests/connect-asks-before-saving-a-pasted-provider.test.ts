import { describe, expect, it } from "vitest";
import {
  connectPendingProvider,
  type ConnectAttempt,
} from "../src/application/pending-provider-connect";
import type { DerivedIdentityCenterConnection } from "../src/domain/identity-center-from-config";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const connection: DerivedIdentityCenterConnection = {
  sessionName: "example",
  deployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  s3: {
    kind: "declared",
    source: {
      region: "us-east-1",
      bucket: "example-config-bucket",
      key: "users/{sso_user_name}/roles.ini",
      accountId: "210987654321",
      rolePatterns: ["ExampleRole"],
    },
  },
  sources: { kind: "none" },
  tags: { kind: "none" },
};

const existing: ProviderEntry = {
  id: "s3-abcd1234",
  name: "Existing",
  kind: "s3",
  enabled: true,
  sources: ["s3"],
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "users/{sso_user_name}/roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
};

const providerWithId = (
  id: string,
  key = "users/roles.ini",
): ProviderEntry => ({
  ...existing,
  id,
  key,
});

const settingsWith = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers,
});

const connected: ConnectAttempt = { ok: true, text: "", alert: false };

const harness = (
  options: {
    settings?: ProviderIntegrationSettings;
    requestResult?: boolean | Error;
    saveResult?: boolean | Error;
    saveResults?: (boolean | Error)[];
    giveBackResult?: Error;
    connectResult?: ConnectAttempt | Error;
    latest?: () => ProviderIntegrationSettings | null;
    random?: () => number;
  } = {},
) => {
  const calls: string[] = [];
  const received: Record<string, unknown> = {};
  const saves: ProviderEntry[][] = [];
  const initial = options.settings ?? settingsWith([existing]);
  const settle = <T>(result: T | Error | undefined, fallback: T): Promise<T> =>
    result instanceof Error
      ? Promise.reject(result)
      : Promise.resolve(result ?? fallback);
  const ports = {
    settings: initial,
    latest: (): ProviderIntegrationSettings | null => {
      calls.push("latest");
      if (options.latest) return options.latest();
      return saves.length > 0 ? settingsWith(saves[saves.length - 1]) : initial;
    },
    gateway: {
      contains: async () => {
        calls.push("contains");
        return false;
      },
      request: (origins: string[]) => {
        calls.push("request");
        received.requestOrigins = origins;
        return settle(options.requestResult, true);
      },
    },
    save: (providers: ProviderEntry[]) => {
      calls.push("save");
      saves.push(providers);
      const index = saves.length - 1;
      const result =
        options.saveResults && index < options.saveResults.length
          ? options.saveResults[index]
          : options.saveResult;
      return settle(result, true);
    },
    giveBack: (origins: readonly string[]) => {
      calls.push("giveBack");
      received.givenBack = origins;
      return options.giveBackResult
        ? Promise.reject(options.giveBackResult)
        : Promise.resolve(undefined);
    },
    connect: (providerId: string) => {
      calls.push("connect");
      received.connected = providerId;
      return settle(options.connectResult, connected);
    },
    random: options.random ?? (() => 0),
  };
  return { ports, calls, received, saves };
};

describe("Connect on a pending provider row", () => {
  it("asks for the origins synchronously, before any await", () => {
    const { ports, calls } = harness();

    const pending = connectPendingProvider(connection, ports);

    expect(calls).toEqual(["request"]);
    return pending;
  });

  it("requests the S3 and identity-center origins together, then saves and connects", async () => {
    const { ports, calls, received, saves } = harness();

    const outcome = await connectPendingProvider(connection, ports);

    expect(outcome).toEqual({ kind: "connected", providerId: "s3-00000000" });
    expect(calls).toEqual(["request", "save", "connect"]);
    expect(received.requestOrigins).toEqual(
      expect.arrayContaining([
        "https://example-config-bucket.s3.us-east-1.amazonaws.com/*",
        "https://oidc.us-east-1.amazonaws.com/*",
      ]),
    );
    expect(saves[0]).toEqual([
      existing,
      expect.objectContaining({
        id: "s3-00000000",
        name: "example",
        kind: "s3",
        enabled: true,
        region: "us-east-1",
        bucket: "example-config-bucket",
        key: "users/{sso_user_name}/roles.ini",
        awsDeployment: connection.deployment,
        fetchIdentity: {
          accountId: "210987654321",
          rolePatterns: ["ExampleRole"],
        },
        derivedFrom: "example",
      }),
    ]);
    expect(received.connected).toBe("s3-00000000");
  });

  it("keeps the provider and reports connected when the sign-in succeeds with a text", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: true, text: "Signed in.", alert: false },
    });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "connected",
      providerId: "s3-00000000",
    });
    expect(calls).toEqual(["request", "save", "connect"]);
  });

  it("gives the new entry a fresh id that no stored provider uses", async () => {
    const stored = providerWithId("s3-00000000");
    const { ports, saves } = harness({
      settings: settingsWith([stored]),
      random: () => 0.5,
    });

    const outcome = await connectPendingProvider(connection, ports);

    const savedIds = saves[0].map((entry) => entry.id);
    expect(savedIds[0]).toBe("s3-00000000");
    expect(savedIds[1]).not.toBe("s3-00000000");
    expect(outcome).toEqual({
      kind: "connected",
      providerId: savedIds[1],
    });
  });

  it("refuses without saving or connecting when the permission is denied", async () => {
    const { ports, calls } = harness({ requestResult: false });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "denied",
    });
    expect(calls).toEqual(["request"]);
  });

  it("refuses without saving or connecting when the permission request throws", async () => {
    const { ports, calls } = harness({ requestResult: new Error("gesture") });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "denied",
    });
    expect(calls).toEqual(["request"]);
  });

  it("gives back exactly the requested origins when the save is refused", async () => {
    const { ports, calls, received } = harness({ saveResult: false });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "not-saved",
    });
    expect(calls).toEqual(["request", "save", "giveBack"]);
    expect(received.givenBack).toEqual(received.requestOrigins);
  });

  it("gives back and reports not-saved when the save rejects", async () => {
    const { ports, calls, received } = harness({
      saveResult: new Error("storage"),
    });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "not-saved",
    });
    expect(calls).toEqual(["request", "save", "giveBack"]);
    expect(received.givenBack).toEqual(received.requestOrigins);
  });

  it("reports not-saved even when giving the origins back fails", async () => {
    const { ports, calls } = harness({
      saveResult: false,
      giveBackResult: new Error("gone"),
    });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "not-saved",
    });
    expect(calls).toEqual(["request", "save", "giveBack"]);
  });

  it("removes the saved provider and gives the origins back when the sign-in is cancelled", async () => {
    const attempt: ConnectAttempt = {
      ok: false,
      text: "Cancelled.",
      alert: false,
    };
    const { ports, calls, received, saves } = harness({
      connectResult: attempt,
      latest: () =>
        settingsWith([
          existing,
          providerWithId("s3-00000000"),
          providerWithId("s3-ffff0000"),
        ]),
    });

    const outcome = await connectPendingProvider(connection, ports);

    expect(outcome).toEqual({ kind: "not-connected", attempt });
    expect(calls).toEqual([
      "request",
      "save",
      "connect",
      "latest",
      "save",
      "giveBack",
    ]);
    expect(saves[1]).toEqual([existing, providerWithId("s3-ffff0000")]);
    expect(received.givenBack).toEqual(received.requestOrigins);
  });

  it("passes the sign-in timeout text and alert through to the outcome", async () => {
    const attempt: ConnectAttempt = {
      ok: false,
      text: "Timed out.",
      alert: true,
    };
    const { ports, calls, saves } = harness({ connectResult: attempt });

    const outcome = await connectPendingProvider(connection, ports);

    expect(outcome).toEqual({ kind: "not-connected", attempt });
    expect(calls).toEqual([
      "request",
      "save",
      "connect",
      "latest",
      "save",
      "giveBack",
    ]);
    expect(saves[1]).toEqual([existing]);
  });

  it("rolls back and reports not-connected with an empty attempt when connect rejects", async () => {
    const { ports, calls, saves } = harness({
      connectResult: new Error("port closed"),
    });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "not-connected",
      attempt: { ok: false, text: "", alert: false },
    });
    expect(calls).toEqual([
      "request",
      "save",
      "connect",
      "latest",
      "save",
      "giveBack",
    ]);
    expect(saves[1]).toEqual([existing]);
  });

  it("keeps the provider list as it is when the roll-back save is refused", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: false, text: "", alert: false },
      saveResults: [true, false],
    });

    expect(await connectPendingProvider(connection, ports)).toMatchObject({
      kind: "not-connected",
    });
    expect(calls).toEqual(["request", "save", "connect", "latest", "save"]);
  });

  it("keeps the provider list as it is when the roll-back save throws", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: false, text: "", alert: false },
      saveResults: [true, new Error("storage")],
    });

    expect(await connectPendingProvider(connection, ports)).toMatchObject({
      kind: "not-connected",
    });
    expect(calls).toEqual(["request", "save", "connect", "latest", "save"]);
  });

  it("gives the origins back only once the entry is gone from the latest list", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: false, text: "", alert: false },
      latest: () => settingsWith([existing]),
    });

    expect(await connectPendingProvider(connection, ports)).toMatchObject({
      kind: "not-connected",
    });
    expect(calls).toEqual(["request", "save", "connect", "latest", "giveBack"]);
  });

  it("does not save again when no settings are left to read", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: false, text: "", alert: false },
      latest: () => null,
    });

    expect(await connectPendingProvider(connection, ports)).toMatchObject({
      kind: "not-connected",
    });
    expect(calls).toEqual(["request", "save", "connect", "latest"]);
  });

  it("reports not-connected without throwing when giving the origins back fails after the roll-back", async () => {
    const { ports, calls } = harness({
      connectResult: { ok: false, text: "", alert: false },
      giveBackResult: new Error("gone"),
    });

    expect(await connectPendingProvider(connection, ports)).toMatchObject({
      kind: "not-connected",
    });
    expect(calls).toEqual([
      "request",
      "save",
      "connect",
      "latest",
      "save",
      "giveBack",
    ]);
  });

  it("does nothing when the list already holds the maximum number of providers", async () => {
    const providers = Array.from({ length: 8 }, (_, index) =>
      providerWithId(`s3-a000000${index}`),
    );
    const { ports, calls } = harness({ settings: settingsWith(providers) });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "full",
    });
    expect(calls).toEqual([]);
  });

  it("does nothing when the saved list would exceed the sync budget", async () => {
    const { ports, calls } = harness({
      settings: settingsWith([providerWithId("s3-abcd1234", "k".repeat(8192))]),
    });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "full",
    });
    expect(calls).toEqual([]);
  });
});
