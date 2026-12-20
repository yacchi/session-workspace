import { describe, expect, it } from "vitest";

import {
  filterEffectiveProfiles,
  type EffectiveProfile,
} from "../src/domain/effective-configuration";

const profile = (profileName: string, tags: string[]): EffectiveProfile => ({
  profileName,
  accountRef: "111111111111",
  roleName: "readonly",
  displayName: null,
  region: null,
  color: null,
  colorOrigin: { kind: "none" },
  priority: null,
  priorityOrigin: { kind: "none" },
  sourceProfileName: null,
  role: "switchable",
  usable: true,
  uses: 0,
  accountName: null,
  tags,
  origin: { kind: "manual", sourceIds: ["manual"] },
  reasons: [],
});

const profiles = [
  profile("alpha", ["customer-config"]),
  profile("beta", ["readonly-group"]),
  profile("gamma", []),
];

const namesFor = (query: string): string[] =>
  filterEffectiveProfiles(profiles, query).map((item) => item.profileName);

describe("the effective table's filter, searching tags", () => {
  it("returns a profile found only through its tag", () => {
    expect(namesFor("customer-config")).toEqual(["alpha"]);
  });

  it("leaves out a profile whose tags and other fields do not match", () => {
    expect(namesFor("customer-config")).not.toContain("beta");
    expect(namesFor("customer-config")).not.toContain("gamma");
  });

  it("matches a tag by a part of it and regardless of case, like the other fields", () => {
    expect(namesFor("CUSTOM")).toEqual(["alpha"]);
  });

  it("still requires every word to match, across tags and other fields", () => {
    expect(namesFor("customer-config alpha")).toEqual(["alpha"]);
    expect(namesFor("customer-config beta")).toEqual([]);
  });

  it("keeps finding profiles through the fields it always searched", () => {
    expect(namesFor("gamma")).toEqual(["gamma"]);
    expect(namesFor("111111111111")).toEqual(["alpha", "beta", "gamma"]);
  });
});

describe("the effective table's tag selection", () => {
  const tagged = [
    profile("both", ["admin", "prod"]),
    profile("admin-only", ["admin"]),
    profile("prod-only", ["prod"]),
  ];
  const selected = (query: string, tags: string[]): string[] =>
    filterEffectiveProfiles(tagged, query, tags).map(
      (item) => item.profileName,
    );

  it("keeps only profiles carrying every selected tag, as the popup does", () => {
    expect(selected("", ["admin", "prod"])).toEqual(["both"]);
    expect(selected("", ["admin"])).toEqual(["both", "admin-only"]);
  });

  it("matches a selected tag exactly, not by a part of it", () => {
    expect(selected("", ["adm"])).toEqual([]);
  });

  it("narrows together with the words typed in the search field", () => {
    expect(selected("both", ["admin"])).toEqual(["both"]);
    expect(selected("prod-only", ["admin"])).toEqual([]);
  });
});
