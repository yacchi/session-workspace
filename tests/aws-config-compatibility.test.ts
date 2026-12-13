import { describe, expect, it } from "vitest";

import { IniParseError, parseIni, formatIni } from "../src/domain/ini";

// WHAT AWS ITSELF DOES WITH A .aws/config, pinned case by case.
//
// Every expectation here was measured on 2026-08-06 by feeding the same input
// to `botocore.configloader.raw_config_parse` (botocore 1.43.65) — the function
// the AWS CLI and every boto3 program reads the file with. The raw results are
// in spec/observations/2026-08-06-aws-config-ini.md.
//
// This matters more than an ordinary parser test because the file is SHARED.
// A reader who writes one `.aws/config` and points both the AWS CLI and this
// extension at it will not accept "they disagree about what your value is" as
// an answer, and would have no way to find out which of the two is wrong.
//
// Where this parser deliberately differs, the case says so and says why.

const values = (text: string, profile = "default") => {
  const found = parseIni(text, "tolerant").profiles.find(
    (entry) => entry.name === profile,
  );
  if (!found) throw new Error(`no profile ${profile}`);
  return found.values;
};

describe("what a value is", () => {
  it("keeps an inline # or ; — a comment is a whole line", () => {
    expect(values("[default]\nregion = us-east-1 # trailing\n").region).toBe(
      "us-east-1 # trailing",
    );
    expect(values("[default]\nregion = us-east-1 ; trailing\n").region).toBe(
      "us-east-1 ; trailing",
    );
  });

  it("drops a line that begins with # or ;", () => {
    expect(
      values("[default]\n# a comment\n; another\nregion = us-east-1\n"),
    ).toEqual({ region: "us-east-1" });
  });

  it("keeps quote characters, because they are part of the value", () => {
    expect(values('[default]\nregion = "us-east-1"\n').region).toBe(
      '"us-east-1"',
    );
    expect(values("[default]\nregion = 'us-east-1'\n").region).toBe(
      "'us-east-1'",
    );
    // An unpaired quote is a value beginning with a quote, not a defect.
    expect(values('[default]\nregion = "unclosed\n').region).toBe('"unclosed');
  });

  it("trims the ends and keeps the middle", () => {
    expect(values("[default]\nregion = us-east-1   \n").region).toBe(
      "us-east-1",
    );
    expect(values("[default]\nkey = a=b\n").key).toBe("a=b");
    expect(values("[default]\nregion =\n").region).toBe("");
  });
});

describe("how a setting is written", () => {
  it("accepts : as well as =", () => {
    expect(values("[default]\nregion: us-east-1\n").region).toBe("us-east-1");
  });

  it("folds the key to lower case and leaves the value alone", () => {
    expect(values("[default]\nRegion = US-East-1\n")).toEqual({
      region: "US-East-1",
    });
  });
});

