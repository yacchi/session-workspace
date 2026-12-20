import { describe, expect, it } from "vitest";

import { migrateToConfigFile } from "../src/application/config-file-migration";
import { parseIni } from "../src/domain/ini";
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
    marked: false,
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
      state.ini = text;
      return true;
    },
    mark: {
      read: async () => state.marked,
      write: async () => {
        state.marked = true;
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

    expect(await migrateToConfigFile("0.2.1", ports)).toStrictEqual({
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

    expect(await migrateToConfigFile("0.2.1", ports)).toStrictEqual({
      kind: "skipped",
    });
    state.marked = false;
    expect(await migrateToConfigFile("0.2.1", ports)).toStrictEqual({
      kind: "nothing-to-write",
    });
    expect(state.activations).toHaveLength(1);
  });

  it("writes no key whose value is the default", async () => {
    const { state, ports } = device(
      { ...DEFAULT_UI_SETTINGS, profileOrder: "name" },
      [{ ...project, enabled: false }],
    );

    expect(await migrateToConfigFile("0.2.1", ports)).toStrictEqual({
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

    await migrateToConfigFile("0.2.1", ports);

    expect(state.ini).toContain("[sso-session corp]");
    expect(state.ini).not.toContain("127.0.0.1");
    expect(state.ini).not.toContain("[sso-session team]");
    expect(state.providers.providers.slice(0, 2)).toStrictEqual([
      loopback,
      organization,
    ]);
  });

  it("does nothing when updating from 0.3.0 or later", async () => {
    const { state, ports } = device(
      { ...DEFAULT_UI_SETTINGS, profileOrder: "usage" },
      [project],
    );

    expect(await migrateToConfigFile("0.3.0", ports)).toStrictEqual({
      kind: "skipped",
    });
    expect(state.ini).toBe(PROFILE);
  });
});
