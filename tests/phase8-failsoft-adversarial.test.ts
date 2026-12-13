import { describe, expect, it } from "vitest";
import { parseIni, IniParseError } from "../src/domain/ini";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";

class MemoryRepository implements ConfigurationRepository {
  private value: ActiveConfiguration | null = null;
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.value = value;
  }
}

describe("phase8 fail-soft adversarial", () => {
  it("activates valid profiles around a garbage line on both paths; the manual one is told as an error", async () => {
    // BOTH paths keep the file. What separates them is who is being told: the
    // provider's file is not the reader's to fix, so the recovery is a warning;
    // the manual one they typed, so the same recovery is an error they should
    // act on. Losing the other two profiles over the third line was never the
    // difference.
    const input = [
      "[profile base]",
      "aws_account_id = 123456789012",
      "role_name = Base",
      "this line has no equals sign at all",
      "[profile child]",
      "role_arn = arn:aws:iam::123456789012:role/Child",
      "source_profile = base",
    ].join("\n");

    const providerService = new ConfigurationService(new MemoryRepository());
    const providerResult = await providerService.activateProvided(input);
    expect(providerResult.ok).toBe(true);
    if (providerResult.ok) {
      const names = Object.keys(providerResult.active.graph.profilesByName);
      expect(names.sort()).toEqual(["base", "child"]);
      expect(
        providerResult.active.graph.profilesByName.base.roleName,
      ).toBeTruthy();
      expect(providerResult.active.diagnostics).toContainEqual({
        severity: "warning",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "base",
        message: "Skipped a malformed line.",
        line: 4,
      });
    }

    const manualService = new ConfigurationService(new MemoryRepository());
    const manualResult = await manualService.activateManual(input);
    expect(manualResult.ok).toBe(true);
    if (manualResult.ok) {
      const names = Object.keys(manualResult.active.graph.profilesByName);
      expect(names.sort()).toEqual(["base", "child"]);
      expect(manualResult.active.diagnostics).toContainEqual({
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "base",
        message: "Skipped a malformed line.",
        line: 4,
      });
    }
  });

  it("recovers from an unterminated section header, keeping later valid sections", () => {
    const input = [
      "[profile broken",
      "role_name = ShouldBeDropped",
      "[profile good]",
      "aws_account_id = 123456789012",
      "role_name = Good",
    ].join("\n");
    const parsed = parseIni(input, "tolerant");
    expect(parsed.profiles.map((p) => p.name)).toEqual(["good"]);
    expect(parsed.profiles[0].values.role_name).toBe("Good");
    expect(
      parsed.diagnostics.some((d) => d.code === "CONFIG_PARSE_RECOVERED"),
    ).toBe(true);
    // Strict mode recovers the same way and reports it as an error, so the
    // header is never silently accepted as if it were valid — the reader who
    // typed it is told which line it was.
    const strict = parseIni(input, "strict");
    expect(strict.profiles.map((p) => p.name)).toEqual(["good"]);
    expect(strict.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        message: "Skipped a malformed section header and its contents.",
        line: 1,
      },
    ]);
  });

  it("skips a key line with no '=' between two good keys without losing either", () => {
    const input = [
      "[profile p]",
      "aws_account_id = 123456789012",
      "not_a_key_value_line_at_all",
      "role_name = P",
    ].join("\n");
    const parsed = parseIni(input, "tolerant");
    expect(parsed.profiles).toHaveLength(1);
    expect(parsed.profiles[0].values.aws_account_id).toBe("123456789012");
    expect(parsed.profiles[0].values.role_name).toBe("P");
    const recovered = parsed.diagnostics.filter(
      (d) => d.code === "CONFIG_PARSE_RECOVERED",
    );
    expect(recovered.length).toBeGreaterThan(0);
    // The same line survives strict mode too, and the defect is reported as an
    // error rather than costing the two keys around it.
    const strict = parseIni(input, "strict");
    expect(strict.profiles[0].values.aws_account_id).toBe("123456789012");
    expect(strict.profiles[0].values.role_name).toBe("P");
    expect(strict.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "p",
        message: "Skipped a malformed line.",
        line: 3,
      },
    ]);
  });

  it("keeps the first value when a duplicate section conflicts with the first (AWS CLI semantics)", () => {
    const input = [
      "[profile dup]",
      "aws_account_id = 111111111111",
      "role_name = First",
      "[profile dup]",
      "aws_account_id = 222222222222",
      "role_name = Second",
    ].join("\n");
    const parsed = parseIni(input, "tolerant");
    expect(parsed.profiles).toHaveLength(1);
    // First occurrence wins, matching AWS CLI's own duplicate-section/key rule.
    expect(parsed.profiles[0].values.aws_account_id).toBe("111111111111");
    expect(parsed.profiles[0].values.role_name).toBe("First");
    expect(
      parsed.diagnostics.some((d) => d.code === "CONFIG_PARSE_RECOVERED"),
    ).toBe(true);
  });

  it("resolves the good profiles in a 5000-line file with garbage on every 10th line", () => {
    // Build content lines first (headers + keys), then interleave a garbage
    // line at every 10th position of the final file.
    const content: string[] = [];
    const expectedProfiles: string[] = [];
    let profileIndex = 0;
    while (content.length < 4500) {
      const name = "p" + profileIndex;
      expectedProfiles.push(name);
      content.push("[profile " + name + "]");
      content.push("aws_account_id = 100000000000");
      content.push("role_name = R" + profileIndex);
      profileIndex += 1;
    }
    const lines: string[] = [];
    let contentCursor = 0;
    while (lines.length < 5000) {
      if ((lines.length + 1) % 10 === 0) {
        lines.push("this is garbage with no equals sign " + lines.length);
      } else {
        lines.push(content[contentCursor]);
        contentCursor += 1;
      }
    }
    const input = lines.join("\n");
    expect(input.split("\n").length).toBe(5000);
    const parsed = parseIni(input, "tolerant");
    expect(parsed.profiles.length).toBeGreaterThan(0);
    for (const name of expectedProfiles.slice(0, parsed.profiles.length)) {
      const found = parsed.profiles.find((p) => p.name === name);
      expect(found).toBeDefined();
    }
    for (const p of parsed.profiles) {
      expect(p.values.aws_account_id).toBe("100000000000");
    }
    // Diagnostics are capped, but at least one recovery must be reported —
    // tolerant mode must never swallow a problem silently.
    expect(
      parsed.diagnostics.some((d) => d.code === "CONFIG_PARSE_RECOVERED"),
    ).toBe(true);
  });

  it("throws even in tolerant mode on a file that is only comments and blank lines (no usable profiles)", () => {
    const input = [
      "# just a comment",
      "; another comment style",
      "",
      "   ",
      "# nothing else here",
    ].join("\n");
    expect(() => parseIni(input, "tolerant")).toThrow(IniParseError);
    expect(() => parseIni(input, "strict")).toThrow(IniParseError);
  });

  it("does not drop a profile that a malformed line did not force it to drop", () => {
    // A garbage line inside profile A must not cause profile B (unrelated) to
    // be dropped, nor cause A's other valid keys to be dropped.
    const input = [
      "[profile a]",
      "aws_account_id = 123456789012",
      "garbage-line-no-equals",
      "role_name = A",
      "region = us-east-1",
      "[profile b]",
      "aws_account_id = 210987654321",
      "role_name = B",
    ].join("\n");
    const parsed = parseIni(input, "tolerant");
    const a = parsed.profiles.find((p) => p.name === "a");
    const b = parsed.profiles.find((p) => p.name === "b");
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a?.values.aws_account_id).toBe("123456789012");
    expect(a?.values.role_name).toBe("A");
    expect(a?.values.region).toBe("us-east-1");
    expect(b?.values.role_name).toBe("B");
  });
});
