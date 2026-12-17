import { describe, expect, it } from "vitest";

import { executeScriptRequest } from "../src/sandbox/script-runtime";
import {
  identityCenterAssignmentsText,
  validateIdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import { readSourceProfiles } from "../src/domain/script";

// A SCRIPT AS A LIST, so one decision can be replaced without owning
// the rest.
//
// The single function is still accepted and still works. What it
// could not do is let somebody change the account naming and keep receiving
// improvements to everything else — replacing the function means owning every
// line of it, including the parts they never wanted to touch.

// The shapes the extension actually hands a script: an INI arrives already
// read, and an assignment listing arrives already parsed.
const ini = (text: string, providerId = "manual") => ({
  providerId,
  providerName: providerId,
  revision: "r1",
  kind: "manual" as const,
  text,
  profiles: readSourceProfiles(text).profiles,
});

const listing = (text: string, providerId = "ic") => {
  const parsed: unknown = JSON.parse(text);
  if (!validateIdentityCenterAssignments(parsed))
    throw new Error("fixture is not an assignment listing");
  return {
    providerId,
    providerName: providerId,
    revision: "r1",
    kind: "identity-center" as const,
    identity: { startUrl: parsed.startUrl, region: parsed.region },
    assignments: parsed.accounts.map((account) => ({
      accountId: account.accountId,
      accountName: account.accountName,
      emailAddress: account.emailAddress,
      roles: [...account.roles],
    })),
  };
};

// A run always carries at least one source: the extension has nothing to
// transform otherwise, and the request is refused before it reaches a script.
const run = (
  functionSource: string,
  sources: unknown[] = [ini("[unused]\nregion = x\n")],
) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce: "script-pipeline-test",
    type: "RUN_SCRIPT",
    payload: { functionSource, sources, previousIni: "" },
  });

const outputOf = (result: Awaited<ReturnType<typeof run>>) =>
  (result.payload as { kind: string; output?: string }).output ?? "";

