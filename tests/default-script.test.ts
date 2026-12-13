import { describe, expect, it, vi } from "vitest";

import {
  DEFAULT_SCRIPT_SOURCE,
  isDefaultScriptSource,
} from "../src/domain/default-script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import {
  identityCenterAssignmentsText,
  validateIdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import { readSourceProfiles, type ScriptSource } from "../src/domain/script";

// The script that is installed for you.
//
// Every source goes through the script, so this text is what decides
// the configuration of anybody who has not written one. It is therefore run
// here through the REAL sandbox entry point — the same path the extension uses
// — rather than imported and called, because a script that only works when
// called directly is a script that does not work.

const run = async (
  sources: Array<{
    providerId: string;
    kind?: "manual" | "s3" | "loopback" | "identity-center";
    text: string;
  }>,
  previousIni = "",
) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce: "default-script-test",
    type: "RUN_SCRIPT",
    payload: {
      functionSource: DEFAULT_SCRIPT_SOURCE,
      // The extension reads an INI before the script sees it, so a fixture
      // that says "here is an INI" has to arrive read — otherwise the test
      // exercises a source the extension would never produce.
      sources: sources.map((source) => sourceOf(source)),
      previousIni,
    },
  });

const outputOf = async (...args: Parameters<typeof run>): Promise<string> => {
  const result = await run(...args);
  const payload = result.payload as { kind: string; output?: string };
  if (payload.kind !== "output" || typeof payload.output !== "string")
    throw new Error(`expected output, got ${JSON.stringify(result.payload)}`);
  return payload.output;
};

const sourceOf = (input: {
  providerId: string;
  kind?: "manual" | "s3" | "loopback" | "identity-center";
  text: string;
}): ScriptSource => {
  // An assignment listing reaches a script already read, so a fixture written
  // as its JSON is parsed here exactly as the extension parses it.
  if (input.kind === "identity-center") {
    const parsed: unknown = JSON.parse(input.text);
    if (!validateIdentityCenterAssignments(parsed)) {
      throw new Error("fixture is not an assignment listing");
    }
    return {
      providerId: input.providerId,
      providerName: input.providerId,
      revision: "r1",
      kind: "identity-center",
      identity: { startUrl: parsed.startUrl, region: parsed.region },
      assignments: parsed.accounts.map((account) => ({
        accountId: account.accountId,
        accountName: account.accountName,
        emailAddress: account.emailAddress,
        roles: [...account.roles],
      })),
    };
  }
  const base = {
    providerId: input.providerId,
    providerName: input.providerId,
    revision: "r1",
    text: input.text,
    profiles: readSourceProfiles(input.text).profiles,
  };
  if (input.kind === "s3") {
    return {
      ...base,
      kind: "s3",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
    };
  }
  if (input.kind === "loopback") {
    return {
      ...base,
      kind: "loopback",
      identity: { endpoint: "http://127.0.0.1:8787/x" },
    };
  }
  return { ...base, kind: "manual" };
};

const manual = (text: string) => ({
  providerId: "manual",
  text,
});

