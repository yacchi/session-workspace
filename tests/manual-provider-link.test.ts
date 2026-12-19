import { describe, expect, it, vi } from "vitest";

import {
  appliedManualTextOf,
  createManualProviderLink,
  manualConfigurationOf,
} from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import { derivedProviderEntry } from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const INI = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_s3_url = s3://example-config-bucket/shared/roles.ini",
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
  "",
  "[profile reader]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
].join("\n");

const OTHER_IDENTITY_CENTER_INI = INI.replace(
  "https://example.awsapps.com/start",
  "https://other.awsapps.com/start",
);

const unlinkedEntry = (): ProviderEntry => ({
  ...derivedProviderEntry(
    identityCenterConnectionsOfIni(parseIni(INI, "tolerant"))[0]!,
    [],
    () => 0.5,
  ),
  derivedFrom: null,
});

const settingsWith = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({ schemaVersion: 2, providers });

const harness = (settings: ProviderIntegrationSettings | null) => {
  const setStatus = vi.fn();
  const save = vi.fn(
    async (
      providers: ProviderEntry[],
    ): Promise<ProviderIntegrationSettings | null> => settingsWith(providers),
  );
  const adopt = vi.fn();
  const link = createManualProviderLink({
    settings: () => settings,
    copy: () => providerCopy("en"),
    setStatus,
    save,
    adopt,
  });
  return { link, setStatus, save, adopt };
};

describe("a same-named provider is linked when the manual configuration loads", () => {
  it("saves the link, adopts the saved settings and reports the count", async () => {
    const { link, save, adopt, setStatus } = harness(
      settingsWith([unlinkedEntry()]),
    );

    await link(parseIni(INI, "tolerant"));

    expect(save).toHaveBeenCalledTimes(1);
    const saved = save.mock.calls[0]![0];
    expect(saved[0]).toMatchObject({ kind: "s3", derivedFrom: "corp" });
    expect(saved[0]!.id).toBe(unlinkedEntry().id);
    expect(adopt).toHaveBeenCalledWith(await save.mock.results[0]!.value);
    expect(setStatus).toHaveBeenCalledTimes(1);
    expect(setStatus).toHaveBeenCalledWith(
      providerCopy("en").providersRefreshed("1"),
    );
  });

  it("does nothing when the manual session points at another IAM Identity Center", async () => {
    const { link, save, adopt, setStatus } = harness(
      settingsWith([unlinkedEntry()]),
    );

    await link(parseIni(OTHER_IDENTITY_CENTER_INI, "tolerant"));

    expect(save).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("does nothing when the entry is already linked", async () => {
    const linked = { ...unlinkedEntry(), derivedFrom: "corp" };
    const { link, save, adopt, setStatus } = harness(settingsWith([linked]));

    await link(parseIni(INI, "tolerant"));

    expect(save).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("does nothing while the provider settings are not loaded", async () => {
    const { link, save, adopt, setStatus } = harness(null);

    await link(parseIni(INI, "tolerant"));

    expect(save).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("does nothing when the manual configuration could not be parsed", async () => {
    const { link, save, adopt, setStatus } = harness(
      settingsWith([unlinkedEntry()]),
    );

    await link(null);

    expect(save).not.toHaveBeenCalled();
    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalled();
  });

  it("neither adopts nor reports when the save is refused", async () => {
    const setStatus = vi.fn();
    const adopt = vi.fn();
    const link = createManualProviderLink({
      settings: () => settingsWith([unlinkedEntry()]),
      copy: () => providerCopy("en"),
      setStatus,
      save: async () => null,
      adopt,
    });

    await link(parseIni(INI, "tolerant"));

    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalled();
  });
});

describe("the applied manual text is the stored text only", () => {
  it("is null when nothing is stored", () => {
    expect(appliedManualTextOf(null)).toBeNull();
  });

  it("is null when the stored text is blank", () => {
    expect(appliedManualTextOf("")).toBeNull();
    expect(appliedManualTextOf("  \n")).toBeNull();
  });

  it("is the stored text unchanged when it has content", () => {
    expect(appliedManualTextOf("[profile a]\n")).toBe("[profile a]\n");
  });

  it("parses blank text into an empty configuration", () => {
    expect(manualConfigurationOf("  \n")).toEqual({
      profiles: [],
      sections: [],
      diagnostics: [],
    });
  });
});
