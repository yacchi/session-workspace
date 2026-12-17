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
      profileName: "default",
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

const savedEntry = (saves: ProviderEntry[][]): ProviderEntry => {
  const entries = saves[0];
  return entries[entries.length - 1];
};

describe("Connect on a waiting provider gives it its name as a tag", () => {
  it("saves a tagless session with its session name as the tag", async () => {
    const { ports, saves } = harness();

    const outcome = await connectPendingProvider(connection, ports);

    const entry = savedEntry(saves);
    expect(entry).toMatchObject({ tags: ["example"] });
    expect(outcome).toEqual({ kind: "connected", providerId: entry.id });
  });

  it("turns a session name with spaces into a valid tag", async () => {
    const { ports, saves } = harness({
      settings: settingsWith([existing]),
    });

    await connectPendingProvider(
      { ...connection, sessionName: "My Session" },
      ports,
    );

    expect(savedEntry(saves)).toMatchObject({ tags: ["my-session"] });
  });

  it("keeps the declared tags instead of the session name", async () => {
    const { ports, saves } = harness();

    await connectPendingProvider(
      {
        ...connection,
        tags: {
          kind: "declared",
          tags: ["team"],
          invalid: [],
          overflow: false,
        },
      },
      ports,
    );

    expect(savedEntry(saves)).toMatchObject({ tags: ["team"] });
  });

  it("keeps a declared empty tag list as no tags at all", async () => {
    const { ports, saves } = harness();

    await connectPendingProvider(
      {
        ...connection,
        tags: { kind: "declared", tags: [], invalid: [], overflow: false },
      },
      ports,
    );

    expect("tags" in savedEntry(saves)).toBe(false);
  });

  it("saves no tags key when the session name has no valid tag characters", async () => {
    const { ports, saves } = harness();

    await connectPendingProvider(
      { ...connection, sessionName: "日本語" },
      ports,
    );

    expect("tags" in savedEntry(saves)).toBe(false);
  });

  it("removes the tagged entry by id and reports not-connected when the sign-in fails", async () => {
    const { ports, calls, saves } = harness({
      connectResult: { ok: false, text: "", alert: false },
      latest: () => settingsWith([existing, providerWithId("s3-00000000")]),
    });

    const outcome = await connectPendingProvider(connection, ports);

    expect(outcome).toEqual({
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

  it("connects the same tagged entry that was saved", async () => {
    const { ports, received, saves } = harness();

    await connectPendingProvider(connection, ports);

    expect(received.connected).toBe(savedEntry(saves).id);
  });

  it("reports full without saving when the list is at the maximum and the entry would be tagged", async () => {
    const providers = Array.from({ length: 8 }, (_, index) =>
      providerWithId(`s3-a000000${index}`),
    );
    const { ports, calls } = harness({ settings: settingsWith(providers) });

    expect(await connectPendingProvider(connection, ports)).toEqual({
      kind: "full",
    });
    expect(calls).toEqual([]);
  });
});
