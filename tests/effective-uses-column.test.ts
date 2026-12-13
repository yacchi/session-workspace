import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createEffectiveProfileTable } from "../src/application/effective-configuration-section";
import { EFFECTIVE_DIFF_FIELDS } from "../src/application/assistant-proposal";
import { effectiveProfilesOf } from "../src/application/assistant-reply";
import { resolveIni } from "../src/domain/configuration";
import { buildEffectiveConfiguration } from "../src/domain/effective-configuration";
import {
  EMPTY_PROFILE_USAGE,
  recordProfileUse,
} from "../src/domain/profile-usage";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const INI = `[profile alpha]
aws_account_id = 111111111111
role_name = Admin

[profile beta]
aws_account_id = 111111111111
role_name = Admin
`;

const usedTwice = recordProfileUse(
  recordProfileUse(EMPTY_PROFILE_USAGE, "alpha"),
  "alpha",
);

const configurationWith = (usage = usedTwice) =>
  buildEffectiveConfiguration({
    graph: resolveIni(INI, "tolerant"),
    revision: 1,
    usage,
  });

const usesOf = (name: string, usage = usedTwice): number =>
  configurationWith(usage).profiles.find(
    (profile) => profile.profileName === name,
  )?.uses ?? -1;

beforeEach(() => {
  installFakeDocument();
});
afterEach(() => {
  removeFakeDocument();
});

describe("The uses column", () => {
  it("carries this device's count for each profile, and zero for one never used", () => {
    expect(usesOf("alpha")).toBe(2);
    expect(usesOf("beta")).toBe(0);
    expect(
      buildEffectiveConfiguration({
        graph: resolveIni(INI, "tolerant"),
      }).profiles.map((profile) => profile.uses),
    ).toEqual([0, 0]);
  });

  it("shows the count in the cell of each row", () => {
    const table = createEffectiveProfileTable({
      locale: "en",
      idPrefix: "t",
      sourceLabel: (id) => id,
    });
    table.render(configurationWith() as never);
    const cells = (table.element as unknown as FakeElement)
      .querySelectorAll("td")
      .filter((cell) => cell.classList.contains("effective-col-uses"));

    expect(cells.map((cell) => cell.textContent)).toEqual(["2", "0"]);
  });

  it("is kept out of the rows the assistant reads and out of the diff", () => {
    for (const row of effectiveProfilesOf(configurationWith()))
      expect(row).not.toHaveProperty("uses");
    expect(EFFECTIVE_DIFF_FIELDS).not.toContain("uses");
  });
});
