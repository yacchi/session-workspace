import { describe, expect, it } from "vitest";
import {
  EMPTY_ORGANIZATION_LEDGER,
  EMPTY_ORGANIZATION_RECORD,
  MAX_TIMER_DELAY_MS,
  NO_ORGANIZATION_MARKS,
  organizationActive,
  organizationDisplayStatus,
  organizationExpiryDelay,
  organizationMarks,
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
    kind: "assignment",
    accountId: "111122223333",
    roleName: "ConfigReader",
  },
};

const document: OrganizationDocument = {
  version: 1,
  settings: {
    theme: { strength: "recommended", value: "dark" },
    renewBeforeMinutes: { strength: "fixed", value: 20 },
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

const setup: OrganizationSetup = {
  providerId: "idc-1",
  location: {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
    accountId: "111122223333",
    roleName: "ConfigReader",
  },
  approved: true,
};

const now = 1_000_000;

const ledger = {
  settings: { renewBeforeMinutes: 20 },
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
  certificateExpiresAt: now + 1,
  ledger,
  ...overrides,
});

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

  it("parses malformed stored values to the empty record without throwing", () => {
    const valid = record();
    const invalid: unknown[] = [
      undefined,
      null,
      "record",
      [],
      { ...valid, version: 2 },
      { ...valid, extra: 1 },
      { ...valid, source: "other" },
      { ...valid, status: "neon" },
      { ...valid, checkedAt: -1 },
      { ...valid, certificateExpiresAt: 1.5 },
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

describe("organizationDisplayStatus", () => {
  it("shows certificate-expired for an applied setup record at the expiry instant", () => {
    expect(
      organizationDisplayStatus(record({ certificateExpiresAt: now }), now),
    ).toBe("certificate-expired");
    expect(
      organizationDisplayStatus(record({ certificateExpiresAt: null }), now),
    ).toBe("certificate-expired");
  });

  it("shows certificate-expired for an awaiting-review setup record past its expiry", () => {
    expect(
      organizationDisplayStatus(
        record({ status: "awaiting-review", certificateExpiresAt: now - 1 }),
        now,
      ),
    ).toBe("certificate-expired");
  });

  it("keeps the stored status while the certificate is still valid", () => {
    expect(
      organizationDisplayStatus(
        record({ status: "awaiting-review", certificateExpiresAt: now + 1 }),
        now,
      ),
    ).toBe("awaiting-review");
  });

  it("never expires a managed record or a record without a source", () => {
    expect(
      organizationDisplayStatus(
        record({ source: "managed", certificateExpiresAt: null }),
        now,
      ),
    ).toBe("applied");
    expect(
      organizationDisplayStatus(
        record({ source: null, status: "applied", certificateExpiresAt: 0 }),
        now,
      ),
    ).toBe("applied");
  });

  it("leaves other statuses of a setup record unchanged", () => {
    expect(
      organizationDisplayStatus(
        record({ status: "not-assigned", certificateExpiresAt: now - 1 }),
        now,
      ),
    ).toBe("not-assigned");
  });
});

describe("organizationActive", () => {
  it("is true only for an applied record that holds a document", () => {
    expect(organizationActive(record(), now)).toBe(true);
    expect(organizationActive(record({ certificateExpiresAt: now }), now)).toBe(
      false,
    );
    expect(organizationActive(record({ document: null }), now)).toBe(false);
    expect(organizationActive(record({ status: "awaiting-review" }), now)).toBe(
      false,
    );
  });
});

describe("organizationExpiryDelay", () => {
  it("returns the time left until the certificate expires", () => {
    expect(
      organizationExpiryDelay(record({ certificateExpiresAt: now + 1 }), now),
    ).toBe(1);
    expect(
      organizationExpiryDelay(
        record({ status: "awaiting-review", certificateExpiresAt: now + 500 }),
        now,
      ),
    ).toBe(500);
  });

  it("clamps the delay to the longest timer setTimeout honours", () => {
    expect(
      organizationExpiryDelay(
        record({ certificateExpiresAt: now + 3_000_000_000 }),
        now,
      ),
    ).toBe(MAX_TIMER_DELAY_MS);
  });

  it("has no delay for managed, document-less, expired or not-applicable records", () => {
    expect(
      organizationExpiryDelay(
        record({ source: "managed", certificateExpiresAt: now + 1 }),
        now,
      ),
    ).toBeNull();
    expect(organizationExpiryDelay(record({ document: null }), now)).toBeNull();
    expect(
      organizationExpiryDelay(record({ certificateExpiresAt: now }), now),
    ).toBeNull();
    expect(
      organizationExpiryDelay(
        record({ status: "not-assigned", certificateExpiresAt: now + 1 }),
        now,
      ),
    ).toBeNull();
  });
});

describe("organizationMarks", () => {
  it("marks fixed settings and enhancements, every tag rule and provider of an applied document", () => {
    const marks = organizationMarks(record(), now);
    expect([...marks.settings]).toEqual(["renewBeforeMinutes"]);
    expect([...marks.consoleEnhancements]).toEqual(["tabGrouping"]);
    expect([...marks.tagRules]).toEqual([
      ["prod", "fixed"],
      ["dev", "recommended"],
    ]);
    expect([...marks.providers]).toEqual([["s3-org-roles", "recommended"]]);
  });

  it("is empty while awaiting review or after the certificate expires", () => {
    expect(organizationMarks(record({ status: "awaiting-review" }), now)).toBe(
      NO_ORGANIZATION_MARKS,
    );
    expect(organizationMarks(record({ certificateExpiresAt: now }), now)).toBe(
      NO_ORGANIZATION_MARKS,
    );
  });
});
