import { describe, expect, it } from "vitest";
import {
  EMPTY_ORGANIZATION_LEDGER,
  EMPTY_ORGANIZATION_RECORD,
  NO_ORGANIZATION_MARKS,
  organizationActive,
  organizationMarks,
  organizationPolicyHeld,
  organizationPolicyPending,
  parseOrganizationRecord,
  validateOrganizationRecord,
  type OrganizationRecord,
  type OrganizationSetup,
} from "../src/domain/organization-record";
import {
  organizationProviderEntry,
  validateOrganizationDocument,
  type OrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import type { OrganizationLocation } from "../src/domain/organization-location";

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
    sameAccountSwitching: { strength: "fixed", value: false },
    consoleEnhancements: {
      tabGrouping: { strength: "fixed", value: true },
      headerTint: { strength: "recommended", value: false },
    },
  },
  tagRules: [
    { tag: "prod", listed: "always", strength: "fixed" },
    { tag: "dev", listed: "search", strength: "recommended" },
  ],
  providers: [provider],
};

const loc: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};

const oldLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  roleName: "ConfigReader",
};

const setup: OrganizationSetup = {
  providerId: "idc-1",
  location: loc,
  approved: true,
};

const ledger = {
  settings: { sameAccountSwitching: false },
  consoleEnhancements: { tabGrouping: true },
  tagRules: {
    prod: { tag: "prod", listed: "always" as const },
  },
  providers: { "s3-org-roles": organizationProviderEntry(provider) },
};

const record = (
  overrides: Partial<OrganizationRecord> = {},
): OrganizationRecord => ({
  ...EMPTY_ORGANIZATION_RECORD,
  setup,
  source: "setup",
  status: "applied",
  document,
  ledger,
  ...overrides,
});

const withoutPolicyLocation = (): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(record()).filter(([key]) => key !== "policyLocation"),
  );

describe("organization document fixture", () => {
  it("is a valid organization document", () => {
    expect(validateOrganizationDocument(document)).toBe(true);
  });
});

describe("parseOrganizationRecord", () => {
  it("returns a valid record as the same object", () => {
    const valid = record();
    expect(validateOrganizationRecord(valid)).toBe(true);
    expect(parseOrganizationRecord(valid)).toBe(valid);
  });

  it("keeps a stored record that still carries a retired setting, without it", () => {
    const stored = {
      ...record(),
      document: {
        ...document,
        settings: {
          ...document.settings,
          autoRefreshIntervalMinutes: { strength: "fixed", value: 60 },
          renewalNoticeSeconds: { strength: "fixed", value: 8 },
          renewBeforeMinutes: { strength: "fixed", value: 20 },
        },
      },
      ledger: {
        ...ledger,
        settings: {
          ...ledger.settings,
          autoRefreshIntervalMinutes: 0,
          renewalNoticeSeconds: 8,
          renewBeforeMinutes: 20,
        },
      },
    };
    expect(parseOrganizationRecord(stored)).toEqual(record());
  });

  it("accepts the empty record and a record with a browser-policy location", () => {
    expect(validateOrganizationRecord(EMPTY_ORGANIZATION_RECORD)).toBe(true);
    expect(
      validateOrganizationRecord({
        ...record(),
        policyLocation: loc,
      }),
    ).toBe(true);
    const named = {
      ...record(),
      policyLocation: {
        ...loc,
        object: {
          bucket: "example-config",
          region: "us-west-2",
          key: "aws/settings.json",
        },
      },
    };
    expect(parseOrganizationRecord(structuredClone(named))).toEqual(named);
    expect(
      validateOrganizationRecord({
        ...record(),
        status: "permission-set-ambiguous",
      }),
    ).toBe(true);
  });

  it("parses malformed stored values to the empty record without throwing", () => {
    const valid = record();
    const invalid: unknown[] = [
      undefined,
      null,
      "record",
      [],
      withoutPolicyLocation(),
      { ...valid, version: 2 },
      { ...valid, extra: 1 },
      { ...valid, source: "other" },
      { ...valid, status: "neon" },
      { ...valid, status: "no-certificate" },
      { ...valid, status: "certificate-invalid" },
      { ...valid, status: "certificate-expired" },
      { ...valid, checkedAt: -1 },
      { ...valid, certificateExpiresAt: null },
      { ...valid, policyLocation: "loc" },
      { ...valid, policyLocation: { ...loc, rolePatterns: [] } },
      { ...valid, policyLocation: oldLocation },
      { ...valid, setup: { ...setup, location: oldLocation } },
      { ...valid, setup: { ...setup, providerId: "Bad Id" } },
      { ...valid, skipped: ["other:x"] },
      {
        ...valid,
        ledger: {
          ...EMPTY_ORGANIZATION_LEDGER,
          providers: {
            "s3-org-x": organizationProviderEntry(provider),
          },
        },
      },
      {
        ...valid,
        ledger: {
          ...ledger,
          providers: {
            "s3-org-roles": {
              ...organizationProviderEntry(provider),
              id: "s3-org-other",
            },
          },
        },
      },
      {
        ...valid,
        ledger: {
          ...ledger,
          providers: { roles: organizationProviderEntry(provider) },
        },
      },
      {
        ...valid,
        ledger: { ...ledger, settings: { theme: "neon" } },
      },
      {
        ...valid,
        ledger: {
          ...ledger,
          tagRules: { dev: { tag: "prod", listed: "always" } },
        },
      },
      {
        ...valid,
        ledger: { ...ledger, consoleEnhancements: { tabGrouping: "yes" } },
      },
    ];
    for (const value of invalid)
      expect(parseOrganizationRecord(value), JSON.stringify(value)).toBe(
        EMPTY_ORGANIZATION_RECORD,
      );
  });

  it("accepts a record without a setup or a document (managed or unread)", () => {
    expect(
      validateOrganizationRecord({
        ...EMPTY_ORGANIZATION_RECORD,
        source: "managed",
        status: "waiting-for-sign-in",
      }),
    ).toBe(true);
  });
});

