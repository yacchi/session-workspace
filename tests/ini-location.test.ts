import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { iniProfileNames, locateIniProfile } from "../src/domain/ini-location";
import { createProfileListSection } from "../src/application/profile-list-section";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const textOf = (element: FakeElement): string =>
  [element.textContent ?? "", ...element.children.map(textOf)].join(" ");

// One usable entry profile, and a defect recorded against a different one —
// exactly the shape that used to put a wall of red above the role list.
const configurationWithDefect = (): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: 1,
    diagnostics: [
      {
        severity: "error",
        code: "PROFILE_UNUSABLE",
        profile: "broken",
        key: "source_profile",
        message: "source_profile does not resolve",
      },
    ],
    graph: {
      entryProfileNames: ["base"],
      diagnostics: [
        {
          severity: "error",
          code: "PROFILE_UNUSABLE",
          profile: "broken",
          key: "source_profile",
          message: "source_profile does not resolve",
        },
      ],
      dependencyGraph: {
        nodeNames: ["base"],
        edges: [],
        chainsByProfile: {},
        descendantsByProfile: {},
        cyclicProfileNames: [],
      },
      profilesByName: {
        base: {
          profileName: "base",
          accountRef: "111111111111",
          roleName: "Base",
          displayName: null,
          sourceProfileName: null,
          sourceIdentityMatcher: null,
          identityCenter: false,
          identityCenterBase: null,
          roleSessionName: null,
          targetRoleName: null,
          region: null,
          color: null,
          image: null,
          arwAutoRenew: false,
          arwSource: null,
          arwPriority: null,
          colorTag: null,
          priorityTag: null,
          tags: [],
          accountName: null,
          usable: true,
          diagnostics: [],
        },
      },
    },
  }) as ActiveConfiguration;

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const ini = `# a comment
[base]
aws_account_id = 111111111111
role_name = Base

[broken]
source_profile = missing
role_arn = arn:aws:iam::222222222222:role/Broken

[profile cli-style]
sso_account_id = 333333333333
`;

// A diagnostic names a profile and sometimes a key; the editor holds the text.
// Matching the two back up here is what turns "this profile is unusable" into
// somewhere to put the caret.
describe("Finding what a diagnostic is talking about", () => {
  it("points at the key when the diagnostic names one", () => {
    const at = locateIniProfile(ini, "broken", "source_profile");

    expect(at?.line).toBe(7);
    expect(ini.slice(at?.start, at?.end)).toBe("source_profile = missing");
  });

  it("falls back to the header when the key is the one that is missing", () => {
    const at = locateIniProfile(ini, "broken", "target_role_name");

    expect(at?.line).toBe(6);
    expect(ini.slice(at?.start, at?.end)).toBe("[broken]");
  });

  it("points at the header when the diagnostic names no key", () => {
    expect(locateIniProfile(ini, "base")?.line).toBe(2);
  });

  // The key belongs to the profile it is written under. A search that ran past
  // the next header would send the reader to another profile's line and call it
  // theirs.
  it("never leaves the profile it was asked about", () => {
    const at = locateIniProfile(ini, "base", "source_profile");

    expect(at?.line).toBe(2);
    expect(ini.slice(at?.start, at?.end)).toBe("[base]");
  });

  it("reads an AWS CLI style header by the name it declares", () => {
    expect(locateIniProfile(ini, "cli-style")?.line).toBe(10);
    expect(iniProfileNames(ini)).toEqual(["base", "broken", "cli-style"]);
  });

  // The ordinary case for a diagnostic about a profile that came from a
  // provider: this text does not contain it, and pretending otherwise would
  // scroll the editor to an unrelated line.
  it("says nothing rather than guessing about text it cannot find", () => {
    expect(locateIniProfile(ini, "from-a-provider")).toBeNull();
    expect(locateIniProfile(ini, "")).toBeNull();
    expect(locateIniProfile("", "base")).toBeNull();
  });
});

describe("Where configuration defects are reported", () => {
  // A wall of PROFILE_UNUSABLE lines above the role list is a report about a
  // file the reader cannot edit from that window. It belongs beside the text
  // that declares it.
  // A wall of PROFILE_UNUSABLE lines above the role list is a report about a
  // file the reader cannot edit from that window, spending its scarcest space
  // on something they cannot act on. Checked by handing the list a
  // configuration that HAS such a defect and looking at what it draws.
  it("keeps stored configuration diagnostics out of the popup", () => {
    installFakeDocument();
    try {
      const section = createProfileListSection({
        document,
        locale: () => "en",
        onSwitch: () => {},
      });
      section.setActive(configurationWithDefect());

      const drawn = textOf(section.list as unknown as FakeElement);
      expect(drawn).not.toContain("PROFILE_UNUSABLE");
      expect(drawn).not.toContain("source_profile does not resolve");
      // The row itself is still offered: the defect is on another profile.
      expect(drawn).toContain("base");
    } finally {
      removeFakeDocument();
    }
  });

  it("reports them in the Manual section, pointing at the line", () => {
    const options = read("src/options.ts");

    expect(options).toContain("renderManualDiagnostics");
    expect(options).toContain("locateIniProfile");
    expect(options).toContain("setSelectionRange");
    // Only what this editor is responsible for: a profile that came from a
    // provider cannot be corrected here.
    expect(options).toContain("iniProfileNames");
  });
});
