import { describe, expect, it, vi } from "vitest";
import {
  approveOrganizationSetup,
  planOrganizationSetup,
  type SetupPorts,
} from "../src/application/organization-setup-flow";
import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import type { OrganizationLocation } from "../src/domain/organization-location";
import { organizationBucketOrigin } from "../src/domain/organization-location";
import {
  defaultProviderIntegrationSettings,
  MAX_PROVIDER_ENTRIES,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { OrganizationRecord } from "../src/domain/organization-record";
import type { ManualIniRead } from "../src/infrastructure/manual-ini-repository";

const location: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};

const uuid = () => "00000000-0000-4000-8000-000000000000";

const identityEntry = (
  overrides: Partial<Extract<ProviderEntry, { kind: "s3" }>> = {},
): ProviderEntry => ({
  id: "s3-org1",
  name: "example.awsapps.com",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: location.startUrl,
    oidcRegion: location.region,
  },
  fetchIdentity: null,
  derivedFrom: null,
  ...overrides,
});

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const unrelatedEntry = (index: number): ProviderEntry => ({
  id: `loopback-${index}`,
  name: `local ${index}`,
  kind: "loopback",
  enabled: true,
  endpoint: `http://127.0.0.1:${9000 + index}`,
});

const emptyRecord = {} as OrganizationRecord;

const fakePorts = (
  overrides: Partial<SetupPorts> = {},
): { ports: SetupPorts; calls: string[]; args: Record<string, unknown[]> } => {
  const calls: string[] = [];
  const args: Record<string, unknown[]> = {};
  const record = (name: string, value: unknown) => {
    calls.push(name);
    args[name] = [...(args[name] ?? []), value];
  };
  const ports: SetupPorts = {
    readProviders: vi.fn(async () => settingsOf()),
    saveProviders: vi.fn(async () => true),
    readConnections: vi.fn(async () => null),
    connect: vi.fn(async () => true),
    requestOrigins: vi.fn(async () => true),
    send: vi.fn(async () => ({
      protocolVersion: 1 as const,
      requestId: "ok",
      ok: true,
      code: null,
    })),
    readRecord: vi.fn(async () => emptyRecord),
    watchRecord: vi.fn(),
    installedScriptSha256: vi.fn(async () => null),
    readManualIni: vi.fn(
      async (): Promise<ManualIniRead> => ({ kind: "absent" }),
    ),
    writeManualIni: vi.fn(async () => true),
    openSetupLink: vi.fn(),
    openOptions: vi.fn(),
    close: vi.fn(),
    ...overrides,
  };
  const tracked = (name: keyof SetupPorts) => {
    const port = ports[name] as (...params: unknown[]) => unknown;
    return (...params: unknown[]) => {
      record(name, params.length === 1 ? params[0] : params);
      return port(...params);
    };
  };
  const trackedPorts: SetupPorts = {
    readProviders: tracked("readProviders") as SetupPorts["readProviders"],
    saveProviders: tracked("saveProviders") as SetupPorts["saveProviders"],
    readConnections: ports.readConnections,
    connect: tracked("connect") as SetupPorts["connect"],
    requestOrigins: tracked("requestOrigins") as SetupPorts["requestOrigins"],
    send: tracked("send") as SetupPorts["send"],
    readRecord: ports.readRecord,
    watchRecord: ports.watchRecord,
    installedScriptSha256: ports.installedScriptSha256,
    readManualIni: ports.readManualIni,
    writeManualIni: ports.writeManualIni,
    openSetupLink: ports.openSetupLink,
    openOptions: ports.openOptions,
    close: ports.close,
  };
  return { ports: trackedPorts, calls, args };
};

