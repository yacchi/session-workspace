import { describe, expect, it, vi } from "vitest";

import {
  createManualProviderRefresh,
  manualConfigurationOf,
} from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import {
  derivedProviderEntry,
  pendingIniProviders,
} from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const A = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_s3_url = s3://example-bucket/shared/roles.ini",
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
  "",
  "[profile reader]",
  "sso_session = corp",
  "sso_account_id = 000000000000",
  "sso_role_name = SanitizedRole",
].join("\n");

const emptyParsed = { profiles: [], sections: [], diagnostics: [] };

const storedEntry = (): ProviderEntry =>
  derivedProviderEntry(
    identityCenterConnectionsOfIni(parseIni(A, "tolerant"))[0]!,
    [],
    () => "11111111-1111-4111-8111-111111111111",
  );

const storedSettings = (): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers: [storedEntry()],
});

const emptySettings = (): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers: [],
});

const harness = (settings: ProviderIntegrationSettings) => {
  const setStatus = vi.fn();
  const save = vi.fn(
    async (
      providers: ProviderEntry[],
    ): Promise<ProviderIntegrationSettings | null> => ({
      schemaVersion: 2,
      providers,
    }),
  );
  const adopt = vi.fn();
  const refresh = createManualProviderRefresh({
    settings: () => settings,
    copy: () => providerCopy("en"),
    setStatus,
    save,
    adopt,
    derivesProject: async () => true,
  });
  return { refresh, setStatus, save, adopt };
};

describe("an emptied manual configuration orphans its providers", () => {
  it.each(["", "  \n", "\t\n  \n"])(
    "treats the blank text %j as an empty configuration",
    (text) => {
      expect(manualConfigurationOf(text)).toEqual(emptyParsed);
    },
  );

  it("parses a non-blank configuration as the tolerant parser does", () => {
    expect(manualConfigurationOf(A)).toEqual(parseIni(A, "tolerant"));
  });

  it("treats a comment-only text as unparseable, not blank", () => {
    expect(manualConfigurationOf("# only a comment\n")).toBeNull();
  });

  it("treats text without any section as unparseable", () => {
    expect(manualConfigurationOf("not an ini")).toBeNull();
  });

  it("reads a text that declares sections but no profile", () => {
    const parsed = manualConfigurationOf("[sso-session corp]\n");
    expect(parsed?.profiles).toEqual([]);
    expect(parsed?.sections.map((section) => section.name)).toEqual(["corp"]);
  });

  it("orphans the stored provider when the manual configuration is blank", async () => {
    const h = harness(storedSettings());
    await h.refresh(manualConfigurationOf(""));
    expect(h.setStatus.mock.calls).toEqual([
      [providerCopy("en").providersOrphaned("1"), true],
    ]);
    expect(h.save).not.toHaveBeenCalled();
    expect(h.adopt).not.toHaveBeenCalled();
  });

  it("leaves the stored provider alone when the text is unparseable", async () => {
    const h = harness(storedSettings());
    await h.refresh(manualConfigurationOf("# only a comment\n"));
    expect(h.setStatus).not.toHaveBeenCalled();
  });

  it("keeps the stored provider while its session is still configured", async () => {
    const h = harness(storedSettings());
    await h.refresh(manualConfigurationOf(A));
    expect(h.setStatus).not.toHaveBeenCalled();
  });

  it("lists a pending provider for a configured session and none for a blank text", () => {
    expect(
      pendingIniProviders(emptySettings(), manualConfigurationOf(A)),
    ).toHaveLength(1);
    expect(
      pendingIniProviders(emptySettings(), manualConfigurationOf("  \n")),
    ).toEqual([]);
  });
});
