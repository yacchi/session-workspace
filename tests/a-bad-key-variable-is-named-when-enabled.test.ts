import { describe, expect, it } from "vitest";

import { describeIniSessionProblems } from "../src/application/ini-session-problems";
import { providerCopy } from "../src/application/provider-ui";
import { refreshDerivedProviders } from "../src/domain/derived-identity-center-providers";
import { parseIni } from "../src/domain/ini";
import { SUPPORTED_LOCALES } from "../src/domain/locale";

const corp = (key: string): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    `sws_s3_url = s3://example-config-bucket/${key}`,
    "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
  ].join("\n");

const describeKey = (locale: (typeof SUPPORTED_LOCALES)[number], key: string) =>
  describeIniSessionProblems(
    providerCopy(locale),
    refreshDerivedProviders(
      { schemaVersion: 2, providers: [] },
      parseIni(corp(key)),
    ).problems,
  );

describe("a bad sws_s3_url key variable is named when the manual configuration is enabled", () => {
  it.each(SUPPORTED_LOCALES)("names an unknown variable in %s", (locale) => {
    const text = describeKey(locale, "{bogus}/roles.ini");
    expect(text).toContain("[sso-session corp]");
    expect(text).toContain("{bogus}");
    expect(text).not.toContain("undefined");
  });

  it.each(SUPPORTED_LOCALES)("names an empty sso_attr key in %s", (locale) => {
    const text = describeKey(locale, "{sso_attr:}/roles.ini");
    expect(text).toContain("[sso-session corp]");
    expect(text).toContain("{sso_attr:}");
    expect(text).not.toContain("undefined");
  });

  it.each(SUPPORTED_LOCALES)("names an unclosed brace in %s", (locale) => {
    const text = describeKey(locale, "{sso_user_name/roles.ini");
    expect(text).toContain("[sso-session corp]");
    expect(text).toContain("{sso_user_name/roles.ini");
    expect(text).not.toContain("undefined");
  });

  it.each(SUPPORTED_LOCALES)(
    "stays silent about a valid sso_attr key in %s",
    (locale) => {
      expect(describeKey(locale, "{sso_attr:Zzz}/roles.ini")).toBe("");
    },
  );
});
