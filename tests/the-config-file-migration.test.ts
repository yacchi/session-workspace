import { describe, expect, it, vi } from "vitest";

import {
  migrateToConfigFile,
  requireConfigFileMigration,
} from "../src/application/config-file-migration";
import {
  createManualProviderLink,
  manualConfigurationOf,
} from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import { ChromeStorageConfigFileMigrationState } from "../src/infrastructure/config-file-migration-state";
import { organizationProviderEntry } from "../src/domain/organization-document";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { readSettingsIni } from "../src/domain/settings-ini";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const PROFILE = "[profile example]\nregion = us-east-1\n";
const START_URL =
  "https://ssoins-example000000000.portal.ap-northeast-1.app.aws";

const legacy: ProviderEntry = {
  id: "s3-legacy01",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: START_URL,
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
};
const project: ProviderEntry = {
  id: "projects",
  name: "AWS projects",
  kind: "project",
  enabled: true,
};
const loopback: ProviderEntry = {
  id: "loopback-a1b2c3d4",
  name: "local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8123/config",
};
const organization = organizationProviderEntry({
  id: "team",
  strength: "recommended",
  kind: "s3",
  name: "team",
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
});

const device = (
  settings: UiSettings,
  providers: ProviderEntry[],
  ini: string = PROFILE,
) => {
  const state = {
    ini,
    needed: true,
    marked: false,
    activates: true,
    activations: [] as string[],
    providers: {
      schemaVersion: 2,
      providers,
    } as ProviderIntegrationSettings,
  };
  const ports = {
    readIni: async () => state.ini,
    settings: { read: async () => ({ settings, malformed: false }) },
    providers: {
      read: async () => state.providers,
      save: async (next: ProviderIntegrationSettings) => {
        state.providers = next;
      },
    },
    activate: async (text: string) => {
      state.activations.push(text);
      if (!state.activates) return false;
      state.ini = text;
      return true;
    },
    state: {
      pending: async () => state.needed && !state.marked,
      settle: async () => {
        state.marked = true;
        state.needed = false;
      },
    },
  };
  return { state, ports };
};

const readBack = (text: string) =>
  readSettingsIni(parseIni(text, "tolerant", { allowNoProfiles: true }));

describe("moving what used to sync into the config file on update to 0.3.0", () => {
  it("writes the sort order, the columns, aws_projects and a legacy Provider once", async () => {
    const { state, ports } = device(
      {
        ...DEFAULT_UI_SETTINGS,
        profileOrder: "usage",
        effectiveColumns: ["profile", "uses", "account"],
      },
      [legacy, project],
    );

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "written",
      count: 4,
    });
    const written = readBack(state.ini);
    expect(written.settings).toStrictEqual({
      profileOrder: "usage",
      effectiveColumns: ["profile", "uses", "account"],
    });
    expect(written.awsProjects).toBe(true);
    expect(state.ini).toContain("[sso-session corp]");
    expect(
      state.providers.providers.find((entry) => entry.id === legacy.id),
    ).toMatchObject({ derivedFrom: "corp" });

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "skipped",
    });
    state.marked = false;
    state.needed = true;
    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "nothing-to-write",
    });
    expect(state.activations).toHaveLength(1);
  });

  it("writes no key whose value is the default", async () => {
    const { state, ports } = device(
      { ...DEFAULT_UI_SETTINGS, profileOrder: "name" },
      [{ ...project, enabled: false }],
    );

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "nothing-to-write",
    });
    expect(state.activations).toStrictEqual([]);
    expect(state.ini).toBe(PROFILE);
    expect(state.marked).toBe(true);
  });

  it("keeps a local service Provider and an organization Provider out of the config file", async () => {
    const { state, ports } = device(DEFAULT_UI_SETTINGS, [
      loopback,
      organization,
      legacy,
    ]);

    await migrateToConfigFile(ports);

    expect(state.ini).toContain("[sso-session corp]");
    expect(state.ini).not.toContain("127.0.0.1");
    expect(state.ini).not.toContain("[sso-session team]");
    expect(state.providers.providers.slice(0, 2)).toStrictEqual([
      loopback,
      organization,
    ]);
  });

  it("tries again on the next start when the config file could not be written", async () => {
    const { state, ports } = device(DEFAULT_UI_SETTINGS, [project]);
    state.activates = false;

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "not-written",
    });
    expect(state.marked).toBe(false);

    state.activates = true;
    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "written",
      count: 1,
    });
    expect(readBack(state.ini).awsProjects).toBe(true);
    expect(state.marked).toBe(true);
  });

  it("settles without a config file, so the first one pasted later decides the project Provider", async () => {
    for (const ini of ["", "  \n"]) {
      const { state, ports } = device(DEFAULT_UI_SETTINGS, [], ini);

      expect(await migrateToConfigFile(ports)).toStrictEqual({
        kind: "nothing-to-write",
      });
      expect(state.marked).toBe(true);
      expect(state.activations).toStrictEqual([]);

      const save = vi.fn(
        async (
          providers: ProviderEntry[],
        ): Promise<ProviderIntegrationSettings | null> => ({
          schemaVersion: 2,
          providers,
        }),
      );
      await createManualProviderLink({
        settings: () => state.providers,
        copy: () => providerCopy("en"),
        setStatus: vi.fn(),
        save,
        adopt: vi.fn(),
        derivesProject: async () => !(await ports.state.pending()),
      })(
        manualConfigurationOf(
          `${PROFILE}\n[sws-settings]\naws_projects = true\n`,
        ),
      );

      expect(save).toHaveBeenCalledWith([
        expect.objectContaining({ kind: "project", enabled: true }),
      ]);
    }
  });

  it("stays pending when it cannot record that it settled", async () => {
    const { state, ports } = device(DEFAULT_UI_SETTINGS, [project]);
    ports.state.settle = async () => {
      throw new Error("quota");
    };

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "not-settled",
    });
    expect(await ports.state.pending()).toBe(true);
    expect(state.activations).toHaveLength(1);
  });

  it("does nothing unless an update from before 0.3.0 asked for it", async () => {
    const { state, ports } = device(
      { ...DEFAULT_UI_SETTINGS, profileOrder: "usage" },
      [project],
    );
    state.needed = false;

    expect(await migrateToConfigFile(ports)).toStrictEqual({
      kind: "skipped",
    });
    expect(state.ini).toBe(PROFILE);
  });

  it("is asked for only by an update from before 0.3.0", async () => {
    const asked: string[] = [];
    const require = (version: string | undefined) =>
      requireConfigFileMigration(version, {
        require: async () => {
          asked.push(String(version));
        },
      });

    await require("0.2.1");
    await require("0.3.0");
    await require("0.4.0");
    await require(undefined);

    expect(asked).toStrictEqual(["0.2.1"]);
  });

  it("is pending from the update until it settles, and never on a fresh install", async () => {
    const values: Record<string, unknown> = {};
    const migration = new ChromeStorageConfigFileMigrationState({
      get: async (key) => (key in values ? { [key]: values[key] } : {}),
      set: async (items) => {
        Object.assign(values, items);
      },
      remove: async (key) => {
        delete values[key];
      },
    });

    expect(await migration.pending()).toBe(false);
    await migration.require();
    expect(await migration.pending()).toBe(true);
    await migration.settle();
    expect(await migration.pending()).toBe(false);
    await migration.require();
    expect(await migration.pending()).toBe(false);
  });
});
