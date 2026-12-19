import { describe, expect, it } from "vitest";

import {
  derivedS3Problem,
  identityCenterConnectionsOfIni,
} from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  pendingIniProviders,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";

const settings: ProviderIntegrationSettings = {
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers: [],
};

const manualOf = (urlLine: string, more: string[] = []): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    urlLine,
    ...more,
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
  ].join("\n");

const parsedOf = (text: string) => parseIni(text, "tolerant");

describe("a bad variable in the S3 key is reported when the manual configuration is enabled", () => {
  it.each([
    ["s3://example-config-bucket/users/{bogus}/a.ini", "{bogus}"],
    ["s3://example-config-bucket/users/{sso_attr:}/a.ini", "{sso_attr:}"],
    [
      "s3://example-config-bucket/users/{sso_user_name/roles.ini",
      "{sso_user_name/roles.ini",
    ],
    [
      "https://example-config-bucket.s3.us-east-1.amazonaws.com/users/%7Bbogus%7D/a.ini",
      "{bogus}",
    ],
  ])("%s is key-variable-invalid with token %s", (url, token) => {
    const parsed = parsedOf(
      manualOf(`sws_s3_url = ${url}`, [
        "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
      ]),
    );

    expect(identityCenterConnectionsOfIni(parsed)[0].s3).toStrictEqual({
      kind: "invalid",
      problem: "key-variable-invalid",
      token,
    });
    expect(refreshDerivedProviders(settings, parsed).problems).toStrictEqual([
      { sessionName: "corp", problem: "key-variable-invalid", token },
    ]);
    expect(pendingIniProviders(settings, parsed)).toStrictEqual([]);
  });

  it("reports the variable before a missing profile or an unsupported region", () => {
    const missingProfile = parsedOf(
      manualOf("sws_s3_url = s3://example-config-bucket/users/{bogus}/a.ini"),
    );
    expect(
      refreshDerivedProviders(settings, missingProfile).problems,
    ).toStrictEqual([
      {
        sessionName: "corp",
        problem: "key-variable-invalid",
        token: "{bogus}",
      },
    ]);

    const badRegion = parsedOf(
      manualOf("sws_s3_url = s3://example-config-bucket/users/{bogus}/a.ini", [
        "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
        "sws_s3_region = us-gov-west-1",
      ]),
    );
    expect(refreshDerivedProviders(settings, badRegion).problems).toStrictEqual(
      [
        {
          sessionName: "corp",
          problem: "key-variable-invalid",
          token: "{bogus}",
        },
      ],
    );
  });

  it("keeps the URL check ahead of the variable check", () => {
    const parsed = parsedOf(
      manualOf("sws_s3_url = ftp://example-config-bucket/{bogus}"),
    );

    expect(identityCenterConnectionsOfIni(parsed)[0].s3).toStrictEqual({
      kind: "invalid",
      problem: "url-invalid",
    });
  });

  it("reports a missing identity when the key has no bad variable", () => {
    const parsed = parsedOf(
      manualOf(
        "sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/a.ini",
      ),
    );

    expect(refreshDerivedProviders(settings, parsed).problems).toStrictEqual([
      { sessionName: "corp", problem: "pattern-incomplete" },
    ]);
  });

  it("keeps a well-formed attribute variable such as {sso_attr:Zzz} declared", () => {
    const parsed = parsedOf(
      manualOf(
        "sws_s3_url = s3://example-config-bucket/users/{sso_attr:Zzz}/roles.ini",
        ["sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole"],
      ),
    );

    expect(identityCenterConnectionsOfIni(parsed)[0].s3).toMatchObject({
      kind: "declared",
      source: { key: "users/{sso_attr:Zzz}/roles.ini" },
    });
    expect(refreshDerivedProviders(settings, parsed).problems).toStrictEqual(
      [],
    );
    expect(
      pendingIniProviders(settings, parsed).map(
        (connection) => connection.sessionName,
      ),
    ).toStrictEqual(["corp"]);
  });

  it("builds the problem from the session name, the problem and only the token it carries", () => {
    expect(
      derivedS3Problem("corp", {
        kind: "invalid",
        problem: "key-variable-invalid",
        token: "{x}",
      }),
    ).toStrictEqual({
      sessionName: "corp",
      problem: "key-variable-invalid",
      token: "{x}",
    });
    expect(
      derivedS3Problem("corp", { kind: "invalid", problem: "region-invalid" }),
    ).toStrictEqual({ sessionName: "corp", problem: "region-invalid" });
  });
});
