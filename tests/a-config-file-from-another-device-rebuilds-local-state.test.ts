import { describe, expect, it } from "vitest";

import { rebuildFromManualIni } from "../src/application/manual-ini-rebuild";
import { EMPTY_ORGANIZATION_RECORD } from "../src/domain/organization-record";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const ARRIVED = [
  "[profile example]",
  "region = us-east-1",
  "",
  "[sws-settings]",
  "profile_order = usage",
  "effective_columns = profile,uses",
  "aws_projects = true",
  "",
].join("\n");

const portsOf = () => {
  let settings: UiSettings = structuredClone(DEFAULT_UI_SETTINGS);
  let providers: ProviderIntegrationSettings =
    defaultProviderIntegrationSettings();
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: {
      locks: {
        request: async (_name: string, run: () => Promise<unknown>) => run(),
      },
    },
  });
  return {
    ports: {
      settings: {
        read: async () => ({ settings }),
        write: async (next: UiSettings) => {
          settings = next;
        },
      },
      organization: async () => EMPTY_ORGANIZATION_RECORD,
      providers: {
        read: async () => providers,
        save: async (next: ProviderIntegrationSettings) => {
          providers = next;
        },
      },
    },
    settings: () => settings,
    providers: () => providers,
  };
};

describe("a config file that arrived from another device", () => {
  it("rebuilds the display settings and the project Provider on this one", async () => {
    const device = portsOf();

    await rebuildFromManualIni(device.ports, ARRIVED);

    expect(device.settings().profileOrder).toBe("usage");
    expect(device.settings().effectiveColumns).toStrictEqual([
      "profile",
      "uses",
    ]);
    expect(device.providers().providers.map((entry) => entry.id)).toStrictEqual(
      ["projects"],
    );
  });
});
