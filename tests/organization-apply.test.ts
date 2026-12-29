import { describe, expect, it } from "vitest";

import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import {
  applyOrganizationDocument,
  type OrganizationApplyInput,
} from "../src/domain/organization-apply";
import type {
  OrganizationDocument,
  OrganizationProvider,
} from "../src/domain/organization-document";
import {
  organizationProviderEntry,
  parseOrganizationDocument,
} from "../src/domain/organization-document";
import { EMPTY_ORGANIZATION_LEDGER } from "../src/domain/organization-record";
import { isAutomaticPortalName } from "../src/domain/portal-tab-session";
import {
  MAX_PROVIDER_ENTRIES,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  validateUiSettings,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const deployment = {
  kind: "identity-center" as const,
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "us-east-1",
};

const mine: ProviderEntry = {
  id: "s3-mine1234",
  name: "Mine",
  enabled: true,
  kind: "s3",
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config",
  key: "roles.ini",
  awsDeployment: deployment,
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
  derivedFrom: null,
};

const roles: OrganizationProvider = {
  id: "roles",
  strength: "fixed",
  kind: "s3",
  name: "Roles",
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config",
  key: "roles.ini",
  awsDeployment: deployment,
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
};

const team: OrganizationProvider = {
  ...roles,
  id: "team",
  strength: "recommended",
  name: "Team",
  bucket: "example-team",
};

const emptyProviders: ProviderIntegrationSettings = {
  schemaVersion: 2,
  providers: [],
};

const input = (
  overrides: Partial<OrganizationApplyInput> = {},
): OrganizationApplyInput => ({
  ui: DEFAULT_UI_SETTINGS,
  providers: emptyProviders,
  document: { version: 1 },
  ledger: EMPTY_ORGANIZATION_LEDGER,
  ...overrides,
});

const userTagRules = (count: number): TagRule[] =>
  Array.from({ length: count }, (_, index) => ({
    tag: `t${index}`,
    listed: "always" as const,
  }));

describe("applyOrganizationDocument", () => {
  it("leaves everything untouched for an empty document", () => {
    const result = applyOrganizationDocument(input());
    expect(result).toEqual({
      uiPatch: {},
      providers: null,
      ledger: EMPTY_ORGANIZATION_LEDGER,
      skipped: [],
    });
  });

  it("writes a recommended value the user has not changed and records it", () => {
    const result = applyOrganizationDocument(
      input({
        document: {
          version: 1,
          settings: { theme: { strength: "recommended", value: "dark" } },
        },
      }),
    );
    expect(result.uiPatch).toEqual({ theme: "dark" });
    expect(result.ledger.settings.theme).toBe("dark");
  });

  it("keeps a recommended value the user has changed and does not record it", () => {
    const result = applyOrganizationDocument(
      input({
        ui: { ...DEFAULT_UI_SETTINGS, theme: "light" },
        document: {
          version: 1,
          settings: { theme: { strength: "recommended", value: "dark" } },
        },
      }),
    );
    expect(result.uiPatch).toEqual({});
    expect(result.ledger.settings).not.toHaveProperty("theme");
  });

  it("applies a fixed value over a user change", () => {
    const result = applyOrganizationDocument(
      input({
        ui: { ...DEFAULT_UI_SETTINGS, providerCacheMaxAgeMinutes: 30 },
        document: {
          version: 1,
          settings: {
            providerCacheMaxAgeMinutes: { strength: "fixed", value: 20 },
          },
        },
      }),
    );
    expect(result.uiPatch).toEqual({ providerCacheMaxAgeMinutes: 20 });
    expect(result.ledger.settings.providerCacheMaxAgeMinutes).toBe(20);
  });

  it("drops a withdrawn setting from the ledger without changing the value", () => {
    const applied = applyOrganizationDocument(
      input({
        document: {
          version: 1,
          settings: { theme: { strength: "recommended", value: "dark" } },
        },
      }),
    );
    const result = applyOrganizationDocument(
      input({
        ui: { ...DEFAULT_UI_SETTINGS, theme: "dark" },
        ledger: applied.ledger,
        document: { version: 1 },
      }),
    );
    expect(result.uiPatch).toEqual({});
    expect(result.ledger.settings).not.toHaveProperty("theme");
  });

  it("writes the whole console enhancement record when one name changes", () => {
    const result = applyOrganizationDocument(
      input({
        ui: {
          ...DEFAULT_UI_SETTINGS,
          consoleEnhancements: {
            ...DEFAULT_CONSOLE_ENHANCEMENTS,
            japaneseMenuFit: false,
          },
        },
        document: {
          version: 1,
          settings: {
            consoleEnhancements: {
              tabGrouping: { strength: "fixed", value: false },
            },
          },
        },
      }),
    );
    expect(result.uiPatch.consoleEnhancements).toEqual({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      japaneseMenuFit: false,
      tabGrouping: false,
    });
  });

  it("writes a tag rule without strength and replaces the user rule in place", () => {
    const document: OrganizationDocument = {
      version: 1,
      tagRules: [
        {
          tag: "prod",
          listed: "always",
          color: "#d13212",
          strength: "fixed",
        },
      ],
    };
    const result = applyOrganizationDocument(
      input({
        ui: {
          ...DEFAULT_UI_SETTINGS,
          tagRules: [
            { tag: "dev", listed: "always" },
            { tag: "prod", listed: "search" },
          ],
        },
        document,
      }),
    );
    expect(result.uiPatch.tagRules).toEqual([
      { tag: "dev", listed: "always" },
      { tag: "prod", listed: "always", color: "#d13212" },
    ]);
    expect(result.ledger.tagRules.prod).toEqual({
      tag: "prod",
      listed: "always",
      color: "#d13212",
    });
  });

  it("skips a recommended tag rule when the user list is full", () => {
    const result = applyOrganizationDocument(
      input({
        ui: { ...DEFAULT_UI_SETTINGS, tagRules: userTagRules(MAX_TAG_RULES) },
        document: {
          version: 1,
          tagRules: [{ tag: "new", listed: "always", strength: "recommended" }],
        },
      }),
    );
    expect(result.skipped).toEqual(["tagRule:new"]);
    expect(result.uiPatch).not.toHaveProperty("tagRules");
  });

  it("adds a recommended organization provider to an empty list", () => {
    const result = applyOrganizationDocument(
      input({ document: { version: 1, providers: [team] } }),
    );
    expect(result.providers?.providers).toEqual([
      organizationProviderEntry(team),
    ]);
    expect(result.ledger.providers["s3-org-team"]).toEqual(
      organizationProviderEntry(team),
    );
    expect(result.skipped).toEqual([]);
  });

  it.each([
    ["ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws", "Company AWS"],
    ["ssoins-sanitizedportalx", "Company AWS"],
    ["ssoins-sanitizedportalx-2", "Company AWS"],
    ["my portal", "my portal"],
  ])(
    "names the setup provider after the document unless it was named by hand (%s)",
    (name, expected) => {
      const awsDeployment = {
        kind: "identity-center" as const,
        startUrl:
          "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws",
        oidcRegion: "ap-northeast-1",
      };
      const portal: OrganizationProvider = {
        ...roles,
        id: "portal",
        name: "Company AWS",
        sources: ["identity-center"],
        region: "",
        bucket: "",
        key: "",
        awsDeployment,
        fetchIdentity: null,
      };
      expect(
        parseOrganizationDocument(
          JSON.stringify({ version: 1, providers: [portal] }),
        ).ok,
      ).toBe(true);
      const setup: ProviderEntry = {
        ...organizationProviderEntry(portal),
        id: "s3-setup0000",
        name,
        derivedFrom: "ssoins-sanitizedportalx",
      };
      const result = applyOrganizationDocument(
        input({
          providers: { schemaVersion: 2, providers: [setup] },
          document: { version: 1, providers: [portal] },
          setupProviderId: setup.id,
        }),
      );
      expect(result.providers?.providers ?? [setup]).toEqual([
        { ...setup, name: expected },
      ]);
    },
  );

  it.each(["Company #1\n", "Taken"])(
    "keeps the automatic name when the document's cannot be used (%j)",
    (documentName) => {
      const startUrl =
        "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
      const portal: OrganizationProvider = {
        ...roles,
        id: "portal",
        name: documentName,
        sources: ["identity-center"],
        awsDeployment: {
          kind: "identity-center",
          startUrl,
          oidcRegion: "ap-northeast-1",
        },
      };
      const setup: ProviderEntry = {
        ...organizationProviderEntry(portal),
        id: "s3-setup0000",
        name: "ssoins-sanitizedportalx",
      };
      const result = applyOrganizationDocument(
        input({
          providers: {
            schemaVersion: 2,
            providers: [setup, { ...mine, derivedFrom: "Taken" }],
          },
          document: { version: 1, providers: [portal] },
          setupProviderId: setup.id,
        }),
      );
      expect(result.providers).toBeNull();
    },
  );

  it("does not take a session's own name for an automatic one", () => {
    expect(
      isAutomaticPortalName("example", "https://example.awsapps.com/start"),
    ).toBe(false);
  });

  it("does not duplicate a user provider's target and reports the document id", () => {
    const result = applyOrganizationDocument(
      input({
        providers: { schemaVersion: 2, providers: [mine] },
        document: { version: 1, providers: [roles] },
      }),
    );
    expect(result.skipped).toEqual(["provider:roles"]);
    expect(result.providers).toBeNull();
    expect(result.uiPatch).toEqual({});
  });

  it("skips a recommended provider when the user list has reached the entry limit", () => {
    const full: ProviderIntegrationSettings = {
      schemaVersion: 2,
      providers: Array.from({ length: MAX_PROVIDER_ENTRIES }, (_, index) => ({
        ...mine,
        id: `s3-user000${index}`,
        bucket: `example-user-${index}`,
      })),
    };
    const result = applyOrganizationDocument(
      input({ providers: full, document: { version: 1, providers: [team] } }),
    );
    expect(result.skipped).toEqual(["provider:team"]);
    expect(result.providers).toBeNull();
  });

  it("rewrites an organization provider applied as OIDC to the portal session when the document omits the method", () => {
    const portal = {
      kind: "identity-center" as const,
      startUrl: "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
      oidcRegion: "ap-northeast-1",
    };
    for (const strength of ["fixed", "recommended"] as const) {
      const provider: OrganizationProvider = {
        ...roles,
        strength,
        awsDeployment: portal,
      };
      const earlier = {
        ...organizationProviderEntry(provider),
        awsDeployment: portal,
      };
      const result = applyOrganizationDocument(
        input({
          providers: { schemaVersion: 2, providers: [earlier] },
          document: { version: 1, providers: [provider] },
          ledger: {
            ...EMPTY_ORGANIZATION_LEDGER,
            providers: { [earlier.id]: earlier },
          },
        }),
      );
      expect(result.providers?.providers[0], strength).toMatchObject({
        awsDeployment: {
          ...portal,
          method: "portal-session",
        },
      });
    }
  });

  it("returns no changes when the same document is applied to its own result", () => {
    const document: OrganizationDocument = {
      version: 1,
      settings: {
        theme: { strength: "recommended", value: "dark" },
        providerCacheMaxAgeMinutes: { strength: "fixed", value: 20 },
        consoleEnhancements: {
          tabGrouping: { strength: "fixed", value: true },
        },
      },
      tagRules: [
        { tag: "prod", listed: "always", color: "#d13212", strength: "fixed" },
      ],
      providers: [team],
    };
    const first = applyOrganizationDocument(input({ document }));
    expect(first.uiPatch).not.toEqual({});
    const ui: UiSettings = { ...DEFAULT_UI_SETTINGS, ...first.uiPatch };
    expect(validateUiSettings(ui)).toBe(true);
    const providers = first.providers ?? emptyProviders;
    expect(validateProviderIntegrationSettings(providers)).toBe(true);

    const second = applyOrganizationDocument(
      input({ ui, providers, document, ledger: first.ledger }),
    );
    expect(second.uiPatch).toEqual({});
    expect(second.providers).toBeNull();
    expect(second.ledger).toEqual(first.ledger);
  });

  it("does not mutate its inputs", () => {
    const ui: UiSettings = structuredClone({
      ...DEFAULT_UI_SETTINGS,
      tagRules: [{ tag: "prod", listed: "search" }],
    });
    const providers = structuredClone({
      schemaVersion: 2,
      providers: [mine],
    }) as ProviderIntegrationSettings;
    const ledger = structuredClone({
      ...EMPTY_ORGANIZATION_LEDGER,
      settings: { theme: "dark" },
    }) as typeof EMPTY_ORGANIZATION_LEDGER;
    const document = structuredClone({
      version: 1,
      tagRules: [{ tag: "prod", listed: "always", strength: "fixed" }],
    }) as OrganizationDocument;
    const snapshot = structuredClone({ ui, providers, ledger, document });

    applyOrganizationDocument({ ui, providers, document, ledger });

    expect({ ui, providers, ledger, document }).toEqual(snapshot);
  });
});
