import { describe, expect, it } from "vitest";

import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import {
  distinctIdentityCenterConnections,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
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
