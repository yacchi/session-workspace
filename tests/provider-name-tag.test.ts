import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isProfileTag } from "../src/domain/configuration";
import {
  defaultProviderTags,
  providerNameTag,
} from "../src/domain/provider-name-tag";

describe("providerNameTag", () => {
  it("turns a provider name with spaces into a dashed lowercase tag", () => {
    expect(providerNameTag("AWS projects")).toBe("aws-projects");
  });

  it("keeps a name that is already a valid tag", () => {
    expect(providerNameTag("dmgw")).toBe("dmgw");
  });

  it("lowercases a name made of capital letters", () => {
    expect(providerNameTag("BuilderID")).toBe("builderid");
  });

  it("gives null for a name with no characters a tag can use", () => {
    expect(providerNameTag("日本語")).toBeNull();
  });

  it("gives null for a name that is only a dash", () => {
    expect(providerNameTag("-")).toBeNull();
  });

  it("gives null for an empty name", () => {
    expect(providerNameTag("")).toBeNull();
  });

  it("gives null for a name made only of leading separators", () => {
    expect(providerNameTag("._-")).toBeNull();
  });

  it("drops leading dots", () => {
    expect(providerNameTag("...a")).toBe("a");
  });

  it("trims surrounding spaces", () => {
    expect(providerNameTag("  Prod  ")).toBe("prod");
  });

  it("drops a leading underscore and keeps a dot inside the name", () => {
    expect(providerNameTag("_team.a")).toBe("team.a");
  });

  it("replaces a run of invalid characters with one dash", () => {
    expect(providerNameTag("a   !!  b")).toBe("a-b");
  });

  it("keeps a double dash that is already in the name", () => {
    expect(providerNameTag("a--b")).toBe("a--b");
  });

  it("keeps a trailing dot", () => {
    expect(providerNameTag("x.")).toBe("x.");
  });

  it("keeps a trailing underscore", () => {
    expect(providerNameTag("x_")).toBe("x_");
  });

  it("drops the dash left by trailing spaces but keeps the dot before them", () => {
    expect(providerNameTag("x.  ")).toBe("x.");
  });

  it("cuts a long name to 32 characters", () => {
    expect(providerNameTag("x".repeat(40))).toBe("x".repeat(32));
  });

  it("drops the dash that a 32-character cut leaves at the end", () => {
    expect(providerNameTag(`${"a".repeat(31)} b`)).toBe("a".repeat(31));
  });

  it("lowercases with the plain rule, so a dotted capital I leaves only i", () => {
    expect(providerNameTag("İ")).toBe("i");
  });
});

describe("defaultProviderTags", () => {
  it("returns the tag of a provider name as a one-item list", () => {
    expect(defaultProviderTags("AWS projects")).toEqual(["aws-projects"]);
  });

  it("returns no tags for a name that has no usable tag", () => {
    expect(defaultProviderTags("日本語")).toEqual([]);
  });
});

describe("provider name tags always pass the profile tag check", () => {
  it("returns a tag that isProfileTag accepts, or no tags at all", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (name) => {
        const tag = providerNameTag(name);
        if (tag !== null) {
          expect(isProfileTag(tag)).toBe(true);
          expect(defaultProviderTags(name)).toEqual([tag]);
        } else {
          expect(defaultProviderTags(name)).toEqual([]);
        }
      }),
    );
  });
});