describe("the discovery keys", () => {
  it("accepts a stored record without them and keeps its setup, document and ledger", () => {
    const stored = JSON.parse(JSON.stringify(record()));
    expect(validateOrganizationRecord(stored)).toBe(true);
    const parsed = parseOrganizationRecord(stored);
    expect(parsed.setup).toEqual(setup);
    expect(parsed.document).toEqual(document);
    expect(parsed.ledger).toEqual(ledger);
    expect(parsed.discovered).toBeUndefined();
  });

  it("accepts one location per start URL and region, and rejects a repeated one", () => {
    expect(validateOrganizationRecord(record({ discovered: [loc] }))).toBe(
      true,
    );
    expect(
      validateOrganizationRecord(
        record({ discovered: [loc, { ...loc, accountId: "210987654321" }] }),
      ),
    ).toBe(false);
  });
});

describe("organizationActive", () => {
  it("is true only for an applied record that holds a document", () => {
    expect(organizationActive(record())).toBe(true);
    expect(organizationActive(record({ document: null }))).toBe(false);
    expect(organizationActive(record({ status: "awaiting-review" }))).toBe(
      false,
    );
  });

  it("is true for a managed applied record", () => {
    expect(organizationActive(record({ source: "managed" }))).toBe(true);
  });
});

describe("organizationMarks", () => {
  it("marks fixed settings and enhancements, every tag rule and provider of an applied document", () => {
    const marks = organizationMarks(record());
    expect([...marks.settings]).toEqual(["sameAccountSwitching"]);
    expect([...marks.consoleEnhancements]).toEqual(["tabGrouping"]);
    expect([...marks.tagRules]).toEqual([
      ["prod", "fixed"],
      ["dev", "recommended"],
    ]);
    expect([...marks.providers]).toEqual([["s3-org-roles", "recommended"]]);
  });

  it("is empty while awaiting review or without a document", () => {
    expect(organizationMarks(record({ status: "awaiting-review" }))).toBe(
      NO_ORGANIZATION_MARKS,
    );
    expect(organizationMarks(record({ document: null }))).toBe(
      NO_ORGANIZATION_MARKS,
    );
  });
});

describe("organizationPolicyPending and organizationPolicyHeld", () => {
  it.each<
    [
      string,
      OrganizationSetup | null,
      OrganizationLocation | null,
      boolean,
      boolean,
    ]
  >([
    ["no setup and no policy location", null, null, false, false],
    ["a setup and no policy location", setup, null, false, false],
    ["a policy location and no setup", null, loc, true, false],
    [
      "a policy location equal to the setup",
      setup,
      { ...loc, rolePatterns: ["ConfigReader"] },
      false,
      true,
    ],
    [
      "a policy location with other role patterns",
      setup,
      { ...loc, rolePatterns: ["User*"] },
      true,
      false,
    ],
    [
      "a policy location with another account",
      setup,
      { ...loc, accountId: "210987654321" },
      true,
      false,
    ],
  ])("%s", (_name, setupValue, policyLocation, pending, held) => {
    const value = record({ setup: setupValue, policyLocation });
    expect(organizationPolicyPending(value)).toBe(pending);
    expect(organizationPolicyHeld(value)).toBe(held);
  });
});
