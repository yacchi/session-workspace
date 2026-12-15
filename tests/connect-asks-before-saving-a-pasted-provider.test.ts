import { describe, expect, it } from "vitest";
import { connectPendingProvider } from "../src/application/pending-provider-connect";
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
      profileName: "default",
    },
  },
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

const harness = (
  options: {
    settings?: ProviderIntegrationSettings;
    requestResult?: boolean | Error;
    saveResult?: boolean | Error;
    giveBackResult?: Error;
    random?: () => number;
  } = {},
) => {
  const calls: string[] = [];
  const received: Record<string, unknown> = {};
  const settle = <T>(result: T | Error | undefined, fallback: T): Promise<T> =>
    result instanceof Error
      ? Promise.reject(result)
      : Promise.resolve(result ?? fallback);
  const ports = {
    settings: options.settings ?? settingsWith([existing]),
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
      received.saved = providers;
      return settle(options.saveResult, true);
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
    },
    random: options.random ?? (() => 0),
  };
  return { ports, calls, received };
};

describe("Connect on a pending provider row", () => {
  it("asks for the origins synchronously, before any await", () => {
    const { ports, calls } = harness();

    const pending = connectPendingProvider(connection, ports);

    expect(calls).toEqual(["request"]);
    return pending;
  });

  it("requests the S3 and identity-center origins together, then saves and connects", async () => {
    const { ports, calls, received } = harness();

    const outcome = await connectPendingProvider(connection, ports);

    expect(outcome).toEqual({ kind: "connecting", providerId: "s3-00000000" });
    expect(calls).toEqual(["request", "save", "connect"]);
    expect(received.requestOrigins).toEqual(
      expect.arrayContaining([
        "https://example-config-bucket.s3.us-east-1.amazonaws.com/*",
        "https://oidc.us-east-1.amazonaws.com/*",
      ]),
    );
    expect(received.saved).toEqual([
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
        fetchIdentity: { kind: "profile", profileName: "default" },
        derivedFrom: "example",
      }),
    ]);
    expect(received.connected).toBe("s3-00000000");
  });

  it("gives the new entry a fresh id that no stored provider uses", async () => {
    const stored = providerWithId("s3-00000000");
    const { ports, received } = harness({
      settings: settingsWith([stored]),
      random: () => 0.5,
    });

    const outcome = await connectPendingProvider(connection, ports);

    const savedIds = (received.saved as ProviderEntry[]).map(
      (entry) => entry.id,
    );
    expect(savedIds[0]).toBe("s3-00000000");
    expect(savedIds[1]).not.toBe("s3-00000000");
    expect(outcome).toEqual({
      kind: "connecting",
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
