import { describe, expect, it } from "vitest";
import {
  MAX_ORGANIZATION_DOCUMENT_BYTES,
  organizationProviderEntry,
  parseOrganizationDocument,
  validateOrganizationDocument,
  type OrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import { MAX_SCRIPT_SOURCE_BYTES } from "../src/domain/script";

const provider: OrganizationProvider = {
  id: "roles",
  strength: "recommended",
  kind: "s3",
  name: "Team roles",
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config",
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
};

const document: OrganizationDocument = {
  version: 1,
  settings: {
    theme: { strength: "recommended", value: "dark" },
    consoleEnhancements: { tabGrouping: { strength: "fixed", value: true } },
  },
  tagRules: [
    { tag: "prod", listed: "always", color: "#d13212", strength: "fixed" },
  ],
  providers: [provider],
  script: { source: "return {};" },
};

const parseText = (text: string) => parseOrganizationDocument(text);
const malformed = { ok: false, code: "DOCUMENT_MALFORMED" };

describe("parseOrganizationDocument", () => {
  it("parses the example document and the empty document", () => {
    expect(parseText(JSON.stringify(document))).toEqual({
      ok: true,
      document,
    });
    expect(parseText('{"version":1}')).toEqual({
      ok: true,
      document: { version: 1 },
    });
  });

  it("counts the size in UTF-8 bytes before parsing", () => {
    const padded = `{"version":1}${" ".repeat(
      MAX_ORGANIZATION_DOCUMENT_BYTES - '{"version":1}'.length,
    )}`;
    expect(parseText(padded).ok).toBe(true);
    expect(parseText(`${padded} `)).toEqual({
      ok: false,
      code: "DOCUMENT_TOO_LARGE",
    });
    const multibyte = `{"version":1,"x":"${"あ".repeat(110000)}"}`;
    expect(multibyte.length).toBeLessThan(MAX_ORGANIZATION_DOCUMENT_BYTES);
    expect(parseText(multibyte)).toEqual({
      ok: false,
      code: "DOCUMENT_TOO_LARGE",
    });
  });

  it("reports a version above 1 as newer, before any other key is checked", () => {
    expect(parseText('{"version":2,"future":true}')).toEqual({
      ok: false,
      code: "DOCUMENT_NEWER",
    });
    expect(parseText('{"version":7}')).toEqual({
      ok: false,
      code: "DOCUMENT_NEWER",
    });
  });

  it("rejects text that is not a version-1 document", () => {
    for (const text of [
      "not json",
      "[]",
      "null",
      "1",
      "{}",
      '{"version":"1"}',
      '{"version":0}',
      '{"version":1.5}',
    ])
      expect(parseText(text), text).toEqual(malformed);
  });
});

describe("parseOrganizationDocument forward compatibility", () => {
  it("accepts a retired setting and ignores it", () => {
    expect(
      parseText(
        JSON.stringify({
          version: 1,
          settings: {
            autoRefreshIntervalMinutes: { strength: "fixed", value: 60 },
            renewBeforeMinutes: { strength: "fixed", value: 20 },
            theme: { strength: "fixed", value: "dark" },
          },
        }),
      ),
    ).toStrictEqual({
      ok: true,
      document: {
        version: 1,
        settings: { theme: { strength: "fixed", value: "dark" } },
      },
    });
  });

  it("drops unknown items outside policy and keeps the known ones", () => {
    expect(parseText('{"version":1,"extra":1}')).toStrictEqual({
      ok: true,
      document: { version: 1 },
    });
    expect(parseText('{"version":1,"policy":{}}')).toStrictEqual({
      ok: true,
      document: { version: 1 },
    });
    expect(
      parseText(
        JSON.stringify({ version: 1, settings: { futureSetting: "anything" } }),
      ),
    ).toStrictEqual({ ok: true, document: { version: 1, settings: {} } });
    expect(
      parseText(
        JSON.stringify({
          ...document,
          future: { a: 1 },
          settings: {
            ...document.settings,
            futureSetting: { strength: "fixed", value: 3 },
            theme: { strength: "recommended", value: "dark", note: "x" },
            consoleEnhancements: {
              tabGrouping: { strength: "fixed", value: true, why: "x" },
              futureEnhancement: { strength: "fixed", value: true },
            },
          },
          tagRules: [
            {
              tag: "prod",
              listed: "always",
              color: "#d13212",
              strength: "fixed",
              label: "x",
            },
          ],
          providers: [{ ...provider, description: "x" }],
          script: { source: "return {};", language: "js" },
        }),
      ),
    ).toStrictEqual({ ok: true, document });
  });

  it("rejects an unknown policy key as newer and a non-object policy as malformed", () => {
    expect(
      parseText('{"version":1,"policy":{"requireApproval":true}}'),
    ).toEqual({
      ok: false,
      code: "DOCUMENT_NEWER",
    });
    for (const policy of ["[]", "null", '"x"', "1"])
      expect(parseText(`{"version":1,"policy":${policy}}`), policy).toEqual(
        malformed,
      );
  });

  it("checks the version before the policy", () => {
    expect(parseText('{"version":2,"policy":{"a":1}}')).toEqual({
      ok: false,
      code: "DOCUMENT_NEWER",
    });
    expect(parseText('{"version":2,"policy":[]}')).toEqual({
      ok: false,
      code: "DOCUMENT_NEWER",
    });
    expect(parseText('{"version":"x","policy":{"a":1}}')).toEqual(malformed);
    expect(parseText('{"policy":{"a":1}}')).toEqual(malformed);
  });

  it("checks the policy before the rest of the document", () => {
    expect(
      parseText('{"version":1,"policy":{"a":1},"settings":"bad"}'),
    ).toEqual({ ok: false, code: "DOCUMENT_NEWER" });
  });

  it("keeps known keys with invalid values malformed", () => {
    for (const text of [
      JSON.stringify({
        version: 1,
        settings: { theme: { strength: "recommended", value: "purple" } },
      }),
      JSON.stringify({ version: 1, settings: { theme: "dark" } }),
      JSON.stringify({ version: 1, settings: "x" }),
      JSON.stringify({ version: 1, script: { source: "" } }),
      JSON.stringify({
        version: 1,
        settings: { theme: { strength: "mandatory", value: "dark" } },
      }),
      JSON.stringify({
        version: 1,
        tagRules: [{ tag: "prod", listed: "always", strength: "mandatory" }],
      }),
      JSON.stringify({
        version: 1,
        providers: [{ ...provider, strength: "mandatory" }],
      }),
      JSON.stringify({
        version: 1,
        providers: [{ ...provider, kind: "loopback" }],
      }),
    ])
      expect(parseText(text), text).toEqual(malformed);
  });

  it("keeps unknown keys and values inside structures malformed", () => {
    expect(
      parseText(
        JSON.stringify({
          version: 1,
          providers: [
            {
              ...provider,
              awsDeployment: { ...provider.awsDeployment, extra: 1 },
            },
          ],
        }),
      ),
    ).toEqual(malformed);
    expect(
      parseText(
        JSON.stringify({
          version: 1,
          providers: [
            {
              ...provider,
              fetchIdentity: {
                accountId: "111122223333",
                rolePatterns: ["ConfigReader"],
                extra: 1,
              },
            },
          ],
        }),
      ),
    ).toEqual(malformed);
    for (const fetchIdentity of [
      { accountId: "111122223333", roleName: "ConfigReader" },
      { kind: "identity-center" },
    ])
      expect(
        parseText(
          JSON.stringify({
            version: 1,
            providers: [{ ...provider, fetchIdentity }],
          }),
        ),
      ).toEqual(malformed);
  });

  it("rejects non-object tag rule and provider elements instead of dropping them", () => {
    for (const text of [
      '{"version":1,"tagRules":[1]}',
      '{"version":1,"tagRules":[null]}',
      '{"version":1,"providers":["roles"]}',
      '{"version":1,"providers":[null]}',
      '{"version":1,"tagRules":{}}',
      '{"version":1,"providers":"x"}',
    ])
      expect(parseText(text), text).toEqual(malformed);
  });

  it("drops prototype-named keys at every level without polluting objects", () => {
    const providerText =
      '{"__proto__":{"polluted":true},' + JSON.stringify(provider).slice(1);
    const text = `{"version":1,"__proto__":{"polluted":true},"settings":{"__proto__":{"strength":"fixed","value":true},"theme":{"__proto__":{"polluted":true},"strength":"recommended","value":"dark"},"consoleEnhancements":{"__proto__":{"polluted":true},"tabGrouping":{"__proto__":{"polluted":true},"strength":"fixed","value":true}}},"tagRules":[{"__proto__":{"polluted":true},"tag":"prod","listed":"always","color":"#d13212","strength":"fixed"}],"providers":[${providerText}],"script":{"__proto__":{"polluted":true},"source":"return {};"}}`;
    const result = parseText(text);
    expect(result).toStrictEqual({ ok: true, document });
    if (!result.ok) throw new Error(result.code);
    expect(Object.getPrototypeOf(result.document)).toBe(Object.prototype);
    expect(JSON.stringify(result.document)).not.toContain("__proto__");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("validateOrganizationDocument settings", () => {
  const settings = (value: unknown) =>
    validateOrganizationDocument({ version: 1, settings: value });

  it("accepts known keys with valid values and rejects the rest", () => {
    expect(settings({})).toBe(true);
    expect(
      settings({ theme: { strength: "recommended", value: "dark" } }),
    ).toBe(true);
    expect(
      settings({ sameAccountSwitching: { strength: "fixed", value: false } }),
    ).toBe(true);
    expect(settings({ locale: { strength: "fixed", value: "ja" } })).toBe(true);
    expect(
      settings({ theme: { strength: "recommended", value: "purple" } }),
    ).toBe(false);
    expect(
      settings({ theme: { strength: "unspecified", value: "dark" } }),
    ).toBe(false);
    expect(settings({ theme: { strength: "fixed" } })).toBe(false);
    expect(
      settings({ sameAccountSwitching: { strength: "fixed", value: "no" } }),
    ).toBe(false);
    for (const key of [
      "profileOrder",
      "effectiveColumns",
      "schemaVersion",
      "tagRules",
    ])
      expect(settings({ [key]: { strength: "fixed", value: null } }), key).toBe(
        false,
      );
  });

  it("accepts only known console enhancements with boolean values", () => {
    expect(
      settings({
        consoleEnhancements: {
          tabGrouping: { strength: "fixed", value: true },
        },
      }),
    ).toBe(true);
    expect(
      settings({
        consoleEnhancements: {
          sessionLabels: { strength: "fixed", value: true },
        },
      }),
    ).toBe(false);
    expect(
      settings({
        consoleEnhancements: {
          tabGrouping: { strength: "fixed", value: "true" },
        },
      }),
    ).toBe(false);
  });
});

describe("validateOrganizationDocument tag rules", () => {
  const tagRules = (value: unknown) =>
    validateOrganizationDocument({ version: 1, tagRules: value });

  it("strips the strength and checks the rest as a tag rule", () => {
    expect(
      tagRules([{ tag: "prod", listed: "always", strength: "fixed" }]),
    ).toBe(true);
    expect(tagRules([{ tag: "prod", listed: "always" }])).toBe(false);
    expect(
      tagRules([
        { tag: "prod", listed: "always", strength: "fixed" },
        { tag: "prod", listed: "search", strength: "recommended" },
      ]),
    ).toBe(false);
    expect(
      tagRules([{ tag: "Prod", listed: "always", strength: "fixed" }]),
    ).toBe(false);
    expect(
      tagRules(
        Array.from({ length: 33 }, (_, index) => ({
          tag: `tag${index}`,
          listed: "always",
          strength: "fixed",
        })),
      ),
    ).toBe(false);
  });
});

describe("validateOrganizationDocument providers", () => {
  const providers = (value: unknown) =>
    validateOrganizationDocument({ version: 1, providers: value });

  it("accepts an identity-center-only provider with empty S3 address", () => {
    expect(providers([provider])).toBe(true);
    expect(
      providers([
        {
          ...provider,
          sources: ["identity-center"],
          region: "",
          bucket: "",
          key: "",
          fetchIdentity: null,
        },
      ]),
    ).toBe(true);
  });

  it("checks provider ids against the id pattern", () => {
    for (const id of ["Roles", "-roles", "roles-", "a".repeat(33)])
      expect(providers([{ ...provider, id }]), id).toBe(false);
    for (const id of ["a".repeat(32), "a"])
      expect(providers([{ ...provider, id }]), id).toBe(true);
  });

  it("rejects duplicate ids, other kinds, missing keys and too many entries", () => {
    expect(providers([provider, { ...provider }])).toBe(false);
    expect(providers([{ ...provider, kind: "loopback" }])).toBe(false);
    const withoutFetchIdentity: Record<string, unknown> = { ...provider };
    delete withoutFetchIdentity.fetchIdentity;
    expect(providers([withoutFetchIdentity])).toBe(false);
    expect(
      providers(
        Array.from({ length: 9 }, (_, index) => ({
          ...provider,
          id: `roles${index}`,
        })),
      ),
    ).toBe(false);
  });

  it("runs the provider entry validator on the organization entry", () => {
    expect(
      providers([
        { ...provider, fetchIdentity: { accountId: "1", rolePatterns: ["X"] } },
      ]),
    ).toBe(false);
  });

  it("maps a provider to a prefixed, enabled S3 entry without strength", () => {
    expect(organizationProviderEntry(provider)).toEqual({
      id: "s3-org-roles",
      name: "Team roles",
      kind: "s3",
      enabled: true,
      sources: ["identity-center", "s3"],
      region: "us-east-1",
      bucket: "example-config",
      key: "roles.ini",
      awsDeployment: provider.awsDeployment,
      fetchIdentity: provider.fetchIdentity,
      derivedFrom: null,
    });
  });
});

describe("organization provider connection method", () => {
  const portalUrl =
    "https://ssoins-example000000000.portal.ap-northeast-1.app.aws";
  const portal = (method?: unknown): Record<string, unknown> => ({
    ...provider,
    awsDeployment: {
      kind: "identity-center",
      startUrl: portalUrl,
      oidcRegion: "ap-northeast-1",
      ...(method === undefined ? {} : { method }),
    },
  });
  const entryOf = (value: Record<string, unknown>) =>
    organizationProviderEntry(value as unknown as OrganizationProvider)
      .awsDeployment;
  const accepts = (value: unknown) =>
    validateOrganizationDocument({ version: 1, providers: [value] });

  it("connects through the portal session when the method is omitted, like an sso-session", () => {
    expect(entryOf(portal())).toEqual({
      kind: "identity-center",
      startUrl: portalUrl,
      oidcRegion: "ap-northeast-1",
      method: "portal-session",
    });
    expect(entryOf(portal("portal-session"))).toEqual(entryOf(portal()));
  });

  it('maps "oidc" to the entry without a method', () => {
    const deployment = entryOf(portal("oidc"));
    expect(deployment).toEqual({
      kind: "identity-center",
      startUrl: portalUrl,
      oidcRegion: "ap-northeast-1",
    });
    expect(Object.hasOwn(deployment, "method")).toBe(false);
  });

  it("keeps OIDC for a start URL the portal session cannot serve", () => {
    expect(entryOf(provider as unknown as Record<string, unknown>)).toEqual(
      provider.awsDeployment,
    );
    expect(
      accepts({
        ...portal("portal-session"),
        awsDeployment: { ...provider.awsDeployment, method: "portal-session" },
      }),
    ).toBe(false);
  });

  it("accepts only the known methods and keys", () => {
    expect(accepts(portal())).toBe(true);
    expect(accepts(portal("portal-session"))).toBe(true);
    expect(accepts(portal("oidc"))).toBe(true);
    for (const method of ["device", "OIDC", "", null, 1])
      expect(accepts(portal(method)), String(method)).toBe(false);
    expect(
      accepts({
        ...portal(),
        awsDeployment: {
          ...(portal().awsDeployment as object),
          extra: true,
        },
      }),
    ).toBe(false);
  });
});

describe("validateOrganizationDocument script", () => {
  const script = (value: unknown) =>
    validateOrganizationDocument({ version: 1, script: value });

  it("requires a non-empty bounded source and no other key", () => {
    expect(script({ source: "" })).toBe(false);
    expect(script({ source: "x".repeat(MAX_SCRIPT_SOURCE_BYTES) })).toBe(true);
    expect(script({ source: "x".repeat(MAX_SCRIPT_SOURCE_BYTES + 1) })).toBe(
      false,
    );
    expect(script({ source: "x", extra: 1 })).toBe(false);
  });
});
