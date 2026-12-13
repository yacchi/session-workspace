import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { IniParseError, parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import { formatConfigurationDiagnostic } from "../src/application/provider-ui";

class MemoryRepository implements ConfigurationRepository {
  private value: ActiveConfiguration | null = null;
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.value = value;
  }
}

const recovered = (input: string) =>
  resolveConfiguration(parseIni(input, "tolerant")).diagnostics.filter(
    (item) => item.code === "CONFIG_PARSE_RECOVERED",
  );

describe("tolerant configuration parsing", () => {
  it("keeps the surrounding profiles when a middle line is garbage", async () => {
    const input = [
      "[profile base]",
      "aws_account_id = 123456789012",
      "role_name = Base",
      "this line is not a key value pair",
      "[profile child]",
      "role_arn = arn:aws:iam::123456789012:role/Child",
      "source_profile = base",
    ].join("\n");
    const parsed = parseIni(input, "tolerant");
    expect(parsed.profiles.map((p) => p.name)).toEqual(["base", "child"]);
    expect(parsed.profiles[0].values.role_name).toBe("Base");
    expect(parsed.diagnostics).toEqual([
      {
        severity: "warning",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "base",
        message: "Skipped a malformed line.",
        line: 4,
      },
    ]);
    const service = new ConfigurationService(new MemoryRepository());
    const result = await service.activateProvided(input);
    expect(result.ok).toBe(true);
    expect(result.ok && result.active.graph.profilesByName.child.usable).toBe(
      true,
    );
    expect(
      result.ok &&
        result.active.diagnostics.every((item) => item.severity !== "error"),
    ).toBe(true);
  });

  it("keeps the same input in strict mode and raises the recovery to an error", async () => {
    // Strict mode is not a different parser, only a different severity: the
    // reader typed this file and can fix line 4, so the recovery is an error
    // rather than the warning a provider's file would get. The profile above
    // the bad line survives either way.
    const input = [
      "[profile base]",
      "aws_account_id = 123456789012",
      "role_name = Base",
      "this line is not a key value pair",
    ].join("\n");
    const expected = [
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "base",
        message: "Skipped a malformed line.",
        line: 4,
      },
    ];
    const strict = parseIni(input, "strict");
    expect(strict.profiles.map((p) => p.name)).toEqual(["base"]);
    expect(strict.profiles[0].values.role_name).toBe("Base");
    expect(strict.diagnostics).toEqual(expected);
    // Strict is the default, so an unqualified parse is held to the same rule.
    expect(parseIni(input).diagnostics).toEqual(expected);
    const service = new ConfigurationService(new MemoryRepository());
    const result = await service.activateManual(input);
    expect(result.ok).toBe(true);
    expect(result.ok && result.active.diagnostics).toEqual(expected);
  });

  it("keeps the first occurrence of a duplicate key and reports the later one", () => {
    const parsed = parseIni(
      [
        "[profile base]",
        "aws_account_id = 123456789012",
        "role_name = First",
        "ROLE_NAME = Second",
      ].join("\n"),
      "tolerant",
    );
    expect(parsed.profiles[0].values.role_name).toBe("First");
    expect(parsed.diagnostics).toEqual([
      {
        severity: "warning",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "base",
        key: "role_name",
        message: "Duplicate key kept the first value.",
        line: 4,
      },
    ]);
  });

  it("merges a duplicate section into the first and reports it", () => {
    const parsed = parseIni(
      [
        "[profile A]",
        "aws_account_id = 123456789012",
        "[profile other]",
        "aws_account_id = 999999999999",
        "role_name = Other",
        "[ A ]",
        "role_name = Merged",
      ].join("\n"),
      "tolerant",
    );
    expect(parsed.profiles.map((p) => p.name)).toEqual(["A", "other"]);
    expect(parsed.profiles[0].values).toEqual({
      aws_account_id: "123456789012",
      role_name: "Merged",
    });
    expect(
      parsed.diagnostics.map((item) => ({
        message: item.message,
        line: item.line,
      })),
    ).toEqual([
      {
        message: "Duplicate section merged into the first occurrence.",
        line: 6,
      },
    ]);
  });

  it("skips content before the first section header and a malformed header's contents", () => {
    const parsed = parseIni(
      [
        "stray = value",
        "another stray line",
        "[profile unterminated",
        "aws_account_id = 999999999999",
        "[profile good]",
        "aws_account_id = 123456789012",
        "role_name = Good",
      ].join("\n"),
      "tolerant",
    );
    expect(parsed.profiles.map((p) => p.name)).toEqual(["good"]);
    expect(
      parsed.diagnostics.map((item) => ({
        message: item.message,
        line: item.line,
      })),
    ).toEqual([
      { message: "Skipped content before the first section header.", line: 1 },
      {
        message: "Skipped a malformed section header and its contents.",
        line: 3,
      },
    ]);
  });

  it("still fails when the whole file is garbage", async () => {
    const input = "garbage\n???\nnot a config at all\n";
    expect(() => parseIni(input, "tolerant")).toThrow(IniParseError);
    const service = new ConfigurationService(new MemoryRepository());
    const result = await service.activateProvided(input);
    expect(result.ok).toBe(false);
    expect(
      !result.ok &&
        result.diagnostics.some((item) => item.code === "CONFIG_PARSE_FAILED"),
    ).toBe(true);
  });

  it("parses a clean AWS CLI SSO config identically in both modes", () => {
    const input = [
      "[sso-session example]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = ap-northeast-1",
      "",
      "[profile default]",
      "sso_session = example",
      "sso_account_id = 210987654321",
      "",
      "[profile team-admin]",
      "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
      "source_profile = default",
      "",
    ].join("\n");
    expect(parseIni(input, "tolerant")).toEqual(parseIni(input, "strict"));
    expect(recovered(input)).toEqual([]);
  });

  it("renders a recovery diagnostic on the options-page diagnostics list", () => {
    const [item] = recovered(
      ["[profile base]", "aws_account_id = 123456789012", "junk"].join("\n"),
    );
    // The line number is no longer spelled into the message, so the formatted
    // string no longer carries it — it is on the diagnostic, where the page
    // reads it from.
    expect(item.line).toBe(3);
    expect(formatConfigurationDiagnostic("en", item)).toBe(
      "warning: CONFIG_PARSE_RECOVERED: base: Skipped a malformed line.",
    );
  });
});
