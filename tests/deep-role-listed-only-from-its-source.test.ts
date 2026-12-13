import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileListSection } from "../src/application/profile-list-section";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { SessionViewRow } from "../src/shared/session-view-messages";

// A ROLE TWO HOPS BELOW AN ASSIGNMENT IS ASSUMED FROM THE ROLE BEFORE IT, and
// Identity Center does not issue that one on demand. Unless it is running,
// pressing the deep row has nothing to switch from — so the row is not offered.
// The deep profile's own session is still a way back to it. 内部仕様書 §5.7.

// An Identity Center base, a role one hop from it, and one two hops from it
// whose source is `middle`.
const IDC = `[profile corp]
sso_session = corp
sso_account_id = 111111111111
sso_role_name = ReadOnlyAccess

[profile near]
source_profile = corp
aws_account_id = 111111111111
role_name = NearRole

[profile middle]
source_profile = corp
aws_account_id = 111111111111
role_name = MiddleRole

[profile deep]
source_profile = middle
aws_account_id = 111111111111
role_name = DeepRole
`;

// The same depth, rooted in an ordinary base this cannot name.
const CHAIN = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
aws_account_id = 111111111111
role_name = WorkingRole

[deeper]
source_profile = working
aws_account_id = 111111111111
role_name = DeeperRole
`;

const active = (ini: string): ActiveConfiguration => ({
  schemaVersion: 1,
  rawIni: ini,
  revision: 1,
  diagnostics: [],
  graph: resolveConfiguration(parseIni(ini)),
});

const running = (profileName: string): SessionViewRow => ({
  rowId: `console.aws.amazon.com|111111111111-${profileName}`,
  instance: {
    identitySlotKey: `console.aws.amazon.com|111111111111-${profileName}`,
    activationEpoch: 1,
  },
  parent: null,
  depth: 0,
  route: "reissue",
  status: "active",
  attribution: "resolved",
  profileName,
  entryProfileName: profileName,
  resolution: "confirmed-current",
  accountId: "111111111111",
  principalLabel: "Role",
  expiresAt: null,
  commands: [],
});

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

const sectionOn = (ini: string, sessions: SessionViewRow[] = []) => {
  const section = createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: () => {},
  });
  section.setActive(active(ini));
  section.setSessions(sessions);
  section.render();
  return { section };
};

const buttons = (section: ReturnType<typeof sectionOn>["section"]) =>
  (section.list as unknown as FakeElement).querySelectorAll("button");

// Profile rows and session rows alike: either is something the reader presses
// to get to that profile.
const rowNames = (section: ReturnType<typeof sectionOn>["section"]) =>
  buttons(section)
    .map((button) => button.dataset.profileName)
    .filter((name) => name !== undefined);

describe("a role two hops below an assignment", () => {
  it("is not listed while the role before it is not running, typed for or not", () => {
    const { section } = sectionOn(IDC);

    expect(rowNames(section)).not.toContain("deep");

    section.setQuery("deep");
    section.render();
    expect(rowNames(section)).not.toContain("deep");
  });

  it("is listed once the role before it is running", () => {
    const { section } = sectionOn(IDC, [running("middle")]);

    expect(rowNames(section)).toContain("deep");
  });

  it("stays reachable through its own session", () => {
    const { section } = sectionOn(IDC, [running("deep")]);

    expect(rowNames(section)).toContain("deep");

    section.setQuery("deep");
    section.render();
    expect(rowNames(section)).toContain("deep");
  });

  // One hop is issued from Identity Center like the assignment itself.
  it("does not hide a role one hop below the assignment", () => {
    const { section } = sectionOn(IDC);

    expect(rowNames(section)).toContain("near");
  });

  // The rule is about what Identity Center issues; a chain rooted elsewhere is
  // left as it was.
  it("leaves a chain rooted outside Identity Center listed", () => {
    const { section } = sectionOn(CHAIN);

    expect(rowNames(section)).toContain("deeper");
  });
});
