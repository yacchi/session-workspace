import { describe, expect, it } from "vitest";

import { sanitizeProviderFailureCode } from "../src/domain/configuration-provider";
import {
  invalidS3KeyVariable,
  resolveS3KeyTemplate,
  s3KeyHasVariables,
  S3_KEY_VARIABLE_FAILURE_CODES,
  s3KeyVariablesOf,
  type S3KeyIdentity,
} from "../src/domain/s3-key-template";

const identity: S3KeyIdentity = {
  email: "user@example.com",
  subject: "user",
  awsAccessAttributes: { team: "ops", "cost.center": "cc-1" },
};

describe("resolveS3KeyTemplate", () => {
  it.each([
    ["config/shared.json", null, "config/shared.json"],
    ["users/{sso_user_name}/c.json", identity, "users/user/c.json"],
    ["{sso_email}/{sso_attr:team}.json", identity, "user@example.com/ops.json"],
    ["{sso_user_name}", { ...identity, subject: "$&x" }, "$&x"],
  ])("resolves %s", (key, value, expected) => {
    expect(resolveS3KeyTemplate(key, value)).toEqual({
      ok: true,
      key: expected,
    });
  });

  it("returns a key without braces unchanged even without an identity", () => {
    expect(resolveS3KeyTemplate("a/b.json", null)).toEqual({
      ok: true,
      key: "a/b.json",
    });
  });

  it.each([
    ["users/{sso_name}/a", null],
    ["users/{sso_name}/a", identity],
    ["users/{sso_email/a", identity],
    ["a}", null],
    ["a}b", identity],
    ["{}", identity],
    ["{{sso_email}}", identity],
    ["{sso_attr:}", identity],
    ["{sso_attr:__proto__}", identity],
  ])(
    "rejects the malformed or unknown token in %s as unknown",
    (key, value) => {
      expect(resolveS3KeyTemplate(key, value)).toEqual({
        ok: false,
        code: "S3_KEY_VARIABLE_UNKNOWN",
      });
    },
  );

  it.each([
    ["{sso_user_name}", null],
    ["{sso_user_name}", { email: "user@example.com" }],
    ["{sso_email}", { ...identity, email: null }],
    ["{sso_attr:toString}", identity],
    ["{sso_attr:missing}", identity],
  ])("reports %s as missing", (key, value) => {
    expect(resolveS3KeyTemplate(key, value as S3KeyIdentity | null)).toEqual({
      ok: false,
      code: "S3_KEY_VARIABLE_MISSING",
    });
  });

  it("never returns a partly substituted key", () => {
    expect(
      resolveS3KeyTemplate("{sso_user_name}/{sso_attr:absent}", identity),
    ).toEqual({ ok: false, code: "S3_KEY_VARIABLE_MISSING" });
  });

  it.each([["a/b"], ["."], [".."], ["a\u0007b"], ["a*b"]])(
    "rejects the subject %j as invalid",
    (subject) => {
      expect(
        resolveS3KeyTemplate("{sso_user_name}", { ...identity, subject }),
      ).toEqual({ ok: false, code: "S3_KEY_VARIABLE_INVALID" });
    },
  );

  it("does not substitute a value containing a token again", () => {
    expect(
      resolveS3KeyTemplate("{sso_user_name}/{sso_email}", {
        ...identity,
        subject: "{sso_email}",
      }),
    ).toEqual({ ok: false, code: "S3_KEY_VARIABLE_INVALID" });
  });

  it("rejects a resolved key longer than 1024 UTF-8 bytes", () => {
    expect(
      resolveS3KeyTemplate(`${"a".repeat(1010)}/{sso_email}`, identity),
    ).toEqual({ ok: false, code: "S3_KEY_VARIABLE_INVALID" });
  });

  it("reports a missing value before an invalid one in the same key", () => {
    expect(
      resolveS3KeyTemplate("{sso_email}/{sso_attr:x}", {
        ...identity,
        email: "a/b",
      }),
    ).toEqual({ ok: false, code: "S3_KEY_VARIABLE_MISSING" });
  });
});

describe("invalidS3KeyVariable", () => {
  it.each([
    ["config/shared.json", null],
    ["users/{sso_user_name}/{sso_attr:Zzz}.ini", null],
    ["users/{bogus}/a.ini", "{bogus}"],
    ["users/{sso_attr:}/a.ini", "{sso_attr:}"],
    ["users/{}/a.ini", "{}"],
    ["users/{sso_user_name/roles.ini", "{sso_user_name/roles.ini"],
    ["a{b{sso_email}", "{b"],
    ["users/sso_user_name}/a.ini", "}"],
    ["{sso_email}/{bogus}/{other}", "{bogus}"],
    ["{{sso_email}}", "{"],
    ["a}b", "}"],
    ["{sso_email}", null],
    ["{sso_attr:team}", null],
  ])("returns the first offending token of %s as %s", (key, expected) => {
    expect(invalidS3KeyVariable(key)).toBe(expected);
  });
});

describe("s3KeyHasVariables", () => {
  it.each([
    ["a/b.json", false],
    ["a/{sso_email}", true],
    ["a}", true],
  ])("is true only when %s has braces", (key, expected) => {
    expect(s3KeyHasVariables(key)).toBe(expected);
  });
});

describe("s3KeyVariablesOf", () => {
  it("lists the variables in order with sorted attributes", () => {
    expect(s3KeyVariablesOf(identity)).toEqual([
      { token: "{sso_user_name}", value: "user" },
      { token: "{sso_email}", value: "user@example.com" },
      { token: "{sso_attr:cost.center}", value: "cc-1" },
      { token: "{sso_attr:team}", value: "ops" },
    ]);
  });

  it.each([[null], [undefined]])("returns nothing for %s", (value) => {
    expect(s3KeyVariablesOf(value)).toEqual([]);
  });

  it("drops a subject that fails the value rules", () => {
    expect(s3KeyVariablesOf({ ...identity, subject: "a/b" })).toEqual([
      { token: "{sso_email}", value: "user@example.com" },
      { token: "{sso_attr:cost.center}", value: "cc-1" },
      { token: "{sso_attr:team}", value: "ops" },
    ]);
  });

  it("omits the email variable when the email is null", () => {
    expect(
      s3KeyVariablesOf({ ...identity, email: null }).map((item) => item.token),
    ).toEqual(["{sso_user_name}", "{sso_attr:cost.center}", "{sso_attr:team}"]);
  });
});

describe("failure codes", () => {
  it.each(S3_KEY_VARIABLE_FAILURE_CODES.map((code) => [code]))(
    "keeps %s as a public failure code",
    (code) => {
      expect(sanitizeProviderFailureCode(code)).toBe(code);
    },
  );
});