describe("planOrganizationSetup", () => {
  it("creates an identity-center provider for an unknown location", () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);

    expect(plan).toEqual({
      kind: "new",
      providerId: "s3-00000000",
      settings: settingsOf({
        id: "s3-00000000",
        name: "example.awsapps.com",
        kind: "s3",
        enabled: true,
        sources: ["identity-center"],
        region: "",
        bucket: "",
        key: "",
        awsDeployment: {
          kind: "identity-center",
          startUrl: location.startUrl,
          oidcRegion: location.region,
        },
        fetchIdentity: null,
        derivedFrom: null,
      }),
    });
  });

  it("does not mutate the settings it was given", () => {
    const settings = settingsOf(unrelatedEntry(1));

    const plan = planOrganizationSetup(settings, location, uuid);

    expect(settings.providers).toHaveLength(1);
    expect(plan.kind).toBe("new");
  });

  it("returns the existing enabled entry, matching regardless of method or extra sources", () => {
    const settings = settingsOf(
      identityEntry({
        sources: ["identity-center", "s3"],
        awsDeployment: {
          kind: "identity-center",
          startUrl: location.startUrl,
          oidcRegion: location.region,
          method: "portal-session",
        },
      }),
    );

    expect(planOrganizationSetup(settings, location, uuid)).toEqual({
      kind: "existing",
      providerId: "s3-org1",
      settings,
    });
  });

  it("reports a matching disabled entry as disabled", () => {
    const settings = settingsOf(identityEntry({ enabled: false }));

    expect(planOrganizationSetup(settings, location, uuid)).toEqual({
      kind: "disabled",
      providerId: "s3-org1",
    });
  });

  it("uses the enabled entry even when a disabled one comes first", () => {
    const settings = settingsOf(
      identityEntry({ id: "s3-first", enabled: false }),
      identityEntry({ id: "s3-second", enabled: true }),
    );

    expect(planOrganizationSetup(settings, location, uuid)).toEqual({
      kind: "existing",
      providerId: "s3-second",
      settings,
    });
  });

  it.each(["/", "/start"])(
    "matches a portal registered with %s after its host name",
    (rest) => {
      const startUrl =
        "https://ssoins-sanitizedportalx.portal.us-east-1.app.aws";
      const entry = identityEntry({
        awsDeployment: {
          kind: "identity-center",
          startUrl: startUrl + rest,
          oidcRegion: "us-east-1",
        },
      });
      expect(
        planOrganizationSetup(settingsOf(entry), { ...location, startUrl })
          .kind,
      ).toBe("existing");
    },
  );

  it("does not match a different region, a trailing-slash start URL or an S3-only entry", () => {
    const settings = settingsOf(
      identityEntry({
        id: "s3-other-region",
        awsDeployment: {
          kind: "identity-center",
          startUrl: location.startUrl,
          oidcRegion: "eu-west-1",
        },
      }),
      identityEntry({
        id: "s3-trailing",
        awsDeployment: {
          kind: "identity-center",
          startUrl: `${location.startUrl}/`,
          oidcRegion: location.region,
        },
      }),
      identityEntry({ id: "s3-only", sources: ["s3"] }),
    );

    expect(planOrganizationSetup(settings, location, uuid).kind).toBe("new");
  });

  it("reports full when the list is at capacity with no match", () => {
    const settings = settingsOf(
      ...Array.from({ length: MAX_PROVIDER_ENTRIES }, (_, index) =>
        unrelatedEntry(index),
      ),
    );

    expect(planOrganizationSetup(settings, location, uuid)).toEqual({
      kind: "full",
    });
  });

  it("still returns a match when the list is at capacity", () => {
    const settings = settingsOf(
      identityEntry(),
      ...Array.from({ length: MAX_PROVIDER_ENTRIES - 1 }, (_, index) =>
        unrelatedEntry(index),
      ),
    );

    expect(planOrganizationSetup(settings, location, uuid)).toEqual({
      kind: "existing",
      providerId: "s3-org1",
      settings,
    });
  });
});

