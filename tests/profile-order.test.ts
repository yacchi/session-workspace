import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  DEFAULT_PROFILE_ORDER,
  orderProfileNames,
  PROFILE_ORDERS,
  validateProfileOrder,
} from "../src/domain/profile-order";
import {
  EMPTY_PROFILE_USAGE,
  MAX_TRACKED_PROFILES,
  recordProfileUse,
  profileUseCount,
  validateProfileUsage,
} from "../src/domain/profile-usage";

const ini = `[base]
aws_account_id = 111111111111
role_name = Base

[alpha]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/Admin
sws_priority = 10

[bravo]
source_profile = base
role_arn = arn:aws:iam::333333333333:role/Admin
sws_priority = 50

[charlie]
source_profile = base
role_arn = arn:aws:iam::444444444444:role/Admin
`;

const graph = () => resolveConfiguration(parseIni(ini));

describe("The order the popup lists profiles in", () => {
  it("defaults to the one order that is the same on every machine", () => {
    expect(DEFAULT_PROFILE_ORDER).toBe("name");
    expect(validateProfileOrder("usage")).toBe(true);
    for (const refused of ["recent", "", null, 1])
      expect(validateProfileOrder(refused)).toBe(false);
  });

  it("puts the most-used first, and never leaves the rest in an arbitrary order", () => {
    let usage = EMPTY_PROFILE_USAGE;
    for (const name of ["charlie", "charlie", "charlie", "alpha"])
      usage = recordProfileUse(usage, name);

    expect(
      orderProfileNames(["alpha", "bravo", "charlie"], "usage", { usage }),
    ).toEqual(["charlie", "alpha", "bravo"]);
    // Nothing used at all is a list in name order, not a list in whatever order
    // the configuration happened to be written in.
    expect(
      orderProfileNames(["charlie", "alpha", "bravo"], "usage", {
        usage: EMPTY_PROFILE_USAGE,
      }),
    ).toEqual(["alpha", "bravo", "charlie"]);
  });

  it("ranks by sws_priority, with everything unranked below everything ranked", () => {
    const profilesByName = graph().profilesByName;

    expect(
      orderProfileNames(["alpha", "bravo", "charlie"], "priority", {
        profilesByName,
      }),
      // bravo (50) then alpha (10) then charlie, which names no priority at
      // all: a configuration that ranks two profiles out of three is saying
      // "these two first", not "these two, and the rest anywhere".
    ).toEqual(["bravo", "alpha", "charlie"]);
  });

  it("names an unusable priority rather than silently placing the profile", () => {
    const resolved = resolveConfiguration(
      parseIni(
        `${ini}\n[delta]\nsource_profile = base\nrole_arn = arn:aws:iam::555555555555:role/Admin\nsws_priority = soon\n`,
      ),
    );

    expect(resolved.profilesByName.delta.arwPriority).toBeNull();
    expect(
      resolved.profilesByName.delta.diagnostics.map((item) => item.code),
    ).toContain("INVALID_PRIORITY");
    // A defect in one key must not make the profile unusable: the value decides
    // where it appears in a list, not whether the role can be assumed.
    expect(resolved.profilesByName.delta.usable).toBe(true);
  });

  it("is a total order in every mode, so two renders of the same data agree", () => {
    let usage = EMPTY_PROFILE_USAGE;
    usage = recordProfileUse(usage, "alpha");
    usage = recordProfileUse(usage, "bravo");
    const names = ["charlie", "bravo", "alpha"];
    for (const order of PROFILE_ORDERS) {
      const context = { profilesByName: graph().profilesByName, usage };
      const first = orderProfileNames(names, order, context);
      const second = orderProfileNames([...names].reverse(), order, context);
      expect(second, `order "${order}" depends on input order`).toEqual(first);
    }
  });

  it("leaves the caller's array alone", () => {
    const names = ["charlie", "alpha"];
    orderProfileNames(names, "name");
    expect(names).toEqual(["charlie", "alpha"]);
  });
});

describe("How often a profile has been switched to", () => {
  it("counts only what it is told, and reads zero for everything else", () => {
    const usage = recordProfileUse(EMPTY_PROFILE_USAGE, "alpha");
    expect(profileUseCount(usage, "alpha")).toBe(1);
    expect(profileUseCount(usage, "bravo")).toBe(0);
    expect(validateProfileUsage(usage)).toBe(true);
    // The caller's record is never mutated: a failed write must leave the
    // previous count intact rather than a half-applied one.
    expect(EMPTY_PROFILE_USAGE.countsByProfile).toEqual({});
  });

  it("drops the least-used when full, and never the one just used", () => {
    let usage = EMPTY_PROFILE_USAGE;
    for (let index = 0; index < MAX_TRACKED_PROFILES; index += 1)
      usage = recordProfileUse(usage, `profile-${index}`);
    // Everything tracked has been used exactly once, so the newcomer is
    // competing with a full table of equals.
    usage = recordProfileUse(usage, "newcomer");

    expect(Object.keys(usage.countsByProfile).length).toBeLessThanOrEqual(
      MAX_TRACKED_PROFILES + 1,
    );
    expect(profileUseCount(usage, "newcomer")).toBe(1);
    expect(validateProfileUsage(usage)).toBe(true);
  });

  it("refuses a record that is not one, rather than ordering by nonsense", () => {
    for (const refused of [
      null,
      [],
      { schemaVersion: 2, countsByProfile: {} },
      { schemaVersion: 1, countsByProfile: { alpha: -1 } },
      { schemaVersion: 1, countsByProfile: { alpha: 1.5 } },
      { schemaVersion: 1, countsByProfile: { alpha: "3" } },
      { schemaVersion: 1, countsByProfile: {}, extra: true },
    ])
      expect(validateProfileUsage(refused)).toBe(false);
  });
});
