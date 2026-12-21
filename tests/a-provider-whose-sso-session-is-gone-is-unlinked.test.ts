import { describe, expect, it, vi } from "vitest";

import {
  createManualProviderRefresh,
  manualConfigurationOf,
} from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import {
  derivedProviderEntry,
  refreshDerivedProviders,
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

const WITHOUT_CORP = ["[profile other]", "region = us-east-1"].join("\n");

const BAD_CORP = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = nowhere",
  "",
  "[profile reader]",
  "sso_session = corp",
  "sso_account_id = 000000000000",
  "sso_role_name = SanitizedRole",
].join("\n");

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

describe("refreshDerivedProviders unlinks a provider whose sso-session is gone", () => {
  it("unlinks the provider and keeps every other field", () => {
    const before = storedEntry();
    const result = refreshDerivedProviders(
      storedSettings(),
      parseIni(WITHOUT_CORP, "tolerant"),
      true,
    );
    expect(result.unlinked).toEqual([before.id]);
    expect(result.orphaned).toEqual([]);
    expect(result.updated).toEqual([]);
    expect(result.settings.providers).toStrictEqual([
      { ...before, derivedFrom: null },
    ]);
  });

  it("keeps the provider orphaned when unlinking is not requested", () => {
    const before = storedEntry();
    const result = refreshDerivedProviders(
      storedSettings(),
      parseIni(WITHOUT_CORP, "tolerant"),
    );
    expect(result.unlinked).toEqual([]);
    expect(result.orphaned).toEqual([before.id]);
    expect(result.settings.providers).toStrictEqual([before]);
  });

  it("leaves a session that exists but is not usable orphaned", () => {
    const before = storedEntry();
    const result = refreshDerivedProviders(
      storedSettings(),
      parseIni(BAD_CORP, "tolerant"),
      true,
    );
    expect(result.orphaned).toEqual([before.id]);
    expect(result.unlinked).toEqual([]);
    expect(result.settings.providers).toStrictEqual([before]);
  });

  it("never unlinks when the text is unknown", () => {
    const before = storedEntry();
    const result = refreshDerivedProviders(storedSettings(), null, true);
    expect(result.orphaned).toEqual([before.id]);
    expect(result.unlinked).toEqual([]);
    expect(result.settings.providers).toStrictEqual([before]);
  });

  it("does not touch a provider whose session is present", () => {
    const result = refreshDerivedProviders(
      storedSettings(),
      parseIni(A, "tolerant"),
      true,
    );
    expect(result.unlinked).toEqual([]);
    expect(result.orphaned).toEqual([]);
  });
});

describe("createManualProviderRefresh unlinks missing sessions when enabled", () => {
  it("saves the unlinked provider and reports it as a status", async () => {
    const { refresh, setStatus, save, adopt } = harness(storedSettings());
    await refresh(manualConfigurationOf(WITHOUT_CORP), true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith([
      { ...storedEntry(), derivedFrom: null },
    ]);
    expect(adopt).toHaveBeenCalled();
    expect(setStatus.mock.calls).toEqual([
      [providerCopy("en").providersUnlinked("1")],
    ]);
  });

  it("reports linked providers as orphaned when the text is blank and disabled", async () => {
    const { refresh, setStatus, save } = harness(storedSettings());
    await refresh(manualConfigurationOf(""), false);
    expect(save).not.toHaveBeenCalled();
    expect(setStatus.mock.calls).toEqual([
      [providerCopy("en").providersOrphaned("1"), true],
    ]);
  });

  it("treats an omitted enabled flag as disabled", async () => {
    const { refresh, setStatus, save } = harness(storedSettings());
    await refresh(manualConfigurationOf(WITHOUT_CORP));
    expect(save).not.toHaveBeenCalled();
    expect(setStatus.mock.calls).toEqual([
      [providerCopy("en").providersOrphaned("1"), true],
    ]);
  });

  it("reports a refresh and an unlink together as one status", async () => {
    const before = storedEntry();
    const moved = parseIni(
      A.replace("sso_region = us-east-1", "sso_region = us-west-2"),
      "tolerant",
    );
    const gone = { ...before, id: "gone-provider", derivedFrom: "gone" };
    const settings: ProviderIntegrationSettings = {
      schemaVersion: 2,
      providers: [before, gone as ProviderEntry],
    };
    const { refresh, setStatus, save } = harness(settings);
    await refresh(moved, true);
    expect(save).toHaveBeenCalledTimes(1);
    const providers = save.mock.calls[0]![0];
    expect(providers[0]).toMatchObject({ id: before.id, derivedFrom: "corp" });
    expect(providers[1]).toMatchObject({
      id: "gone-provider",
      derivedFrom: null,
    });
    expect(setStatus.mock.calls).toEqual([
      [
        `${providerCopy("en").providersRefreshed("1")} ${providerCopy("en").providersUnlinked("1")}`,
      ],
    ]);
  });

  it("shows the orphan warning and no success status when another provider is orphaned", async () => {
    const before = storedEntry();
    const gone = { ...before, id: "gone-provider", derivedFrom: "gone" };
    const settings: ProviderIntegrationSettings = {
      schemaVersion: 2,
      providers: [gone as ProviderEntry, { ...before, id: "other" }],
    };
    const { refresh, setStatus, save } = harness(settings);
    await refresh(manualConfigurationOf(BAD_CORP), true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toMatchObject([
      { id: "gone-provider", derivedFrom: null },
      { id: "other", derivedFrom: "corp" },
    ]);
    expect(setStatus.mock.calls).toEqual([
      [providerCopy("en").providersOrphaned("1"), true],
    ]);
  });

  it("does not report the unlink when the save fails", async () => {
    const { refresh, setStatus, save, adopt } = harness(storedSettings());
    save.mockResolvedValueOnce(null);
    await refresh(manualConfigurationOf(WITHOUT_CORP), true);
    expect(adopt).not.toHaveBeenCalled();
    expect(setStatus).not.toHaveBeenCalledWith(
      providerCopy("en").providersUnlinked("1"),
    );
  });
});
