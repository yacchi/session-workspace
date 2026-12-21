import { describe, expect, it, vi } from "vitest";

import { createManualProviderRefresh } from "../src/application/manual-provider-refresh";
import { providerCopy } from "../src/application/provider-ui";
import { derivedProviderEntry } from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const ini = (url: string): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    `sws_s3_url = ${url}`,
    "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
  ].join("\n");

const A = ini(
  "s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
);
const B = ini("s3://example-config-bucket/shared/roles.ini");
const BAD = ini("not-an-s3-address");
const W =
  "[sso-session corp]: sws_s3_url is not an S3 URL (s3://bucket/key). Its provider does not read S3 until this is fixed.";

const parse = (text: string) => parseIni(text, "tolerant");

const emptySettings = (): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers: [],
});

const harness = (initial: ProviderIntegrationSettings | null) => {
  let settings = initial;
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
  return {
    refresh,
    setStatus,
    save,
    adopt,
    setSettings: (next: ProviderIntegrationSettings | null) => {
      settings = next;
    },
  };
};

describe("re-enabling a fixed manual setting clears its warning", () => {
  it("clears a warning once the INI is fixed", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(BAD));
    await h.refresh(parse(A));
    expect(h.setStatus.mock.calls).toEqual([[W, true], [""]]);
  });

  it("clears the warning only once across later valid refreshes", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(BAD));
    await h.refresh(parse(A));
    await h.refresh(parse(A));
    expect(h.setStatus.mock.calls).toEqual([[W, true], [""]]);
  });

  it("keeps the warning while the INI is still invalid", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(BAD));
    await h.refresh(parse(BAD));
    expect(h.setStatus.mock.calls).toEqual([
      [W, true],
      [W, true],
    ]);
  });

  it("does not touch the status when no warning was shown", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(A));
    await h.refresh(parse(A));
    expect(h.setStatus).not.toHaveBeenCalled();
  });

  it("clears the warning when the INI cannot be parsed afterwards", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(BAD));
    await h.refresh(null);
    expect(h.setStatus.mock.calls).toEqual([[W, true], [""]]);
  });

  it("clears the warning when no settings are loaded", async () => {
    const h = harness(emptySettings());
    await h.refresh(parse(BAD));
    h.setSettings(null);
    await h.refresh(parse(A));
    expect(h.setStatus.mock.calls).toEqual([[W, true], [""]]);
  });

  it("makes no status call for a missing parse when no warning was shown", async () => {
    const h = harness(emptySettings());
    await h.refresh(null);
    expect(h.setStatus).not.toHaveBeenCalled();
  });

  describe("with a stored provider derived from the session", () => {
    const storedEntry = (): ProviderEntry =>
      derivedProviderEntry(
        identityCenterConnectionsOfIni(parse(A))[0]!,
        [],
        () => "11111111-1111-4111-8111-111111111111",
      );
    const storedSettings = (): ProviderIntegrationSettings => ({
      schemaVersion: 2,
      providers: [storedEntry()],
    });

    it("clears the warning and reports the refresh when the INI is fixed to a new key", async () => {
      const h = harness(storedSettings());
      await h.refresh(parse(BAD));
      await h.refresh(parse(B));
      expect(h.setStatus.mock.calls).toEqual([
        [W, true],
        [""],
        [providerCopy("en").providersRefreshed("1")],
      ]);
      expect(h.save).toHaveBeenCalledTimes(1);
      expect(h.save.mock.calls[0]![0][0]).toMatchObject({
        key: "shared/roles.ini",
      });
      expect(h.adopt).toHaveBeenCalledTimes(1);
      expect(h.adopt).toHaveBeenCalledWith(await h.save.mock.results[0]!.value);
    });

    it("keeps the new warning and does not report a refresh when another session is invalid", async () => {
      const other = [
        "[sso-session other]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sws_s3_url = not-an-s3-address",
        "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
        "",
        "[profile other]",
        "sso_session = other",
        "sso_account_id = 210987654321",
        "sso_role_name = ExampleReader",
      ].join("\n");
      const h = harness(storedSettings());
      await h.refresh(parse(`${B}\n\n${other}`));
      expect(h.setStatus.mock.calls[0]).toEqual([
        expect.stringContaining("[sso-session other]"),
        true,
      ]);
      expect(h.setStatus).not.toHaveBeenCalledWith(
        providerCopy("en").providersRefreshed("1"),
      );
      expect(h.save).toHaveBeenCalledTimes(1);
      expect(h.adopt).toHaveBeenCalledTimes(1);
    });

    it("does not adopt settings when the save is refused", async () => {
      const h = harness(storedSettings());
      h.save.mockResolvedValueOnce(null);
      await h.refresh(parse(BAD));
      await h.refresh(parse(B));
      expect(h.setStatus.mock.calls).toEqual([[W, true], [""]]);
      expect(h.adopt).not.toHaveBeenCalled();
    });
  });
});
