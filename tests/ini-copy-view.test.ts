import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProviderCopy } from "../src/application/provider-ui";
import {
  copyAllAsIni,
  copyProvidersAsIni,
  copyTagRulesAsIni,
  describeIniOmissions,
  describeIniS3Problems,
} from "../src/application/ini-copy-view";
import type { ProviderEntry } from "../src/domain/provider-integration";
import type { TagRule, UiSettings } from "../src/domain/ui-settings";
import { providerIniExport } from "../src/domain/provider-ini-export";
import { tagRulesIni, uiSettingsIni } from "../src/domain/settings-ini";

vi.mock("../src/domain/provider-ini-export", () => ({
  providerIniExport: vi.fn(),
}));

vi.mock("../src/domain/settings-ini", () => ({
  tagRulesIni: vi.fn(),
  uiSettingsIni: vi.fn(),
}));

const copy = {
  iniCopied: "COPIED.",
  iniCopyFailed: "FAILED.",
  iniNothingToCopy: "NOTHING.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) => `not-identity-center:${provider}:${session}`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) => `name-not-kept:${provider}:${session}`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `S3[${session}] ${problem}`,
  iniS3ProblemNames: {
    "url-invalid": "N-url-invalid",
    "profile-missing": "N-profile-missing",
  },
} as unknown as ProviderCopy;

const entries = [] as readonly ProviderEntry[];
const settings = {} as UiSettings;
const rules = [] as readonly TagRule[];

const exportResult = (
  text: string,
  omissions: { kind: string; providerName: string; sessionName: string }[] = [],
) => ({ text, omissions }) as never;

describe("INI copy view", () => {
  let write: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;

  beforeEach(() => {
    vi.mocked(providerIniExport).mockReset();
    vi.mocked(tagRulesIni).mockReset();
    vi.mocked(uiSettingsIni).mockReset();
    write = vi.fn(async () => {});
  });

  it("writes provider text and reports success without alert when nothing was omitted", async () => {
    vi.mocked(providerIniExport).mockReturnValue(
      exportResult("[sso-session a]\n"),
    );

    const outcome = await copyProvidersAsIni({
      entries,
      manual: null,
      copy,
      write,
    });

    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith("[sso-session a]\n");
    expect(outcome).toEqual({ text: "COPIED.", alert: false });
  });

  it("appends omission notes to the success text and raises the alert", async () => {
    vi.mocked(providerIniExport).mockReturnValue(
      exportResult("[sso-session a]\n", [
        { kind: "name-not-kept", providerName: "P", sessionName: "S" },
        { kind: "name-not-kept", providerName: "Q", sessionName: "T" },
      ]),
    );

    const outcome = await copyProvidersAsIni({
      entries,
      manual: null,
      copy,
      write,
    });

    expect(outcome).toEqual({
      text: "COPIED. name-not-kept:P:S name-not-kept:Q:T",
      alert: true,
    });
  });

  it("does not write empty provider text and alerts with the omission notes", async () => {
    vi.mocked(providerIniExport).mockReturnValue(
      exportResult("", [
        { kind: "not-identity-center", providerName: "P", sessionName: "" },
      ]),
    );

    const outcome = await copyProvidersAsIni({
      entries,
      manual: null,
      copy,
      write,
    });

    expect(write).not.toHaveBeenCalled();
    expect(outcome).toEqual({
      text: "NOTHING. not-identity-center:P:",
      alert: true,
    });
  });

  it("reports nothing to copy without notes as the trimmed copy text", async () => {
    vi.mocked(providerIniExport).mockReturnValue(exportResult(""));

    const outcome = await copyProvidersAsIni({
      entries,
      manual: null,
      copy,
      write,
    });

    expect(write).not.toHaveBeenCalled();
    expect(outcome).toEqual({ text: "NOTHING.", alert: true });
  });

  it("reports a rejected clipboard write as a failure even when notes exist", async () => {
    vi.mocked(providerIniExport).mockReturnValue(
      exportResult("[sso-session a]\n", [
        { kind: "name-not-kept", providerName: "P", sessionName: "S" },
      ]),
    );
    write.mockRejectedValue(new Error("denied"));

    const outcome = await copyProvidersAsIni({
      entries,
      manual: null,
      copy,
      write,
    });

    expect(outcome).toEqual({ text: "FAILED.", alert: true });
  });

  it("writes tag rules without notes and reports success without alert", async () => {
    vi.mocked(tagRulesIni).mockReturnValue("[sws-tag prod]\n");

    const outcome = await copyTagRulesAsIni({ rules, copy, write });

    expect(write).toHaveBeenCalledWith("[sws-tag prod]\n");
    expect(outcome).toEqual({ text: "COPIED.", alert: false });
    expect(providerIniExport).not.toHaveBeenCalled();
  });

  it("does not write empty tag rules text", async () => {
    vi.mocked(tagRulesIni).mockReturnValue("");

    const outcome = await copyTagRulesAsIni({ rules, copy, write });

    expect(write).not.toHaveBeenCalled();
    expect(outcome).toEqual({ text: "NOTHING.", alert: true });
  });

  it("writes provider and settings text together separated by one newline", async () => {
    vi.mocked(providerIniExport).mockReturnValue(exportResult("P"));
    vi.mocked(uiSettingsIni).mockReturnValue("S");

    await copyAllAsIni({ entries, manual: null, settings, copy, write });

    expect(write).toHaveBeenCalledWith("P\nS");
  });

  it("writes only the settings text when there are no providers", async () => {
    vi.mocked(providerIniExport).mockReturnValue(exportResult(""));
    vi.mocked(uiSettingsIni).mockReturnValue("S");

    await copyAllAsIni({ entries, manual: null, settings, copy, write });

    expect(write).toHaveBeenCalledWith("S");
  });

  it("writes only the provider text when there are no settings to write", async () => {
    vi.mocked(providerIniExport).mockReturnValue(exportResult("P"));
    vi.mocked(uiSettingsIni).mockReturnValue("");

    await copyAllAsIni({ entries, manual: null, settings, copy, write });

    expect(write).toHaveBeenCalledWith("P");
  });

  it("does not write and alerts when both providers and settings are empty", async () => {
    vi.mocked(providerIniExport).mockReturnValue(exportResult(""));
    vi.mocked(uiSettingsIni).mockReturnValue("");

    const outcome = await copyAllAsIni({
      entries,
      manual: null,
      settings,
      copy,
      write,
    });

    expect(write).not.toHaveBeenCalled();
    expect(outcome).toEqual({ text: "NOTHING.", alert: true });
  });

  it("describes S3 problems joined by one space and empty for none", () => {
    expect(
      describeIniS3Problems(copy, [
        { sessionName: "a", problem: "url-invalid" },
        { sessionName: "b", problem: "profile-missing" },
      ] as never),
    ).toBe("S3[a] N-url-invalid S3[b] N-profile-missing");
    expect(describeIniS3Problems(copy, [])).toBe("");
  });

  it("describes omissions as empty for none", () => {
    expect(describeIniOmissions(copy, [])).toBe("");
  });
});
