import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  buildEffectiveConfiguration,
  type EffectiveContribution,
} from "../src/domain/effective-configuration";
import { resolveScriptOutput, SCRIPT_SOURCE_KEY } from "../src/domain/script";

// A source-data provider hands the script JSON, and JSON names no
// profiles. Attribution is otherwise done by matching generated profile names
// against the input text, so nothing matches and every profile is reported as
// having come from the script — which is true, and useless, when the
// script is where all of them come from.
//
// A script can therefore SAY where each profile came from, and it says it in
// the profile itself: `source` becomes an ordinary INI key, so it survives into
// the configuration the rest of the extension consumes without a second channel
// that could disagree with it.

// `source` is deliberately unknown: the bounds below are checked by handing the
// resolver values a script could return but a type could not describe.
const output = (source?: unknown) => [
  {
    name: "alpha",
    values: {
      role_arn: "arn:aws:iam::222222222222:role/Admin",
      source_profile: "base",
    },
    ...(source === undefined ? {} : { source }),
  },
];

describe("Which input a generated profile came out of", () => {
  it("writes a declared source into the profile it belongs to", () => {
    const result = resolveScriptOutput(output("s3-config"));

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(result.parsed.profiles[0].values[SCRIPT_SOURCE_KEY]).toBe(
      "s3-config",
    );
    // And it is in the INI, which is the form everything downstream reads.
    expect(result.ini).toContain(`${SCRIPT_SOURCE_KEY} = s3-config`);
  });

  it("says nothing when the script says nothing", () => {
    const result = resolveScriptOutput(output());

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    expect(SCRIPT_SOURCE_KEY in result.parsed.profiles[0].values).toBe(false);
  });

  it("holds a declared source to the same bounds as any other value", () => {
    for (const refused of [42, "", "a".repeat(9000), "has\nnewline"])
      expect(
        resolveScriptOutput(output(refused)).ok,
        `accepted ${JSON.stringify(refused).slice(0, 40)}`,
      ).toBe(false);
  });

  it("reaches the resolved configuration, where the effective view can use it", () => {
    const ini = `[base]
aws_account_id = 111111111111
role_name = Base

[alpha]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/Admin
${SCRIPT_SOURCE_KEY} = s3-config
`;
    const graph = resolveConfiguration(parseIni(ini));
    expect(graph.profilesByName.alpha.arwSource).toBe("s3-config");
    expect(graph.profilesByName.base.arwSource).toBeNull();
    // A key that only decides where a row is attributed must never make the
    // profile unusable.
    expect(graph.profilesByName.alpha.usable).toBe(true);

    // The declared source is turned into an ordinary contribution, so the very
    // same name-matching that attributes an INI provider attributes this one.
    const contributions: EffectiveContribution[] = [
      { sourceId: "s3-config", kind: "provider", profileNames: ["alpha"] },
    ];
    const view = buildEffectiveConfiguration({ graph, contributions });
    const alpha = view.profiles.find((item) => item.profileName === "alpha");
    expect(alpha?.origin).toEqual({
      kind: "provider",
      sourceIds: ["s3-config"],
    });
    // The base was named by nobody, and still reads as the script's.
    expect(
      view.profiles.find((item) => item.profileName === "base")?.origin.kind,
    ).toBe("derived");
  });
});