describe("sections", () => {
  it("reads [default] without a type word, and [profile x] with one", () => {
    const parsed = parseIni("[default]\nregion = a\n[profile x]\nregion = b\n");
    expect(parsed.profiles.map((entry) => entry.name)).toEqual([
      "default",
      "x",
    ]);
  });

  it("does not treat [Profile x] as a profile", () => {
    // AWS reads this as a section literally named "Profile x", which nothing
    // consumes. Accepting it would let somebody write a profile that works here
    // and silently does nothing in their CLI.
    const parsed = parseIni("[default]\nregion = a\n[Profile x]\nregion = b\n");
    expect(parsed.profiles.map((entry) => entry.name)).toEqual([
      "default",
      "Profile x",
    ]);
  });

  it("reads [default] as a profile, and writes it back without the type word", () => {
    const parsed = parseIni("[default]\nregion = a\n[profile x]\nregion = b\n");
    expect(parsed.profiles[0].name).toBe("default");
    expect(formatIni(parsed)).toContain("[default]");
    expect(formatIni(parsed)).not.toContain("[profile default]");
  });

  it("takes a bare header as a profile, which AWS does not — on purpose", () => {
    // In a .aws/config, `[A]` is not a profile at all: AWS keeps it as a region
    // of the file nothing reads (measured 2026-08-06). This parser also reads
    // AESR-format INI, where the bare form IS the profile, so it accepts both
    // spellings — see spec/aws-config-ini-仕様.md §4.3b.
    expect(parseIni("[A]\nrole_name = x\n").profiles[0].name).toBe("A");

    // Which makes the two spellings one profile, so writing both is writing the
    // same name twice. AWS does not call that a duplicate, because there the
    // pair never forms. Here it is one, and it is reported as one: the second
    // header merges into the first and the reader is told which line did it.
    const bare = parseIni("[profile A]\nrole_name = x\n[A]\nrole_name = y\n");
    expect(bare.profiles.map((entry) => entry.name)).toEqual(["A"]);
    expect(bare.profiles[0].values.role_name).toBe("x");
    expect(bare.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "A",
        message: "Duplicate section merged into the first occurrence.",
        line: 3,
      },
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "A",
        key: "role_name",
        message: "Duplicate key kept the first value.",
        line: 4,
      },
    ]);

    const both = parseIni(
      "[default]\nregion = a\n[profile default]\nregion = b\n",
    );
    expect(both.profiles.map((entry) => entry.name)).toEqual(["default"]);
    expect(both.profiles[0].values.region).toBe("a");
    expect(
      both.diagnostics.map((entry) => ({
        message: entry.message,
        line: entry.line,
      })),
    ).toEqual([
      {
        message: "Duplicate section merged into the first occurrence.",
        line: 3,
      },
      { message: "Duplicate key kept the first value.", line: 4 },
    ]);
    expect(both.diagnostics.every((entry) => entry.severity === "error")).toBe(
      true,
    );
  });

  it("reads the name up to the first ], and ignores what follows", () => {
    // Measured 2026-08-06: `[default] trailing` is the profile `default`. This
    // parser used to require the line to END with `]`, so that header cost the
    // reader every profile in the file.
    expect(parseIni("[default] trailing\nregion = x\n").profiles[0].name).toBe(
      "default",
    );
  });

  it("takes punctuation in a section name, because AWS does", () => {
    // A quote or a bracket in a header is not a defect — AWS hands back
    // `profile "quoted"` and `profile a[b` without complaint. Refusing a whole
    // configuration over a punctuation mark is the same defect as refusing it
    // over one malformed line.
    expect(parseIni('[profile "quoted"]\nregion = x\n').profiles[0].name).toBe(
      '"quoted"',
    );
    expect(parseIni("[profile a[b]\nregion = x\n").profiles[0].name).toBe(
      "a[b",
    );
  });

  it("takes a bracket in a key", () => {
    // `[` only starts a section at the start of a line; in a key it is an
    // ordinary character, and AWS reads `foo[1]` as one.
    expect(values("[default]\nfoo[1] = x\n")["foo[1]"]).toBe("x");
  });

  it("accepts a name with a space in it", () => {
    // The reference guide says names may not contain spaces; the implementation
    // takes them anyway. The file on the reader's disk is what matters.
    expect(parseIni("[profile foo bar]\nregion = a\n").profiles[0].name).toBe(
      "foo bar",
    );
  });

  it("keeps sso-session and services out of the profile list", () => {
    const parsed = parseIni(
      "[profile dev]\nsso_session = my-sso\n" +
        "[sso-session my-sso]\nsso_region = us-east-1\n",
    );
    expect(parsed.profiles.map((entry) => entry.name)).toEqual(["dev"]);
    expect(parsed.sections.map((entry) => [entry.type, entry.name])).toEqual([
      ["sso-session", "my-sso"],
    ]);
  });
});

describe("a setting whose value is a group of settings", () => {
  it("keeps an indented group out of the parent", () => {
    // This is the case that made the parser grow keys onto a profile that AWS
    // never put there: `max_concurrent_requests` used to sit beside `region`.
    const [profile] = parseIni(
      "[profile test]\nregion = us-west-2\ns3 =\n" +
        "    max_concurrent_requests=10\n    max_queue_size=1000\n",
    ).profiles;

    expect(profile.values).toEqual({ region: "us-west-2" });
    expect(profile.subsections).toEqual({
      s3: { max_concurrent_requests: "10", max_queue_size: "1000" },
    });
  });

  it("reads the services form the same way", () => {
    const parsed = parseIni(
      "[profile dev]\nservices = local\n\n" +
        "[services local]\ndynamodb = \n  endpoint_url = http://localhost:8000\n",
    );
    expect(parsed.sections[0].subsections).toEqual({
      dynamodb: { endpoint_url: "http://localhost:8000" },
    });
  });

  it("leaves an empty value alone when nothing is indented under it", () => {
    // `region =` and `s3 =` are the same line until the NEXT line decides.
    const [profile] = parseIni("[default]\nregion =\nrole_name = x\n").profiles;
    expect(profile.values).toEqual({ region: "", role_name: "x" });
    expect(profile.subsections).toEqual({});
  });

  it("survives a write and a re-read", () => {
    const source =
      "[profile test]\nregion = us-west-2\ns3 =\n    max_concurrent_requests=10\n";
    const once = parseIni(source);
    const twice = parseIni(formatIni(once));
    expect(twice.profiles[0].values).toEqual(once.profiles[0].values);
    expect(twice.profiles[0].subsections).toEqual(once.profiles[0].subsections);
  });
});

