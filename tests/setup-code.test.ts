import { describe, expect, it } from "vitest";

import { parseSetupCode, setupCodePayload } from "../src/domain/setup-code";

const CODE =
  "v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=210987654321&sso_role_name=ConfigReader";

describe("setup code input", () => {
  it.each([
    ["bare", CODE],
    ["leading hash", `#${CODE}`],
    ["surrounding whitespace", `  \n${CODE}\t `],
    ["whitespace around a hash", ` #${CODE} `],
    ["full URL", `https://example.invalid/setup#${CODE}`],
    ["full URL with whitespace", `  https://example.invalid/setup#${CODE}\n`],
  ])("accepts %s", (_name, input) => {
    expect(setupCodePayload(input)).toBe(CODE);
    expect(parseSetupCode(input)).toEqual({ ok: true, payload: CODE });
  });

  it("takes the part after the first hash", () => {
    expect(setupCodePayload(`a#b#${CODE}`)).toBe(`b#${CODE}`);
  });

  it("rejects what the payload parser rejects", () => {
    expect(parseSetupCode("")).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
    expect(parseSetupCode("https://example.invalid/setup")).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
    expect(parseSetupCode(CODE.replace("v=1", "v=2"))).toEqual({
      ok: false,
      code: "SETUP_LINK_NEWER",
    });
  });
});
