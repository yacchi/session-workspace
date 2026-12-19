import { describe, expect, it } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import { ChromeStorageConfigurationRepository } from "../src/infrastructure/storage-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const memoryArea = (): LocalOnlyArea => {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
  } as unknown as LocalOnlyArea;
};

const TEXT =
  "[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n";

describe("the stored active configuration without a profile", () => {
  it("reads back a manual configuration that declares only sections", async () => {
    const repository = new ChromeStorageConfigurationRepository(memoryArea());
    const service = new ConfigurationService(repository);
    expect((await service.activateManual(TEXT)).ok).toBe(true);
    expect((await repository.read())?.rawIni).toBe(TEXT);
  });

  it("reads a stored text with no section as absent", async () => {
    const area = memoryArea();
    await area.set({
      "configuration.active": {
        schemaVersion: 1,
        rawIni: "# only a comment\n",
        revision: 1,
        graph: {},
        diagnostics: [],
      },
    });
    expect(await new ChromeStorageConfigurationRepository(area).read()).toBe(
      null,
    );
  });
});