describe("The script installed when you have not written one", () => {
  // The one thing it must never do. A default that dropped, renamed or broke a
  // profile would take the extension away from everybody who never asked for a
  // script in the first place.
  it("passes an INI through with every key it was given", async () => {
    const ini = [
      "[base]",
      "aws_account_id = 111111111111",
      "role_name = Bootstrap",
      "",
      "[prod]",
      "source_profile = base",
      "role_arn = arn:aws:iam::222222222222:role/Admin",
      "color = b4341f",
      "sws_auto_renew = true",
      "",
    ].join("\n");

    const output = await outputOf([manual(ini)]);

    expect(output).toContain("[profile base]");
    expect(output).toContain("[profile prod]");
    expect(output).toContain("source_profile = base");
    expect(output).toContain("role_arn = arn:aws:iam::222222222222:role/Admin");
    expect(output).toContain("color = b4341f");
    expect(output).toContain("sws_auto_renew = true");
  });

  // What the AWS Console shows once the switch has happened. Building one is
  // the reason a default script exists at all rather than nothing.
  // The account and the NAME YOU CHOSE. The account because twelve digits are
  // the one thing that cannot be guessed from anything else on the row; the
  // profile name because it is what you type to find it. The role used to be
  // the second half, and in a generated configuration it is already inside the
  // profile name — "team-admin / AdministratorAccess".
  it("gives a profile a Console display name built from what it reaches", async () => {
    const output = await outputOf([
      manual(
        ["[prod]", "role_arn = arn:aws:iam::222222222222:role/Admin", ""].join(
          "\n",
        ),
      ),
    ]);

    expect(output).toContain("role_name_display = 222222222222 / prod");
  });

  // A name the user wrote is a name the user wrote. A default that overrode it
  // would be a default that silently lost an edit.
  it("keeps a display name the configuration already declared", async () => {
    const output = await outputOf([
      manual(
        [
          "[prod]",
          "role_arn = arn:aws:iam::222222222222:role/Admin",
          "role_name_display = Production",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("role_name_display = Production");
    expect(output).not.toContain("222222222222 / prod");
  });

  // What the banner tells you once the switch has happened is how much damage
  // the session you are in can do. A window you can wreck an account from must
  // not look like one you can only read out of.
  it("colours a profile by how much its role can do", async () => {
    const output = await outputOf([
      manual(
        [
          "[wreck]",
          "role_arn = arn:aws:iam::222222222222:role/AdministratorAccess",
          "",
          "[change]",
          "aws_account_id = 222222222222",
          "role_name = PowerUserAccess",
          "",
          "[look]",
          "aws_account_id = 222222222222",
          "role_name = ReadOnlyAccess",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("color = c0392b");
    expect(output).toContain("color = d68910");
    expect(output).toContain("color = 1e8449");
  });

  // A role this script has no opinion about gets no colour at all. Handing it
  // one anyway would say something the script does not know — and the reader
  // would have no way to tell the invented ranking from the real one.
  it("leaves a role it does not recognise uncoloured", async () => {
    const output = await outputOf([
      manual(
        [
          "[base]",
          "aws_account_id = 222222222222",
          "role_name = Bootstrap",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("[profile base]");
    expect(output).not.toContain("color =");
  });

  // A colour the user wrote is a colour the user wrote, exactly as a display
  // name they wrote is theirs. The role-based default is what happens when
  // nobody has said anything, never an override of somebody who has.
  it("keeps a colour the configuration already declared, admin role or not", async () => {
    const output = await outputOf([
      manual(
        [
          "[prod]",
          "role_arn = arn:aws:iam::222222222222:role/AdministratorAccess",
          "color = b4341f",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("color = b4341f");
    expect(output).not.toContain("color = c0392b");
  });

  // `keep` is where a source you cannot edit gets filtered, so the shipped
  // answer has to be "everything": a default that dropped a profile would take
  // a role away from somebody who never asked for a script.
  it("keeps every profile as shipped", async () => {
    const output = await outputOf([
      manual(
        [
          "[first]",
          "role_arn = arn:aws:iam::222222222222:role/AdministratorAccess",
          "",
          "[second]",
          "role_arn = arn:aws:iam::333333333333:role/ReadOnlyAccess",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("[profile first]");
    expect(output).toContain("[profile second]");
  });

  // Sources arrive in a fixed order — what you typed, then each connection —
  // and the first contributor wins, so the same inputs always produce the same
  // configuration and a hand-written profile is not overwritten by a fetch.
  it("resolves a name defined twice in favour of the earlier source", async () => {
    const output = await outputOf([
      manual("[prod]\nrole_arn = arn:aws:iam::111111111111:role/Mine\n"),
      {
        providerId: "alpha",
        kind: "s3",
        text: "[prod]\nrole_arn = arn:aws:iam::999999999999:role/Theirs\n",
      },
    ]);

    expect(output).toContain("arn:aws:iam::111111111111:role/Mine");
    expect(output).not.toContain("999999999999");
  });

  // CHANGED 2026-08-06 with the output contract. This used to require the
  // section back out of the script — "dropping it would break the very profiles
  // that reference it" — and a script can no longer return one at all: the
  // output is profiles, and `sso-session` and `services` are AWS's own grouping
  // that the extension carries itself. What is still this script's business is
  // that a profile which names one comes through whole.
  it("passes a profile through whole even when it names a section", async () => {
    const output = await outputOf([
      manual(
        [
          "[sso-session corp]",
          "sso_region = ap-northeast-1",
          "",
          "[prod]",
          "sso_session = corp",
          "role_arn = arn:aws:iam::222222222222:role/Admin",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("[profile prod]");
    expect(output).toContain("sso_session = corp");
  });

  // Identity Center reports PERMISSION SETS, and the role it provisions is
  // named AWSReservedSSO_<set>_<suffix> where the suffix is generated per
  // account and is not in the listing. It cannot be derived, so the default
  // contributes nothing rather than inventing an ARN that does not exist.
  it("turns an Identity Center listing into profiles with nothing answered", async () => {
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

    const result = await run([
      manual("[prod]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
      { providerId: "ic", kind: "identity-center", text: assignments },
    ]);
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.kind).toBe("output");
    expect(payload.output).toContain("[profile prod]");
    // AN ASSIGNMENT NEEDS NOTHING ANSWERED. This used to expect the opposite —
    // a listing produced nothing until a script supplied a `role_arn` per
    // assignment — and that was asking for something nobody knows: the role
    // Identity Center provisions carries a suffix generated per account that
    // no listing contains.
    expect(payload.output).toContain("sso_role_name = AdministratorAccess");
  });

  // WHAT A GENERATED PROFILE HAS TO SAY ABOUT ITSELF.
  //
  // `sso_account_id` and `sso_role_name` are what `aws` itself writes for an
  // assignment and what `GetRoleCredentials` takes — account and permission
  // set. There is no `role_arn`: an assignment is not a role to ASSUME, and
  // writing one would add an AssumeRole step to a session that needs none
  // (`identity-center-session-issuer.ts`).
  //
  // `sws_source` is the other half: a listing is JSON and names no profile, so
  // attribution by name cannot work and every generated profile would be
  // reported as the script's own invention.
  it("says which assignment reaches the role, and which connection it came from", async () => {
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
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce: "default-script-test",
      type: "RUN_SCRIPT",
      payload: {
        functionSource: DEFAULT_SCRIPT_SOURCE,
        sources: [
          sourceOf({
            providerId: "ic",
            kind: "identity-center",
            text: assignments,
          }),
        ],
        previousIni: "",
      },
    });
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.kind).toBe("output");
    expect(payload.output).not.toContain("role_arn");
    expect(payload.output).toContain("sso_account_id = 333333333333");
    expect(payload.output).toContain("sso_role_name = AdministratorAccess");
    expect(payload.output).toContain("sws_source = ic");
    // WHAT AWS CALLS THE ACCOUNT, straight from the listing rather than
    // guessed from a name. It is the same for every permission set in the
    // account, which is what lets one tab group stand for the account instead
    // of one per role — and in an Organization it is the only account name
    // there is, since AWS's own alias is empty for a member account.
    expect(payload.output).toContain("aws_account_name = Sandbox");
  });

  // WORKING OUT WHAT THE ACCOUNTS ARE CALLED, from the profiles themselves.
  //
  // A profile name reads as "which environment" then "what in it". The second
  // half is the role, and it is what DIFFERS between the profiles of one
  // account — so the account's name is the part its own profiles agree on.
  // Nothing is guessed; the agreement is the evidence.
  const account = (id: string, ...names: string[]) =>
    names
      .map((name) => `[${name}]\nrole_arn = arn:aws:iam::${id}:role/Role\n`)
      .join("");

  it("names an account after the part its profiles agree on", async () => {
    const result = await run([
      manual(
        account(
          "111111111111",
          "Acme-Reporting-AdministratorAccess",
          "Acme-Reporting-ReadOnlyAccess",
        ),
      ),
    ]);
    const output = (result.payload as { output?: string }).output ?? "";

    // Both roles arrive at one name, which is what lets one tab group stand
    // for the account.
    expect(
      output.match(/aws_account_name = Acme-Reporting/g) ?? [],
    ).toHaveLength(2);
  });

  // Separators come from the names rather than from a list, so a house that
  // writes one way is read like a house that writes another.
  it("reads any punctuation as the separator, without being told", async () => {
    const result = await run([
      manual(
        account("111111111111", "acme_prod_admin", "acme_prod_readonly") +
          account("222222222222", "beta.stage.admin", "beta.stage.readonly"),
      ),
    ]);
    const output = (result.payload as { output?: string }).output ?? "";

    // To the end of the LINE. The separator that led into the dropped word is
    // part of what goes: "acme_prod_" is not what anybody calls the account,
    // and a substring match would not notice it was still there.
    expect(output).toMatch(/^aws_account_name = acme_prod$/m);
    expect(output).toMatch(/^aws_account_name = beta\.stage$/m);
  });

  // TWO ACCOUNTS MUST NOT ARRIVE AT ONE NAME. A label shared by two accounts
  // is one tab group holding both, which is the outcome worth refusing
  // outright — the point of a group is to say which account you are looking
  // at.
  it("names neither account when both would arrive at the same name", async () => {
    const result = await run([
      manual(
        account("111111111111", "Acme-One", "Acme-Two") +
          account("222222222222", "Acme-Three", "Acme-Four"),
      ),
    ]);
    const output = (result.payload as { output?: string }).output ?? "";

    expect(output).not.toContain("aws_account_name");
  });

  // THE SHORTER NAME IS THE ACCOUNT. It reads two ways on the page — it may be
  // the account, or a role somebody wrote without a suffix — and this used to
  // refuse both readings and name nothing. The owner of the configuration
  // settled it on 2026-08-24: a profile written short is written short ON
  // PURPOSE, for the account used often enough to be worth a short name.
  //
  // Refusing cost more than being wrong here would: the accounts carrying a
  // hand-written alias are the ones used daily, so the naming fell silent
  // exactly where it was wanted. Measured on a real configuration, this reading
  // named 3 more accounts of 97 and changed none of the 91 already named.
  it("names the account after the profile written shorter than the rest", async () => {
    const result = await run([
      manual(
        account("111111111111", "acme-prod", "acme-prod-admin") +
          account("222222222222", "beta-one", "beta-two"),
      ),
    ]);
    const output = (result.payload as { output?: string }).output ?? "";

    expect(output).toContain("aws_account_name = beta");
    expect(output).toMatch(/^aws_account_name = acme-prod$/m);
  });

  // NO DISAGREEMENT MEANS NO EVIDENCE. One profile on its own says nothing
  // about which part of its name is the account and which is the role, and
  // taking the whole thing would put the role on the tab strip.
  it("names no account when there is nothing to compare against", async () => {
    const result = await run([
      manual("[prod-admin]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
    ]);
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.output).toContain("[profile prod-admin]");
    expect(payload.output).not.toContain("aws_account_name");
  });

  // ...and passes through what the source already said, without the hook
  // having to do anything: the values are copied.
  it("keeps an account name the configuration already carries", async () => {
    const result = await run([
      manual(
        "[prod-admin]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n" +
          "aws_account_name = Acme-Production\n",
      ),
    ]);
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.output).toContain("aws_account_name = Acme-Production");
  });

  // NAMING THE ACCOUNTS YOURSELF is a line in the defaults block, which is
  // also the one place a reader has to be able to find. The two tests above
  // cannot see it: one is satisfied by the values being copied and the other
  // by nothing happening.
  it("takes an account name from a line added to the defaults", async () => {
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce: "default-script-account-name",
      type: "RUN_SCRIPT",
      payload: {
        functionSource: DEFAULT_SCRIPT_SOURCE.replace(
          "    role_name_display: displayName,",
          "    role_name_display: displayName,\n" +
            "    aws_account_name: (profile) => {\n" +
            "      const account = arw.roleOf(profile);\n" +
            "      return account && profile.name.endsWith(account.roleName)\n" +
            '        ? profile.name.slice(0, -account.roleName.length).replace(/[-_. ]+$/, "")\n' +
            "        : null;\n" +
            "    },",
        ),
        sources: [
          sourceOf({
            providerId: "manual",
            kind: "manual",
            text: "[Acme-Prod-Admin]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n",
          }),
        ],
        previousIni: "",
      },
    });
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.kind).toBe("output");
    expect(payload.output).toContain("aws_account_name = Acme-Prod");
  });

  // NO DISAGREEMENT MEANS NO EVIDENCE. One profile on its own says nothing
  // about which part of its name is the account and which is the role, and
  // taking the whole thing would put the role on the tab strip.
  it("names no account when there is nothing to compare against", async () => {
    const result = await run([
      manual("[prod-admin]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
    ]);
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.output).toContain("[profile prod-admin]");
    expect(payload.output).not.toContain("aws_account_name");
  });

  // ...and passes through what the source already said, without the hook
  // having to do anything: the values are copied.
  it("keeps an account name the configuration already carries", async () => {
    const result = await run([
      manual(
        "[prod-admin]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n" +
          "aws_account_name = Acme-Production\n",
      ),
    ]);
    const payload = result.payload as { kind: string; output?: string };

    expect(payload.output).toContain("aws_account_name = Acme-Production");
  });

  // THE HOOK ITSELF, which the two above cannot see: one of them is satisfied
  // by the values being copied and the other by nothing happening. This is the

  // A payload that is neither INI nor a listing this script knows must not take
  // the whole configuration down with it.
  it("ignores a payload it cannot read rather than failing the run", async () => {
    const output = await outputOf([
      manual("[prod]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
      { providerId: "alpha", kind: "s3", text: "}{ not anything" },
    ]);

    expect(output).toContain("[profile prod]");
  });

  // AND SAYS SO, in the one place anybody would look.
  //
  // A source that produces no profiles is not an error, and the read that
  // failed keeps its diagnostics to itself, so an object published in an
  // unexpected shape otherwise goes missing without a word. The default logs
  // it instead — left running rather than commented out, so that by the time
  // somebody wonders where their profiles went, the answer is already in the
  // console. It only reaches here when the INI reader could not read the
  // payload, so a configuration of INIs never sees it.
  it("says what it could not read, and shows what arrived", async () => {
    const logged: unknown[][] = [];
    const spy = vi
      .spyOn(console, "log")
      .mockImplementation((...args: unknown[]) => {
        logged.push(args);
      });

    try {
      await outputOf([
        manual("[prod]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
        { providerId: "alpha", kind: "s3", text: '{"roles":[]}' },
      ]);
    } finally {
      spy.mockRestore();
    }

    expect(logged.map((entry) => String(entry[0])).join("\n")).toContain(
      "parseSource",
    );
    // The source itself, not a summary of it: writing the parser means looking
    // at what arrived.
    expect(logged.at(-1)?.[1]).toMatchObject({
      providerId: "alpha",
      text: '{"roles":[]}',
    });
  });

  // Determinism is checked by the extension itself — a script that answers
  // differently twice is refused — so the default has to be stable.
  it("produces the same text twice for the same input", async () => {
    const sources = [
      manual("[prod]\nrole_arn = arn:aws:iam::222222222222:role/Admin\n"),
    ];

    expect(await outputOf(sources)).toBe(await outputOf(sources));
  });
});

describe("Knowing whether it is still the default", () => {
  // Compared on the text rather than a stored flag: a flag would go on claiming
  // the script was untouched after an edit, and would go on claiming it was
  // edited after the default was pasted back.
  it("recognises the shipped text, and only that", () => {
    expect(isDefaultScriptSource(DEFAULT_SCRIPT_SOURCE)).toBe(true);
    expect(isDefaultScriptSource(`\n${DEFAULT_SCRIPT_SOURCE}\n`)).toBe(true);
    expect(
      isDefaultScriptSource(
        DEFAULT_SCRIPT_SOURCE.replace("return null;", "return 1;"),
      ),
    ).toBe(false);
    expect(isDefaultScriptSource("")).toBe(false);
  });
});

// THE SAVE HAS TO WORK ON THE SCRIPT WE SHIP.
//
// A save used to run the editor's contents against an invented sample first,
// and that sample produced no profiles — while this script reports "nothing was
// produced" as an error, deliberately, because an empty configuration with no
// explanation is the worst answer a script can give. Pressing save on
// an untouched editor answered SCRIPT_RESULT_INVALID (2026-08-05).
//
// The sample is gone: a script is now judged on the reader's own sources, which
// is the only input that can show it does what they meant. What stays here is
// the part that was always true — this script produces something from an
// ordinary INI, display name included.
describe("What the default script produces from one profile", () => {
  it("names it with the account and the profile name", async () => {
    const output = await outputOf([
      manual(
        [
          "[profile sample]",
          "aws_account_id = 000000000000",
          "role_name = SampleRole",
          "",
        ].join("\n"),
      ),
    ]);

    expect(output).toContain("[profile sample]");
    expect(output).toContain("role_name_display = 000000000000 / sample");
  });
});
