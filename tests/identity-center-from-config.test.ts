import { describe, expect, it } from "vitest";

import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import {
  distinctIdentityCenterConnections,
  type DerivedIdentityCenterConnection,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
  sessionDeclaresProvider,
  sessionProblems,
  sessionSourceKinds,
  sessionUsable,
} from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";

// The two values an Identity Center connection needs are two values AWS
// already defines, and a reader who uses the AWS CLI has already written both
// down in a `[sso-session …]`. Measured against botocore 1.43.65 on 2026-08-06
// — the shapes here are the shapes AWS itself parses
// (spec/aws-config-ini-仕様.md §2.2).

const connectionsOf = (ini: string) =>
  identityCenterConnectionsOfIni(parseIni(ini, "tolerant"));

describe("reading an Identity Center connection out of a pasted .aws/config", () => {
  it("takes the whole connection from the session, and nothing from the profiles", () => {
    const found = connectionsOf(
      [
        "[profile dev]",
        "sso_session = my-sso",
        "sso_account_id = 111122223333",
        "sso_role_name = SampleRole",
        "",
        "[sso-session my-sso]",
        "sso_region = us-east-1",
        "sso_start_url = https://example.awsapps.com/start",
      ].join("\n"),
    );

    expect(found).toEqual([
      {
        deployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
        sessionName: "my-sso",
        s3: { kind: "none" },
        sources: { kind: "none" },
        tags: { kind: "none" },
      },
    ]);
  });

  it("reads one connection per session, however many profiles name it", () => {
    // The ordinary shape of a real file: one session, one profile per account.
    // Those profiles pick a permission set INSIDE the one connection; they are
    // not connections of their own, and deriving one each would demand a
    // sign-in per account for a single Identity Center.
    const found = connectionsOf(
      [
        "[sso-session corp]",
        "sso_region = ap-northeast-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile prod]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = Admin",
        "",
        "[profile staging]",
        "sso_session = corp",
        "sso_account_id = 222222222222",
        "sso_role_name = ReadOnly",
      ].join("\n"),
    );

    expect(found.map((entry) => entry.sessionName)).toEqual(["corp"]);
    expect(found.map((entry) => entry.deployment.startUrl)).toEqual([
      "https://example.awsapps.com/start",
    ]);
  });

  it("reports a session no profile names, because it is a connection all the same", () => {
    // Which permission set to read a source as is a later question, and often
    // one nobody asks: signing in needs no profile at all.
    expect(
      connectionsOf(
        [
          "[sso-session lonely]",
          "sso_region = us-east-1",
          "sso_start_url = https://example.awsapps.com/start",
          "",
          // A profile unrelated to the session: the file has to hold one for
          // the parser to accept it at all, and it names no session.
          "[profile elsewhere]",
          "region = us-east-1",
        ].join("\n"),
      ),
    ).toEqual([
      {
        deployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
        sessionName: "lonely",
        s3: { kind: "none" },
        sources: { kind: "none" },
        tags: { kind: "none" },
      },
    ]);
  });

  it("says nothing about a configuration that describes no connection", () => {
    // An AESR-style file: role_arn and source_profile, no Identity Center.
    expect(
      connectionsOf(
        [
          "[profile base]",
          "aws_account_id = 111111111111",
          "role_name = Bootstrap",
          "",
          "[profile admin]",
          "source_profile = base",
          "role_arn = arn:aws:iam::222222222222:role/Admin",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("says nothing about a connection the file only half describes", () => {
    // A HALF-DESCRIBED CONNECTION IS NOT A CONNECTION WITH A HOLE IN IT.
    // Reporting one would put the reader in front of a form they never asked
    // for and cannot complete from what they pasted.
    const cases = [
      // names a session the file does not define
      [
        "[profile dev]",
        "sso_session = missing",
        "sso_account_id = 111122223333",
        "sso_role_name = SampleRole",
      ],
      // the session has no start URL
      [
        "[profile dev]",
        "sso_session = my-sso",
        "sso_account_id = 111122223333",
        "sso_role_name = SampleRole",
        "[sso-session my-sso]",
        "sso_region = us-east-1",
      ],
      // the session has no region
      [
        "[profile dev]",
        "sso_session = my-sso",
        "sso_account_id = 111122223333",
        "sso_role_name = SampleRole",
        "[sso-session my-sso]",
        "sso_start_url = https://example.awsapps.com/start",
      ],
    ];
    for (const lines of cases) {
      expect(connectionsOf(lines.join("\n"))).toEqual([]);
    }
  });

  it("says nothing about a value AWS would take and this extension would not", () => {
    // The validators here are the ones the connection editor applies, so
    // anything reported can be stored as it stands. A region AWS's own parser
    // is happy to hand over as a string is the clearest case.
    expect(
      connectionsOf(
        [
          "[profile dev]",
          "sso_session = my-sso",
          "sso_account_id = 111122223333",
          "sso_role_name = SampleRole",
          "[sso-session my-sso]",
          "sso_region = Us-East-1!",
          "sso_start_url = https://example.awsapps.com/start",
        ].join("\n"),
      ),
    ).toEqual([]);

    // And a start URL that is not one.
    expect(
      connectionsOf(
        [
          "[profile dev]",
          "sso_session = my-sso",
          "sso_account_id = 111122223333",
          "sso_role_name = SampleRole",
          "[sso-session my-sso]",
          "sso_region = us-east-1",
          "sso_start_url = not-a-url",
        ].join("\n"),
      ),
    ).toEqual([]);
  });

  it("is not confused by a profile whose name matches a session's", () => {
    // `[sso-session x]` and `[profile x]` are different sections that may
    // legitimately share a name; the parser keeps them apart and so does this.
    const found = connectionsOf(
      [
        "[sso-session dev]",
        "sso_region = us-east-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile dev]",
        "sso_session = dev",
        "sso_account_id = 111122223333",
        "sso_role_name = SampleRole",
      ].join("\n"),
    );

    expect(found).toHaveLength(1);
    expect(found[0].sessionName).toBe("dev");
  });
});

describe("an S3 source declared in an [sso-session]", () => {
  const U =
    "sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini";
  const A = "sws_s3_account_id = 210987654321";
  const R = "sws_s3_role_name = ExampleReader";
  const P = [A, R];

  const corp = (extra: string[], region = "us-east-1"): string =>
    [
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      `sso_region = ${region}`,
      ...extra,
      "",
      "[profile reader]",
      "sso_session = corp",
      "sso_account_id = 210987654321",
      "sso_role_name = ExampleReader",
    ].join("\n");

  const s3Of = (extra: string[], region?: string) =>
    connectionsOf(corp(extra, region))[0]?.s3;

  const source = {
    region: "us-east-1",
    bucket: "example-config-bucket",
    key: "users/{sso_attr:localpart}/roles.ini",
    accountId: "210987654321",
    rolePatterns: ["ExampleReader"],
  };

  it("is none when the session declares no S3 key", () => {
    expect(s3Of([])).toEqual({ kind: "none" });
  });

  it("reads the bucket and key, with the region of the session and the account and patterns", () => {
    expect(s3Of([U, ...P])).toEqual({ kind: "declared", source });
  });

  it("prefers sws_s3_region over the session's region", () => {
    expect(s3Of([U, ...P, "sws_s3_region = eu-west-1"])).toEqual({
      kind: "declared",
      source: { ...source, region: "eu-west-1" },
    });
  });

  it("takes the region of an https URL over sws_s3_region", () => {
    expect(
      s3Of([
        "sws_s3_url = https://example-config-bucket.s3.ap-northeast-1.amazonaws.com/roles.ini",
        "sws_s3_region = eu-west-1",
        ...P,
      ]),
    ).toEqual({
      kind: "declared",
      source: { ...source, region: "ap-northeast-1", key: "roles.ini" },
    });
  });

  it("matches the key names regardless of case", () => {
    expect(
      s3Of([
        "SWS_S3_URL = s3://example-config-bucket/roles.ini",
        "SWS_S3_ACCOUNT_ID = 210987654321",
        "SWS_S3_ROLE_NAME = ExampleReader",
      ]),
    ).toEqual({
      kind: "declared",
      source: { ...source, key: "roles.ini" },
    });
  });

  it.each([
    [
      "an unknown sws_s3_ key",
      [U, ...P, "sws_s3_bucket = x"],
      undefined,
      "key-unknown",
    ],
    [
      "an unknown key, ahead of a bad URL",
      ["sws_s3_bucket = x", "sws_s3_url = nope"],
      undefined,
      "key-unknown",
    ],
    ["an empty URL", ["sws_s3_url =", ...P], undefined, "url-invalid"],
    [
      "a URL that is not S3",
      ["sws_s3_url = https://example.com/roles.ini", ...P],
      undefined,
      "url-invalid",
    ],
    [
      "a non-commercial sws_s3_region",
      [U, ...P, "sws_s3_region = us-gov-west-1"],
      undefined,
      "region-invalid",
    ],
    [
      "an invalid sws_s3_region",
      [U, ...P, "sws_s3_region = Not-A-Region"],
      undefined,
      "region-invalid",
    ],
    [
      "an empty sws_s3_region",
      [U, ...P, "sws_s3_region ="],
      undefined,
      "region-invalid",
    ],
    [
      "a non-commercial session region",
      [U, ...P],
      "us-gov-west-1",
      "region-invalid",
    ],
    ["no account and no permission set", [U], undefined, "pattern-incomplete"],
    ["only the account", [U, A], undefined, "pattern-incomplete"],
    ["only the permission set", [U, R], undefined, "pattern-incomplete"],
    [
      "an account that is not 12 digits",
      [U, "sws_s3_account_id = 12345", R],
      undefined,
      "pattern-invalid",
    ],
    [
      "a pattern with a character a permission set name cannot have",
      [U, A, "sws_s3_role_name = Example/Reader"],
      undefined,
      "pattern-invalid",
    ],
    [
      "more patterns than the limit",
      [U, A, `sws_s3_role_name = ${"A,".repeat(8)}A`],
      undefined,
      "pattern-invalid",
    ],
    [
      "the retired sws_s3_profile",
      [U, "sws_s3_profile = reader"],
      undefined,
      "profile-retired",
    ],
    [
      "the retired sws_s3_profile beside the new keys",
      [U, ...P, "sws_s3_profile = reader"],
      undefined,
      "profile-retired",
    ],
  ] as const)("is invalid with %s", (_label, extra, region, problem) => {
    expect(s3Of([...extra], region)).toEqual({ kind: "invalid", problem });
  });

  it("reads several patterns, left to right", () => {
    expect(s3Of([U, A, "sws_s3_role_name = User*, GroupExample"])).toEqual({
      kind: "declared",
      source: { ...source, rolePatterns: ["User*", "GroupExample"] },
    });
  });

  it("is an organization entry when it has an account and permission set but no URL", () => {
    expect(s3Of([...P])).toEqual({
      kind: "organization",
      accountId: "210987654321",
      rolePatterns: ["ExampleReader"],
    });
  });

  it("reads several patterns of an organization entry, left to right", () => {
    expect(s3Of([A, "sws_s3_role_name = User*, GroupExample"])).toEqual({
      kind: "organization",
      accountId: "210987654321",
      rolePatterns: ["User*", "GroupExample"],
    });
  });

  it("reads the key names of an organization entry regardless of case", () => {
    expect(
      s3Of([
        "SWS_S3_ACCOUNT_ID = 210987654321",
        "SWS_S3_ROLE_NAME = ExampleReader",
      ]),
    ).toEqual({
      kind: "organization",
      accountId: "210987654321",
      rolePatterns: ["ExampleReader"],
    });
  });

  it.each([
    ["only the account, with no URL", [A], "pattern-incomplete"],
    ["only the permission set, with no URL", [R], "pattern-incomplete"],
    [
      "an empty account, with no URL",
      ["sws_s3_account_id =", R],
      "pattern-incomplete",
    ],
    [
      "an account that is not 12 digits, with no URL",
      ["sws_s3_account_id = 12345", R],
      "pattern-invalid",
    ],
    [
      "a pattern with a character a permission set name cannot have, with no URL",
      [A, "sws_s3_role_name = Example/Reader"],
      "pattern-invalid",
    ],
    [
      "an unknown sws_s3_ key beside the account and permission set",
      ["sws_s3_bucket = x", A, R],
      "key-unknown",
    ],
    [
      "an empty sws_s3_url beside the account and permission set",
      ["sws_s3_url =", A, R],
      "url-invalid",
    ],
    [
      "an sws_s3_region beside the account and permission set",
      ["sws_s3_region = eu-west-1", A, R],
      "url-invalid",
    ],
    [
      "an sws_s3_profile beside the account and permission set",
      ["sws_s3_profile = reader", A, R],
      "url-invalid",
    ],
  ] as const)("is invalid with %s", (_label, extra, problem) => {
    expect(s3Of([...extra])).toEqual({ kind: "invalid", problem });
  });

  it("is not reported at all when the session itself is skipped", () => {
    expect(connectionsOf(corp([U, ...P], "Us-East-1!"))).toEqual([]);
  });
});

describe("the same connection written twice", () => {
  it("is kept once, the first occurrence", () => {
    // Two sessions spelled differently, pointing at one Identity Center.
    // Signing into it twice buys nothing.
    const found = connectionsOf(
      [
        "[sso-session corp]",
        "sso_region = us-east-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[sso-session corp-again]",
        "sso_region = us-east-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile prod]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = Admin",
      ].join("\n"),
    );

    expect(found).toHaveLength(2);
    const distinct = distinctIdentityCenterConnections(found);
    expect(distinct).toHaveLength(1);
    expect(distinct[0].sessionName).toBe("corp");
  });

  it("counts a different start URL or region as a different connection", () => {
    const found = connectionsOf(
      [
        "[sso-session corp]",
        "sso_region = us-east-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[sso-session other-portal]",
        "sso_region = us-east-1",
        "sso_start_url = https://other.awsapps.com/start",
        "",
        "[sso-session corp-tokyo]",
        "sso_region = ap-northeast-1",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile prod]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = Admin",
      ].join("\n"),
    );

    expect(distinctIdentityCenterConnections(found)).toHaveLength(3);
  });
});

describe("two start URLs that name one Identity Center", () => {
  const deployment = (
    startUrl: string,
    oidcRegion = "us-east-1",
  ): AwsCredentialDeployment => ({
    kind: "identity-center",
    startUrl,
    oidcRegion,
  });

  const examples: [string, string, string, string, boolean][] = [
    [
      "https://example.awsapps.com/start",
      "https://example.awsapps.com/start/",
      "us-east-1",
      "us-east-1",
      true,
    ],
    [
      "https://example.awsapps.com/start",
      "https://example.awsapps.com/start//",
      "us-east-1",
      "us-east-1",
      true,
    ],
    [
      "https://example.awsapps.com/start",
      "https://EXAMPLE.awsapps.com/start",
      "us-east-1",
      "us-east-1",
      true,
    ],
    [
      "https://example.awsapps.com/start",
      "https://example.awsapps.com:443/start",
      "us-east-1",
      "us-east-1",
      true,
    ],
    [
      "https://example.awsapps.com/start",
      "https://other.awsapps.com/start",
      "us-east-1",
      "us-east-1",
      false,
    ],
    [
      "https://example.awsapps.com/start",
      "https://example.awsapps.com/Start",
      "us-east-1",
      "us-east-1",
      false,
    ],
    [
      "https://example.awsapps.com/start/",
      "https://example.awsapps.com/",
      "us-east-1",
      "us-east-1",
      false,
    ],
    [
      "https://example.awsapps.com/start?a=1",
      "https://example.awsapps.com/start",
      "us-east-1",
      "us-east-1",
      false,
    ],
    [
      "https://example.awsapps.com/start",
      "https://example.awsapps.com/start",
      "us-east-1",
      "ap-northeast-1",
      false,
    ],
    ["not a url", "not a url", "us-east-1", "us-east-1", true],
    ["not a url", "not a url/", "us-east-1", "us-east-1", false],
  ];

  it.each(examples)(
    "%s and %s in %s and %s are the same connection: %s",
    (left, right, leftRegion, rightRegion, same) => {
      expect(
        sameIdentityCenterConnection(
          deployment(left, leftRegion),
          deployment(right, rightRegion),
        ),
      ).toBe(same);
      expect(
        sameIdentityCenterConnection(
          deployment(right, rightRegion),
          deployment(left, leftRegion),
        ),
      ).toBe(same);
    },
  );

  it("compares the path case exactly, so /start and /Start are different", () => {
    expect(
      sameIdentityCenterConnection(
        deployment("https://example.awsapps.com/start"),
        deployment("https://example.awsapps.com/Start"),
      ),
    ).toBe(false);
  });

  it("compares the OIDC region exactly, so the same URL in two regions is two connections", () => {
    expect(
      sameIdentityCenterConnection(
        deployment("https://example.awsapps.com/start", "us-east-1"),
        deployment("https://example.awsapps.com/start", "ap-northeast-1"),
      ),
    ).toBe(false);
  });

  it("compares a value URL cannot parse as the raw string, without throwing", () => {
    expect(
      sameIdentityCenterConnection(
        deployment("not a url"),
        deployment("not a url"),
      ),
    ).toBe(true);
    expect(
      sameIdentityCenterConnection(
        deployment("not a url"),
        deployment("not a url/"),
      ),
    ).toBe(false);
  });

  it("keeps the query string, and does not equate a path with the host root", () => {
    expect(
      sameIdentityCenterConnection(
        deployment("https://example.awsapps.com/start?a=1"),
        deployment("https://example.awsapps.com/start"),
      ),
    ).toBe(false);
    expect(
      sameIdentityCenterConnection(
        deployment("https://example.awsapps.com/start/"),
        deployment("https://example.awsapps.com/"),
      ),
    ).toBe(false);
  });

  it("treats a portal-session deployment and an OIDC one of the same URL and region as one connection", () => {
    expect(
      sameIdentityCenterConnection(
        {
          ...deployment("https://example.awsapps.com/start"),
          method: "portal-session",
        },
        deployment("https://example.awsapps.com/start"),
      ),
    ).toBe(true);
  });

  it("keeps the first of two sessions whose start URLs differ only by a trailing slash", () => {
    const found = identityCenterConnectionsOfIni(
      parseIni(
        [
          "[sso-session corp]",
          "sso_region = us-east-1",
          "sso_start_url = https://example.awsapps.com/start",
          "",
          "[sso-session corp-slash]",
          "sso_region = us-east-1",
          "sso_start_url = https://example.awsapps.com/start/",
          "",
          "[profile elsewhere]",
          "region = us-east-1",
        ].join("\n"),
        "tolerant",
      ),
    );

    const distinct = distinctIdentityCenterConnections(found);
    expect(distinct.map((entry) => entry.sessionName)).toEqual(["corp"]);
  });
});

describe("sws_sources and sws_tags on an [sso-session]", () => {
  const U = "sws_s3_url = s3://example-config-bucket/roles.ini";
  const P =
    "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleReader";

  const session = (extra: string[], region = "us-east-1"): string =>
    [
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      `sso_region = ${region}`,
      ...extra,
      "",
      "[profile reader]",
      "sso_session = corp",
      "sso_account_id = 210987654321",
      "sso_role_name = ExampleReader",
    ].join("\n");

  const connectionOf = (
    extra: string[],
    region?: string,
  ): DerivedIdentityCenterConnection => {
    const [found] = connectionsOf(session(extra, region));
    if (found === undefined) {
      throw new Error("the session was not read");
    }
    return found;
  };

  describe("parsing", () => {
    it.each([
      ["no sws_sources", [], { kind: "none" }],
      [
        "sws_sources = identity-center",
        ["sws_sources = identity-center"],
        { kind: "declared", sources: ["identity-center"] },
      ],
      [
        "a mixed-case list with spaces and a duplicate, in canonical order",
        ["sws_sources =  S3 , identity-center ,s3", U, P],
        { kind: "declared", sources: ["identity-center", "s3"] },
      ],
      [
        "an upper-case key",
        ["SWS_SOURCES = s3", U, P],
        { kind: "declared", sources: ["s3"] },
      ],
      [
        "an empty value",
        ["sws_sources ="],
        { kind: "invalid", problem: "sources-empty" },
      ],
      [
        "only commas",
        ["sws_sources = ,"],
        { kind: "invalid", problem: "sources-empty" },
      ],
      [
        "only commas and spaces",
        ["sws_sources =  , "],
        { kind: "invalid", problem: "sources-empty" },
      ],
      [
        "an unknown kind, reported by the first unknown element",
        ["sws_sources = s3, Bogus, other", U, P],
        { kind: "invalid", problem: "sources-unknown", token: "bogus" },
      ],
      [
        "an unknown kind longer than 40 characters, clipped",
        ["sws_sources = " + "x".repeat(45)],
        {
          kind: "invalid",
          problem: "sources-unknown",
          token: "x".repeat(39) + "…",
        },
      ],
      [
        "an unknown kind of exactly 40 characters, kept whole",
        ["sws_sources = " + "x".repeat(40)],
        { kind: "invalid", problem: "sources-unknown", token: "x".repeat(40) },
      ],
      [
        "s3 without an S3 URL",
        ["sws_sources = s3"],
        { kind: "invalid", problem: "sources-s3-without-url" },
      ],
      [
        "s3 with only a region, which is an S3 problem and not a missing URL",
        ["sws_sources = s3", "sws_s3_region = eu-west-1"],
        { kind: "declared", sources: ["s3"] },
      ],
      [
        "s3 with an account and permission set but no URL",
        ["sws_sources = s3", P],
        { kind: "invalid", problem: "sources-s3-without-url" },
      ],
    ] as const)("sources: %s", (_label, extra, expected) => {
      expect(connectionOf([...extra]).sources).toEqual(expected);
    });

    it.each([
      ["no sws_tags", [], { kind: "none" }],
      [
        "an empty sws_tags",
        ["sws_tags ="],
        { kind: "declared", tags: [], invalid: [], overflow: false },
      ],
      [
        "tags in mixed case, with a duplicate",
        ["sws_tags = Prod, team-a, prod"],
        {
          kind: "declared",
          tags: ["prod", "team-a"],
          invalid: [],
          overflow: false,
        },
      ],
      [
        "invalid tags kept apart from the valid ones",
        ["sws_tags = ok, Bad Tag!, -x"],
        {
          kind: "declared",
          tags: ["ok"],
          invalid: ["bad tag!", "-x"],
          overflow: false,
        },
      ],
      [
        "more tags than the limit",
        [
          "sws_tags = " +
            Array.from({ length: 17 }, (_, i) => `tag${i + 1}`).join(", "),
        ],
        {
          kind: "declared",
          tags: Array.from({ length: 16 }, (_, i) => `tag${i + 1}`),
          invalid: [],
          overflow: true,
        },
      ],
    ] as const)("tags: %s", (_label, extra, expected) => {
      expect(connectionOf([...extra]).tags).toEqual(expected);
    });
  });

  describe("resolution", () => {
    it.each([
      [
        "a session with only its base",
        [],
        ["identity-center"],
        true,
        false,
        [],
      ],
      [
        "an S3 URL and profile, with no sws_sources",
        [U, P],
        ["identity-center", "s3"],
        true,
        true,
        [],
      ],
      [
        "an S3 region without a URL",
        ["sws_s3_region = eu-west-1"],
        ["identity-center", "s3"],
        false,
        true,
        [{ sessionName: "corp", problem: "url-invalid" }],
      ],
      [
        "sources that leave S3 out, over a broken S3 region",
        ["sws_sources = identity-center", "sws_s3_region = eu-west-1"],
        ["identity-center"],
        true,
        true,
        [{ sessionName: "corp", problem: "url-invalid" }],
      ],
      [
        "sources that pick S3 alone",
        ["sws_sources = s3", U, P],
        ["s3"],
        true,
        true,
        [],
      ],
      [
        "s3 chosen without a URL",
        ["sws_sources = s3"],
        null,
        false,
        true,
        [{ sessionName: "corp", problem: "sources-s3-without-url" }],
      ],
      [
        "s3 chosen with only a region",
        ["sws_sources = s3", "sws_s3_region = eu-west-1"],
        ["s3"],
        false,
        true,
        [{ sessionName: "corp", problem: "url-invalid" }],
      ],
      [
        "an unknown kind",
        ["sws_sources = bogus"],
        null,
        false,
        true,
        [{ sessionName: "corp", problem: "sources-unknown", token: "bogus" }],
      ],
      [
        "an account and permission set with no URL, an organization entry",
        [P],
        ["identity-center"],
        true,
        true,
        [],
      ],
      [
        "sources that leave S3 out, over an organization entry",
        ["sws_sources = identity-center", P],
        ["identity-center"],
        true,
        true,
        [],
      ],
      [
        "s3 chosen over an organization entry",
        ["sws_sources = s3", P],
        null,
        false,
        true,
        [{ sessionName: "corp", problem: "sources-s3-without-url" }],
      ],
      ["tags alone", ["sws_tags = prod"], ["identity-center"], true, true, []],
    ] as const)("%s", (_label, extra, kinds, usable, declares, problems) => {
      const connection = connectionOf([...extra]);
      expect(sessionSourceKinds(connection)).toEqual(kinds);
      expect(sessionUsable(connection)).toBe(usable);
      expect(sessionDeclaresProvider(connection)).toBe(declares);
      expect(sessionProblems(connection)).toEqual(problems);
    });

    it("counts a session with an empty sws_tags as declaring a provider", () => {
      expect(sessionDeclaresProvider(connectionOf(["sws_tags ="]))).toBe(true);
    });

    it("reports the problems of one session in a fixed order", () => {
      const connection = connectionOf([
        "sws_s3_region = eu-west-1",
        "sws_sources =",
        "sws_tags = " +
          [
            "Y".repeat(45),
            ...Array.from({ length: 17 }, (_, i) => `tag${i + 1}`),
          ].join(", "),
      ]);
      expect(sessionProblems(connection)).toEqual([
        { sessionName: "corp", problem: "url-invalid" },
        { sessionName: "corp", problem: "sources-empty" },
        {
          sessionName: "corp",
          problem: "tags-invalid",
          token: "y".repeat(39) + "…",
        },
        { sessionName: "corp", problem: "tags-overflow" },
      ]);
    });
  });
});
