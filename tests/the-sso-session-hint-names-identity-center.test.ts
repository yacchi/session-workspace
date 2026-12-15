import { describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import { SUPPORTED_LOCALES } from "../src/domain/locale";

describe("the sso-session hint", () => {
  it.each(SUPPORTED_LOCALES)("names IAM Identity Center in %s", (locale) => {
    expect(providerCopy(locale).identityCenterSessionHelp).toContain(
      "IAM Identity Center",
    );
  });
});
