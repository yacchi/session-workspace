import { describe, expect, it } from "vitest";

import {
  EFFECTIVE_COLUMNS,
  isEffectiveColumn,
  sortEffectiveProfiles,
  type EffectiveProfile,
} from "../src/domain/effective-configuration";

const profile = (
  overrides: Partial<EffectiveProfile> & { profileName: string },
): EffectiveProfile => ({
  accountRef: "111111111111",
  roleName: "Admin",
  displayName: null,
  region: null,
  color: null,
  colorOrigin: { kind: "none" },
  priority: null,
  priorityOrigin: { kind: "none" },
  sourceProfileName: null,
  role: "switchable",
  usable: true,
  arwAutoRenew: false,
  uses: 0,
  tags: [],
  accountName: null,
  origin: { kind: "derived", sourceIds: [] },
  reasons: [],
  ...overrides,
});

const names = (profiles: readonly EffectiveProfile[]): string[] =>
  profiles.map((item) => item.profileName);

describe("Ordering the effective configuration by any column", () => {
  const rows = [
    profile({
      profileName: "charlie",
      origin: { kind: "provider", sourceIds: ["alpha-provider"] },
      usable: false,
    }),
    profile({
      profileName: "alpha",
      origin: { kind: "provider", sourceIds: ["zulu-provider"] },
      role: "base",
      usable: false,
    }),
    profile({
      profileName: "bravo",
      accountRef: "999999999999",
      arwAutoRenew: true,
    }),
  ];

  // Unnamed accounts sort LAST. The column is read to see which name each
  // account got, and a blank is the absence of an answer rather than an
  // answer — so it does not lead the list somebody opened to find answers.
  it("sorts the accounts that have no name to the end", () => {
    const unsorted = [
      profile({ profileName: "beta", accountName: null }),
      profile({ profileName: "alpha", accountName: "Zeta" }),
    ];

    expect(names(sortEffectiveProfiles(unsorted, "account", "asc"))).toEqual([
      "alpha",
      "beta",
    ]);
  });

  it("names its columns once, so a header cannot sort by something that is not one", () => {
    expect([...EFFECTIVE_COLUMNS]).toEqual([
      "profile",
      // The line a profile is named by, and the field a script is most
      // often written to change. It used to be a second line inside the profile
      // cell, where it read as part of the profile name.
      "display",
      "target",
      // What the account is called, beside the account it names: a reader
      // scanning for "which account is this" reads the two together. It is
      // also the one value a script writes that has no other way of
      // being seen — the tab group it names appears in the browser's own
      // chrome, so a wrong one is noticed on the tab strip rather than here.
      "account",
      "color",
      "tags",
      "origin",
      // Whether the session renews itself: a value the configuration carries,
      // so it sits with the origin rather than with the resolution's verdict.
      "renew",
      "uses",
      "usable",
    ]);
    expect(isEffectiveColumn("origin")).toBe(true);
    for (const refused of ["reasons", "", null])
      expect(isEffectiveColumn(refused)).toBe(false);
  });

  it("groups by where a profile came from, and by whether it can be used", () => {
    expect(names(sortEffectiveProfiles(rows, "origin", "asc"))).toEqual([
      // alpha-provider, then the unattributed one, then zulu-provider.
      "charlie",
      "bravo",
      "alpha",
    ]);
    // Usable first, then bases, then what is broken — the order the reader
    // thinks in, not the alphabet.
    expect(names(sortEffectiveProfiles(rows, "usable", "asc"))).toEqual([
      "bravo",
      "alpha",
      "charlie",
    ]);
    // The ones that renew themselves first: that is the question this column is
    // read to answer, and in a configuration whose script never writes
    // the key it is the shorter half — sometimes the empty one.
    expect(names(sortEffectiveProfiles(rows, "renew", "asc"))).toEqual([
      "bravo",
      "alpha",
      "charlie",
    ]);
  });

  it("sorts uses by count, numerically, and breaks ties by name", () => {
    const counted = [
      profile({ profileName: "ten", uses: 10 }),
      profile({ profileName: "nine-b", uses: 9 }),
      profile({ profileName: "zero", uses: 0 }),
      profile({ profileName: "nine-a", uses: 9 }),
      profile({ profileName: "two", uses: 2 }),
    ];

    expect(names(sortEffectiveProfiles(counted, "uses", "asc"))).toEqual([
      "zero",
      "two",
      "nine-a",
      "nine-b",
      "ten",
    ]);
    expect(names(sortEffectiveProfiles(counted, "uses", "desc"))).toEqual([
      "ten",
      "nine-b",
      "nine-a",
      "two",
      "zero",
    ]);
  });

  it("is total, so descending is exactly the reverse of ascending", () => {
    for (const column of EFFECTIVE_COLUMNS) {
      const ascending = names(sortEffectiveProfiles(rows, column, "asc"));
      const descending = names(sortEffectiveProfiles(rows, column, "desc"));
      expect(descending, `column "${column}"`).toEqual(
        [...ascending].reverse(),
      );
    }
  });

  it("does not depend on the order it was given", () => {
    for (const column of EFFECTIVE_COLUMNS)
      expect(
        names(sortEffectiveProfiles([...rows].reverse(), column, "asc")),
        `column "${column}"`,
      ).toEqual(names(sortEffectiveProfiles(rows, column, "asc")));
  });

  it("leaves the caller's array alone", () => {
    const given = [...rows];
    sortEffectiveProfiles(given, "usable", "desc");
    expect(names(given)).toEqual(["charlie", "alpha", "bravo"]);
  });
});
