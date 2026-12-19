import { describe, expect, it } from "vitest";
import { isIdentitySlotKey } from "../src/domain/session";

describe("isIdentitySlotKey", () => {
  it.each([
    "console.aws.amazon.com|~single",
    "console.aws.amazon.com|abc-123",
    "CONSOLE.AWS.AMAZON.COM|ABC",
  ])("accepts %s", (value) => {
    expect(isIdentitySlotKey(value)).toBe(true);
  });

  it.each([
    "console.aws.amazon.com|",
    "console.aws.amazon.com|a_b",
    "console.aws.amazon.com|a\nb",
    "consoleXaws.amazon.com|abc",
    "xconsole.aws.amazon.com|abc",
    "console.aws.amazon.com.evil.test|abc",
    `console.aws.amazon.com|${"a".repeat(254)}`,
    42,
    null,
  ])("rejects %s", (value) => {
    expect(isIdentitySlotKey(value)).toBe(false);
  });
});