describe("approveOrganizationSetup", () => {
  it("requests permissions first, saves, sends SET_SETUP, then connects", async () => {
    const settings = settingsOf();
    const plan = planOrganizationSetup(settings, location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls, args } = fakePorts({
      readProviders: vi.fn(async () => settings),
    });

    const pending = approveOrganizationSetup({ ports, location, plan, uuid });

    expect(calls).toEqual(["requestOrigins"]);
    const result = await pending;

    expect(result).toEqual({ ok: true, providerId: "s3-00000000" });
    expect(calls).toEqual([
      "requestOrigins",
      "readProviders",
      "saveProviders",
      "send",
      "connect",
    ]);
    expect(args.requestOrigins).toEqual([
      [
        ...connectPermissionOrigins(plan.settings, plan.providerId),
        organizationBucketOrigin(location),
      ],
    ]);
    expect(args.saveProviders).toEqual([plan.settings]);
    expect(args.send).toEqual([
      {
        protocolVersion: 1,
        requestId: expect.any(String),
        type: "ORGANIZATION_SET_SETUP",
        payload: { providerId: "s3-00000000", location },
      },
    ]);
    expect(args.connect).toEqual(["s3-00000000"]);
  });

  it("does not save when the fresh list already has the matching entry", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const fresh = settingsOf(identityEntry({ id: "s3-fresh" }));
    const { ports, calls, args } = fakePorts({
      readProviders: vi.fn(async () => fresh),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: true, providerId: "s3-fresh" });
    expect(calls).not.toContain("saveProviders");
    expect(args.send[0]).toMatchObject({
      payload: { providerId: "s3-fresh" },
    });
    expect(args.connect).toEqual(["s3-fresh"]);
  });

  it("saves the fresh provider list, not the list the page loaded with", async () => {
    const pageSettings = settingsOf();
    const plan = planOrganizationSetup(pageSettings, location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const fresh = settingsOf(unrelatedEntry(7));
    const { ports, args } = fakePorts({
      readProviders: vi.fn(async () => fresh),
    });

    await approveOrganizationSetup({ ports, location, plan, uuid });

    const saved = args.saveProviders[0] as ProviderIntegrationSettings;
    expect(saved.providers.map((entry) => entry.id)).toEqual([
      "loopback-7",
      "s3-00000000",
    ]);
  });

  it("asks for permission once and returns PERMISSION_DENIED when refused", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      requestOrigins: vi.fn(async () => false),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "PERMISSION_DENIED" });
    expect(calls).toEqual(["requestOrigins"]);
  });

  it("treats a rejected permission request as refused", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports } = fakePorts({
      requestOrigins: vi.fn(async () => {
        throw new Error("gesture lost");
      }),
    });

    await expect(
      approveOrganizationSetup({ ports, location, plan, uuid }),
    ).resolves.toEqual({ ok: false, code: "PERMISSION_DENIED" });
  });

  it("refuses to save when the fresh list has the match disabled", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      readProviders: vi.fn(async () =>
        settingsOf(identityEntry({ enabled: false })),
      ),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "PROVIDER_DISABLED" });
    expect(calls).not.toContain("saveProviders");
    expect(calls).not.toContain("connect");
  });

  it("returns PROVIDERS_FULL when the fresh list is full without a match", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      readProviders: vi.fn(async () =>
        settingsOf(
          ...Array.from({ length: MAX_PROVIDER_ENTRIES }, (_, index) =>
            unrelatedEntry(index),
          ),
        ),
      ),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "PROVIDERS_FULL" });
    expect(calls).not.toContain("saveProviders");
  });

  it("returns SETUP_FAILED when the provider list cannot be read", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      readProviders: vi.fn(async () => null),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect(calls).toEqual(["requestOrigins", "readProviders"]);
  });

  it("returns SAVE_FAILED without sending when saving is refused", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      saveProviders: vi.fn(async () => false),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "SAVE_FAILED" });
    expect(calls).not.toContain("send");
    expect(calls).not.toContain("connect");
  });

  it("does not connect when SET_SETUP is refused", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports, calls } = fakePorts({
      send: vi.fn(async () => ({
        protocolVersion: 1 as const,
        requestId: "refused",
        ok: false,
        code: "PROVIDER_MISSING" as const,
      })),
    });

    const result = await approveOrganizationSetup({
      ports,
      location,
      plan,
      uuid,
    });

    expect(result).toEqual({ ok: false, code: "SETUP_FAILED" });
    expect(calls).toEqual([
      "requestOrigins",
      "readProviders",
      "saveProviders",
      "send",
    ]);
  });

  it("turns a rejected port into SETUP_FAILED instead of rejecting", async () => {
    const plan = planOrganizationSetup(settingsOf(), location, uuid);
    if (plan.kind !== "new") throw new Error("expected a new plan");
    const { ports } = fakePorts({
      connect: vi.fn(async () => {
        throw new Error("connect failed");
      }),
    });

    await expect(
      approveOrganizationSetup({ ports, location, plan, uuid }),
    ).resolves.toEqual({ ok: false, code: "SETUP_FAILED" });
  });
});