describe("what AWS refuses and this accepts", () => {
  it("reads a file that begins with a byte order mark", () => {
    // AWS refuses it outright (measured 2026-08-06) — the BOM lands inside the
    // first section header and the parse fails. A file saved by a Windows
    // editor is not a broken file, and there is nothing for the reader to fix
    // in a character they cannot see.
    expect(
      parseIni("\uFEFF[default]\nregion = us-east-1\n").profiles[0].name,
    ).toBe("default");
  });

  it("keeps a non-ASCII name and value, as AWS's own parser does", () => {
    // The reference guide says these files hold ASCII only; the implementation
    // takes UTF-8 without comment, and so does this.
    const parsed = parseIni("[profile 本番]\nregion = 東京\n");
    expect(parsed.profiles[0].name).toBe("本番");
    expect(parsed.profiles[0].values.region).toBe("東京");
  });
});

describe("where this parser deliberately differs", () => {
  it("recovers from a duplicate instead of refusing the file, whoever wrote it", () => {
    // AWS refuses the WHOLE FILE for a duplicate key or section (measured
    // 2026-08-06). This parser keeps the file and reports the duplicate.
    //
    // The difference is not leniency, it is where the answer goes: botocore is
    // a library with nowhere to put a partial result, so refusing is the only
    // honest thing it can do. This extension has a page that can name the line
    // and still hand back the other profiles, and dropping forty working ones
    // over one typo is not rigour.
    //
    // Both modes recover; only the severity differs, because that is the one
    // thing the modes actually know — whether the reader can fix the file.
    const duplicated = "[default]\nregion = first\nregion = second\n";
    const strict = parseIni(duplicated, "strict");
    expect(strict.profiles[0].values.region).toBe("first");
    expect(strict.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "default",
        key: "region",
        message: "Duplicate key kept the first value.",
        line: 3,
      },
    ]);

    const tolerant = parseIni(duplicated, "tolerant");
    expect(values(duplicated).region).toBe("first");
    expect(tolerant.diagnostics).toEqual([
      {
        severity: "warning",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "default",
        key: "region",
        message: "Duplicate key kept the first value.",
        line: 3,
      },
    ]);
  });

  it("refuses a file holding no profile at all", () => {
    // AWS returns an empty result and lets the caller decide. This extension IS
    // the caller, and activating a configuration with nothing to switch to
    // would look to the reader like it had worked.
    expect(() =>
      parseIni("[sso-session my-sso]\nsso_region = us-east-1\n"),
    ).toThrow(IniParseError);
  });
});

describe("the sso-session an Identity Center connection can be read from", () => {
  it("carries every value the connection needs", () => {
    // The four settings a provider needs are all here, which is what makes
    // "paste your .aws/config" a complete answer rather than a head start.
    const parsed = parseIni(
      "[profile dev]\nsso_session = my-sso\nsso_account_id = 111122223333\n" +
        "sso_role_name = SampleRole\n\n" +
        "[sso-session my-sso]\nsso_region = us-east-1\n" +
        "sso_start_url = https://example.awsapps.com/start\n",
    );
    const [profile] = parsed.profiles;
    const [session] = parsed.sections;

    expect(profile.values.sso_session).toBe("my-sso");
    expect(profile.values.sso_account_id).toBe("111122223333");
    expect(profile.values.sso_role_name).toBe("SampleRole");
    expect(session.values.sso_region).toBe("us-east-1");
    expect(session.values.sso_start_url).toBe(
      "https://example.awsapps.com/start",
    );
  });
});