describe("Declaring a pipeline instead of a function", () => {
  it("runs the stages in order, each handed what the last returned", async () => {
    const result = await run(`
      const pipeline = [
        () => [{ name: "one", values: {} }],
        (profiles) => profiles.map((p) => ({ ...p, values: { region: "a" } })),
      ];
    `);

    expect(outputOf(result)).toContain("[profile one]");
    expect(outputOf(result)).toContain("region = a");
  });

  // THE FIRST STAGE IS HANDED WHAT THE SOURCES CARRY, already read. Reading
  // them used to be a stage, which made the first one of every pipeline
  // receive an empty list — an exception the type had for one member and could
  // not explain. The raw payload is still reachable through the context, for
  // the script that wants the text rather than the profiles.
  it("hands the first stage the profiles, and the sources beside them", async () => {
    const result = await run(
      `const pipeline = [
        (profiles, context) => [
          { name: String(profiles.length), values: { region: context.sources[0].providerId } },
        ],
      ];`,
      [ini("[x]\nregion = z\n", "from-here")],
    );

    expect(outputOf(result)).toContain("[profile 1]");
    expect(outputOf(result)).toContain("region = from-here");
  });

  // The built-ins are GIVEN to the script rather than copied into it, so a
  // script that keeps them keeps receiving them as they improve.
  it("gives the script the stages the extension ships", async () => {
    const result = await run(`const pipeline = [arw.nameAccounts];`, [
      ini(
        [
          "[Acme-Reporting-AdministratorAccess]",
          "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
          "[Acme-Reporting-ReadOnlyAccess]",
          "role_arn = arn:aws:iam::111111111111:role/ReadOnlyAccess",
          "",
        ].join("\n"),
      ),
    ]);

    expect(
      outputOf(result).match(/aws_account_name = Acme-Reporting/g) ?? [],
    ).toHaveLength(2);
  });

  it("names an account from a profile that gives only its account", async () => {
    const result = await run(`const pipeline = [arw.nameAccounts];`, [
      ini(
        [
          "[Acme-Reporting-Base]",
          "aws_account_id = 111111111111",
          "[Acme-Reporting-ReadOnlyAccess]",
          "role_arn = arn:aws:iam::111111111111:role/ReadOnlyAccess",
          "",
        ].join("\n"),
      ),
    ]);

    expect(
      outputOf(result).match(/aws_account_name = Acme-Reporting/g) ?? [],
    ).toHaveLength(2);
  });

  it("does not carry an account name across providers through a shared profile name", async () => {
    const result = await run(`const pipeline = [arw.nameAccounts];`, [
      ini("[default]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
      ini(
        [
          "[default]",
          "role_arn = arn:aws:iam::111111111111:role/Base",
          "[Acme-Admin]",
          "role_arn = arn:aws:iam::111111111111:role/Admin",
          "[Acme-ReadOnly]",
          "role_arn = arn:aws:iam::111111111111:role/ReadOnly",
          "",
        ].join("\n"),
        "remote",
      ),
    ]);

    const manualDefault = outputOf(result)
      .split(/\n(?=\[)/)
      .find((section) => section.includes("222222222222"));
    expect(manualDefault).toBeDefined();
    expect(manualDefault).not.toContain("aws_account_name");
  });

  // THE TWIN OF `defaults`, for the edits that are not defaults at all.
  //
  // Renaming what an account is called, or forcing a colour, is one derivation
  // per key exactly as a default is — the only difference is that it OVERRULES
  // what is already there. Written by hand it is a double spread and a
  // conditional for one assignment:
  //
  //   (p) => alias ? { ...p, values: { ...p.values, k: alias } } : p
  it("writes a field over what something already said", async () => {
    const result = await run(
      `const pipeline = [
         arw.assign({ color: () => "ff0000" }),
       ];`,
      [ini("[profile a]\ncolor = 00ff00\n")],
    );

    expect(outputOf(result)).toContain("color = ff0000");
  });

  // Returning nothing leaves the field alone, so one derivation can answer for
  // some profiles and decline for the rest — which is what a rename table is.
  it("leaves a field alone when the derivation declines", async () => {
    const result = await run(
      `const pipeline = [
         arw.assign({ color: (p) => (p.name === "a" ? "ff0000" : null) }),
       ];`,
      [ini("[profile a]\ncolor = 00ff00\n[profile b]\ncolor = 0000ff\n")],
    );

    expect(outputOf(result)).toContain("color = ff0000");
    expect(outputOf(result)).toContain("color = 0000ff");
  });

  // Every derivation sees the profile AS IT ARRIVED, like `defaults`: one
  // assignment built on another is a rule about ordering, and this has no
  // order worth relying on.
  it("shows every derivation the profile as it arrived", async () => {
    const result = await run(
      `const pipeline = [
         arw.assign({
           color: () => "ff0000",
           region: (p) => (p.values.color === "ff0000" ? "changed" : "as-it-arrived"),
         }),
       ];`,
      [ini("[profile a]\ncolor = 00ff00\n")],
    );

    expect(outputOf(result)).toContain("region = as-it-arrived");
  });

  // ONE ENTRY, replaced. Everything else stays as shipped.
  it("takes a stage of the reader's own in place of one of them", async () => {
    const result = await run(
      `const mine = (profiles) =>
         profiles.map((p) => ({ ...p, values: { ...p.values, aws_account_name: "Mine" } }));
       const pipeline = [mine];`,
      [ini("[a-one]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(outputOf(result)).toContain("aws_account_name = Mine");
  });

  // AN IDENTITY CENTER LISTING NEEDS NOTHING ANSWERED. It used to: a script
  // had to supply a `role_arn` per assignment, and until it did the listing
  // produced no profiles at all. Nobody can supply it — the role Identity
  // Center provisions is `AWSReservedSSO_<PermissionSet>_<suffix>` with a
  // suffix generated per account that no listing carries — and the obvious
  // guess was worse than no answer, since a fabricated ARN became a real
  // AssumeRole against a role that does not exist.
  //
  // A Console session for a permission set takes an account and a permission
  // set name, and the listing has both.
  it("turns a listing into profiles with nothing answered", async () => {
    const assignments = identityCenterAssignmentsText({
      schemaVersion: 1,
      kind: "identity-center-assignments",
      startUrl: "https://example.awsapps.com/start",
      region: "ap-northeast-1",
      fetchedAt: 1_700_000_000_000,
      truncated: false,
      accounts: [
        {
          accountId: "333333333333",
          accountName: "Sandbox",
          emailAddress: "sandbox@example.test",
          roles: ["AdministratorAccess"],
          truncated: false,
        },
      ],
    });
    const output = outputOf(
      await run(`const pipeline = [(profiles) => profiles];`, [
        listing(assignments),
      ]),
    );

    expect(output).toContain("sso_account_id = 333333333333");
    expect(output).toContain("sso_role_name = AdministratorAccess");
    expect(output).toContain("aws_account_name = Sandbox");
    // Not a role to assume, so nothing says it is.
    expect(output).not.toContain("role_arn");
  });

  // A PAYLOAD THAT IS NOT AN INI.
  //
  // Every payload is read as an INI first, because it usually is one, and when
  // that works nobody has to decide anything. What is left over is the
  // organisation publishing its own shape — and only they can say what it is.
  //
  // ONE function rather than one per provider: a source says which provider it
  // came from and which object it is, so the branch is a line the author
  // writes rather than a key the extension dispatches on.
  it("reads a payload the INI reader could not, when the script says how", async () => {
    const result = await run(
      `function parseSource(source) {
         if (source.providerId !== "ours") return null;
         return JSON.parse(source.text).roles.map((role) => ({
           name: role.name,
           values: { role_arn: role.arn },
         }));
       }
       const pipeline = [(profiles) => profiles];`,
      [
        ini(
          '{"roles":[{"name":"a","arn":"arn:aws:iam::111111111111:role/R"}]}',
          "ours",
        ),
      ],
    );

    expect(outputOf(result)).toContain("[profile a]");
  });

  // Returning nothing means "not one of mine", and so does declaring no parser
  // at all. Neither is an error: a provider may be publishing something this
  // machine's script has no reading for yet, and the rest of the configuration
  // still stands.
  it("contributes nothing for a payload the script declines", async () => {
    const declined = await run(
      `function parseSource() { return null; }
       const pipeline = [(profiles) => profiles];`,
      [ini('{"roles":[]}', "ours")],
    );
    const undeclared = await run(`const pipeline = [(profiles) => profiles];`, [
      ini('{"roles":[]}', "ours"),
    ]);

    expect(outputOf(declined)).toBe("");
    expect(outputOf(undeclared)).toBe("");
  });

  // An INI is never handed to the parser: it was read, so there is nothing to
  // decide, and a parser that fired anyway would silently take over a payload
  // its author never meant to touch.
  it("leaves an INI to the reader that already read it", async () => {
    const result = await run(
      `function parseSource() { return [{ name: "from-parser", values: {} }]; }
       const pipeline = [(profiles) => profiles];`,
      [ini("[profile from-ini]\nregion = x\n", "ours")],
    );

    expect(outputOf(result)).toContain("[profile from-ini]");
    expect(outputOf(result)).not.toContain("from-parser");
  });

  // ONE DECORATOR PER FIELD. What was one function doing three unrelated
  // things is three things that can be replaced, reordered or dropped one at a
  // time — and a reader's own decorator is the same type as the shipped ones.
  const writes = (key: string, value: string) =>
    `(profile) => ({ ...profile, values: { ...profile.values, ${key}: "${value}" } })`;

  it("runs each decorator over every profile, in order", async () => {
    const result = await run(
      `const pipeline = [
         arw.decorate(${writes("region", "a")}, ${writes("color", "abcdef")}),
       ];`,
      [ini("[a]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(outputOf(result)).toContain("region = a");
    expect(outputOf(result)).toContain("color = abcdef");
  });

  // ORDER IS THE COMPOSITION. Two decorators writing one field: the later sees
  // what the earlier wrote, and wins.
  it("hands each decorator what the one before it produced", async () => {
    const result = await run(
      `const pipeline = [
         arw.decorate(
           ${writes("region", "first")},
           (profile) => ({
             ...profile,
             values: { ...profile.values, region: profile.values.region + "-then-second" },
           }),
         ),
       ];`,
      [ini("[a]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(outputOf(result)).toContain("region = first-then-second");
  });

  // A DEFAULT FILLS IN, IT DOES NOT OVERRULE. Every derivation used to open by
  // returning whatever was already written; saying it once here takes that
  // line out of all of them.
  it("leaves alone what the configuration already said", async () => {
    const result = await run(
      `const pipeline = [
         arw.defaults({ region: () => "derived" }),
       ];`,
      [
        ini(
          "[said]\nrole_arn = arn:aws:iam::111111111111:role/R\nregion = written\n" +
            "[unsaid]\nrole_arn = arn:aws:iam::222222222222:role/R\n",
        ),
      ],
    );

    expect(outputOf(result)).toContain("region = written");
    expect(outputOf(result)).toContain("region = derived");
  });

  // Declining leaves the key ABSENT. Writing an empty value instead would put
  // a key in the configuration that nothing asked for, and an empty one reads
  // as a setting somebody cleared on purpose.
  it("writes nothing at all when a derivation declines", async () => {
    const result = await run(
      `const pipeline = [
         arw.defaults({ region: () => null }),
       ];`,
      [ini("[a]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(outputOf(result)).not.toContain("region");
  });

  // Every derivation sees the profile as it ARRIVED, so a default cannot be
  // built on another default — that would be a rule about ordering inside an
  // object literal, which has no order worth relying on.
  it("shows every derivation the profile as it arrived", async () => {
    const result = await run(
      `const pipeline = [
         arw.defaults({
           region: () => "first",
           color: (profile) => (profile.values.region ? "aaaaaa" : "bbbbbb"),
         }),
       ];`,
      [ini("[a]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(outputOf(result)).toContain("color = bbbbbb");
  });

  // Dropping a profile needs nothing from the extension: a filter is a
  // function of the list, which is what a stage is.
  it("takes a filter written as an ordinary stage", async () => {
    const result = await run(
      `const pipeline = [
         (profiles) => profiles.filter((profile) => profile.name === "wanted"),
       ];`,
      [
        ini(
          "[wanted]\nrole_arn = arn:aws:iam::111111111111:role/R\n" +
            "[unwanted]\nrole_arn = arn:aws:iam::222222222222:role/R\n",
        ),
      ],
    );

    expect(outputOf(result)).toContain("[profile wanted]");
    expect(outputOf(result)).not.toContain("[profile unwanted]");
  });

  // CHECKED BETWEEN STAGES. What a stage returns is carried by every stage
  // after it, so a bad value taken on trust surfaces as a broken configuration
  // with nothing to say about which stage made it.
  const detailOf = (result: Awaited<ReturnType<typeof run>>) =>
    (result.payload as { detail?: string }).detail ?? "";

  it("says which stage returned something that is not a list", async () => {
    const result = await run(
      `const pipeline = [(profiles) => { profiles.length; }];`,
    );

    expect(detailOf(result)).toContain("Stage 1 of 1");
    expect(detailOf(result)).toContain("nothing");
  });

  // The commonest slip there is: a map callback with no `return`. Dropping
  // what it produced would take profiles out of a configuration with nobody
  // told, so it stops instead — and says how to write the stage that changes
  // nothing.
  it("says which stage put something that is not a profile in the list", async () => {
    const result = await run(
      `const pipeline = [
         (profiles) => profiles.map((profile) => { profile; }),
       ];`,
      [ini("[a]\nrole_arn = arn:aws:iam::111111111111:role/R\n")],
    );

    expect(detailOf(result)).toContain("Stage 1 of 1");
    expect(detailOf(result)).toContain("position 0");
    expect(detailOf(result)).toContain("returns the profile it was given");
  });

  // A FUNCTION IS NOT A PIPELINE. One function owning every decision was the
  // other accepted shape, removed before release rather than carried alongside:
  // two shapes mean every message, example and document has to answer "which am
  // I writing", and the function form could not do the one thing the list
  // exists for — replace a single decision and keep receiving the rest.
  it("refuses a script that declares a function instead", async () => {
    const result = await run(
      `function convert(sources) { return [{ name: "kept", values: {} }]; }`,
    );

    expect(result.payload).toMatchObject({
      kind: "failure",
      detail:
        "The script has to declare a pipeline: an array of stages, each taking the list of profiles and returning one.",
    });
  });

  it("says what is wrong when a pipeline is not a list of functions", async () => {
    const result = await run(`const pipeline = "not a list";`);
    const payload = result.payload as { kind: string; detail?: string };

    expect(payload.kind).not.toBe("output");
  });
});
