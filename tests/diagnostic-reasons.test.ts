import { describe, expect, it } from "vitest";

import { resolveIni } from "../src/domain/configuration";

// A diagnostic that names only its verdict is a diagnostic nobody can act on.
//
// "PROFILE_UNUSABLE: eqp/source_profile: Profile is not usable." says which
// profile and which key, and then stops — leaving the reader to work out which
// of half a dozen conditions produced it, on a file the extension will not
// point at. Worse, it points at the WRONG profile: the defect is in the base
// this one names, not in this one.

const diagnosticsOf = (ini: string) =>
  resolveIni(ini, "tolerant").diagnostics.concat(
    Object.values(resolveIni(ini, "tolerant").profilesByName).flatMap(
      (profile) => profile.diagnostics,
    ),
  );

const messageFor = (ini: string, code: string, key: string): string =>
  diagnosticsOf(ini).find((item) => item.code === code && item.key === key)
    ?.message ?? "";

describe("Why a profile cannot be used", () => {
  it("names the base that does not exist, rather than reporting the profile that names it", () => {
    const message = messageFor(
      [
        "[profile eqp]",
        "source_profile = nowhere",
        "role_arn = arn:aws:iam::222222222222:role/Admin",
        "",
      ].join("\n"),
      "PROFILE_REFERENCE_MISSING",
      "source_profile",
    );

    expect(message).toContain("nowhere");
  });

  it("says what a profile is missing, rather than only that it is unusable", () => {
    const found = diagnosticsOf(
      "[profile lonely]\nregion = ap-northeast-1\n",
    ).find(
      (item) => item.code === "PROFILE_UNUSABLE" && item.key === undefined,
    );

    expect(found?.message).toContain("account");
    expect(found?.message).toContain("role");
    expect(found?.message).not.toBe("Profile is not usable.");
  });

  it("says why a base that DOES exist cannot be used as one", () => {
    const message = messageFor(
      [
        // A base with nothing that identifies it: no account of its own.
        "[profile base]",
        "role_name = Bootstrap",
        "",
        "[profile eqp]",
        "source_profile = base",
        "role_arn = arn:aws:iam::222222222222:role/Admin",
        "",
      ].join("\n"),
      "PROFILE_UNUSABLE",
      "source_profile",
    );

    // The name of the profile at fault, and what is wrong with it.
    expect(message).toContain("base");
    expect(message).toContain("account");
    // Not the bare verdict that says nothing.
    expect(message).not.toBe("Profile is not usable.");
  });

  it("keeps the code, the profile and the key, which is what a reader quotes", () => {
    const found = diagnosticsOf(
      [
        "[profile base]",
        "role_name = Bootstrap",
        "",
        "[profile eqp]",
        "source_profile = base",
        "role_arn = arn:aws:iam::222222222222:role/Admin",
        "",
      ].join("\n"),
    ).find(
      (item) =>
        item.code === "PROFILE_UNUSABLE" && item.key === "source_profile",
    );

    expect(found).toMatchObject({
      severity: "error",
      code: "PROFILE_UNUSABLE",
      profile: "eqp",
      key: "source_profile",
    });
  });
});
