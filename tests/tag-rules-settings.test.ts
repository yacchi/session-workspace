import { describe, expect, it } from "vitest";

import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import { syncItemFits } from "../src/domain/sync-storage";
import { MAX_PROFILE_PRIORITY } from "../src/domain/configuration";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  parseUiSettings,
  validateUiSettings,
  type TagRule,
} from "../src/domain/ui-settings";

const withRules = (tagRules: unknown) => ({ ...DEFAULT_UI_SETTINGS, tagRules });

const rule = (tag: string, listed: TagRule["listed"] = "search"): TagRule => ({
  tag,
  listed,
});

const distinctLongTags = (count: number): string[] => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789._-";
  let state = 1;
  const pick = (): string => {
    state = (state * 48271) % 2147483647;
    return alphabet[state % alphabet.length];
  };
  return Array.from(
    { length: count },
    () => `a${Array.from({ length: 31 }, pick).join("")}`,
  );
};

describe("tagRules in the UI settings", () => {
  it("defaults to no rules, and a stored record without the key is filled with none", () => {
    expect(DEFAULT_UI_SETTINGS.tagRules).toEqual([]);
    const stored: Record<string, unknown> = { ...DEFAULT_UI_SETTINGS };
    delete stored.tagRules;
    expect(parseUiSettings(stored)?.tagRules).toEqual([]);
  });

  it("accepts rules with either listing, and up to the maximum number of them", () => {
    expect(
      validateUiSettings(
        withRules([rule("admin"), rule("customer-x", "always")]),
      ),
    ).toBe(true);
    const full = distinctLongTags(MAX_TAG_RULES).map((tag) => rule(tag));
    expect(validateUiSettings(withRules(full))).toBe(true);
  });

  it("refuses more rules than the maximum", () => {
    const over = distinctLongTags(MAX_TAG_RULES + 1).map((tag) => rule(tag));
    expect(validateUiSettings(withRules(over))).toBe(false);
    expect(parseUiSettings(withRules(over))).toBeNull();
  });

  it("refuses two rules for the same tag, since the second would be silently ignored", () => {
    expect(
      validateUiSettings(
        withRules([rule("admin", "search"), rule("admin", "always")]),
      ),
    ).toBe(false);
  });

  it("refuses a tag outside the grammar, including an upper-case one", () => {
    for (const tag of [
      "Admin",
      "-admin",
      "has space",
      "",
      "a".repeat(33),
      "a,b",
    ])
      expect(validateUiSettings(withRules([rule(tag)])), tag).toBe(false);
    expect(validateUiSettings(withRules([rule("a".repeat(32))]))).toBe(true);
  });

  it("refuses a rule with an unknown listing or an extra key", () => {
    expect(
      validateUiSettings(
        withRules([{ tag: "admin", listed: "hidden" as "search" }]),
      ),
    ).toBe(false);
    expect(
      validateUiSettings(
        withRules([{ tag: "admin", listed: "search", hidden: true }]),
      ),
    ).toBe(false);
  });

  it("accepts a rule with a color, a priority, both, or neither", () => {
    expect(
      validateUiSettings(
        withRules([
          rule("admin"),
          { tag: "readonly", listed: "always", color: "#00aa00" },
          { tag: "poweruser", listed: "always", priority: -4 },
          {
            tag: "customer-config",
            listed: "search",
            color: "#aa0000",
            priority: MAX_PROFILE_PRIORITY,
          },
        ]),
      ),
    ).toBe(true);
  });

  it("refuses a color that is not a lowercase #rrggbb", () => {
    for (const color of ["#FFFFFF", "#fff", "ffffff", "#fffffff", "red", 1])
      expect(
        validateUiSettings(withRules([{ ...rule("admin"), color }])),
        String(color),
      ).toBe(false);
  });

  it("refuses a priority that is not a whole number within the sws_priority range", () => {
    for (const priority of [
      1.5,
      "3",
      MAX_PROFILE_PRIORITY + 1,
      -MAX_PROFILE_PRIORITY - 1,
      Number.NaN,
      null,
    ])
      expect(
        validateUiSettings(withRules([{ ...rule("admin"), priority }])),
        String(priority),
      ).toBe(false);
    expect(
      validateUiSettings(
        withRules([{ ...rule("admin"), priority: -MAX_PROFILE_PRIORITY }]),
      ),
    ).toBe(true);
  });

  it("keeps the current settings and 32 rules of the longest tags, each with a color and the widest priority, inside the settings.ui sync budget", async () => {
    const settings = withRules(
      distinctLongTags(MAX_TAG_RULES).map((tag, index) => ({
        ...rule(tag),
        color: `#${(0x9e3779 * (index + 1)).toString(16).slice(-6).padStart(6, "0")}`,
        priority: -MAX_PROFILE_PRIORITY + index,
      })),
    );
    expect(validateUiSettings(settings)).toBe(true);
    const payload = await new GzipTextCodec().encode(JSON.stringify(settings));
    expect(
      syncItemFits({
        key: "settings.ui",
        compressedBytes: payload.length,
        usedBytes: 0,
        currentBytes: 0,
      }).fits,
    ).toBe(true);
  });
});
