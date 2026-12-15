import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildProviderEntry,
  formatConfigurationDiagnostic,
  describeProviderPhase,
  describeProviderTerminal,
  identityCenterDeploymentFromValues,
  providerCopy,
} from "../src/application/provider-ui";
import { formatS3Uri, parseS3Uri } from "../src/domain/s3-configuration";
import {
  defaultProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// The provider editor now lives in its own module, mounted by the options page
// and never by the popup.
const configurationFieldIds = [
  "provider-editor-name",
  "provider-editor-kind",
  "provider-editor-s3-uri",
  "provider-editor-ic-start-url",
  "provider-editor-ic-region",
  "provider-editor-ic-account",
  "provider-editor-ic-role",
  "provider-editor-endpoint",
  "provider-editor-save",
];

// The manual INI editor and the diagnostics log moved off the cramped action
// popup; these ids must exist on the options page and nowhere else.
const movedFromPopupIds = ["ini", "config-activate"];

describe("Options page surface", () => {
  it("declares an in-tab options page without widening permissions", () => {
    const manifest = JSON.parse(read("public/manifest.json")) as Record<
      string,
      unknown
    >;
    const optionsUi = manifest.options_ui as Record<string, unknown>;

    expect(optionsUi).toEqual({ page: "options.html", open_in_tab: true });
    expect(manifest.permissions).toEqual([
      "storage",
      "tabs",
      "alarms",
      "offscreen",
      "tabGroups",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions` below.
      "scripting",
      "idle",
      // Redirecting the loopback sign-in callback only acts on hosts the
      // extension holds permission for, and carries no install warning.
      "declarativeNetRequestWithHostAccess",
    ]);
    expect(manifest.host_permissions).toEqual([
      "https://*.console.aws.amazon.com/*",
      "https://*.signin.aws.amazon.com/*",
    ]);
    expect(manifest.optional_host_permissions).toEqual([
      "https://*.amazonaws.com/*",
      "http://127.0.0.1/*",
      "https://*.app.aws/*",
    ]);
    expect(manifest).not.toHaveProperty("optional_permissions");
    expect(optionsUi.page).not.toMatch(/^(?:https?:)?\/\//i);
  });

  it("builds the options entry the same way as the popup entry", () => {
    const vite = read("vite.config.ts");

    expect(vite).toContain('popup: "popup.html"');
    expect(vite).toContain('options: "options.html"');
    expect(read("package.json")).toContain("popup.html options.html");
  });

  it("moves configuration out of the popup and links to the options page", () => {
    const popup = read("src/popup.ts");

    for (const id of configurationFieldIds)
      expect(popup).not.toContain(`"${id}"`);
    expect(popup).toContain("chrome.runtime.openOptionsPage()");
    // The session details live in a window the options page opens, and what
    // that window shows is checked by driving it:
    // tests/session-advanced-section.test.ts and tests/wiring-options.test.ts.
  });

  it("hosts the manual INI editor on the options page and nowhere else", () => {
    const popup = read("src/popup.ts");
    const options = read("src/options.ts");

    for (const id of movedFromPopupIds) expect(options).toContain(`"${id}"`);
    expect(options).toContain('iniEditor.id = "ini"');
    expect(options).toContain('manualLabel.htmlFor = "ini"');
    expect(options).toContain('"ACTIVATE_MANUAL_CONFIGURATION"');
    expect(options).toContain('"GET_ACTIVE_CONFIGURATION"');
    expect(options).toContain("options-manual-title");

    // Nothing of the moved form may survive in the popup: no editor, no
    // activate action, no manual copy keys, and no INI-specific styling.
    for (const id of movedFromPopupIds) expect(popup).not.toContain(`"${id}"`);
    expect(popup).not.toContain("ACTIVATE_MANUAL_CONFIGURATION");
    expect(popup).not.toMatch(/\bactivate\b/);
    expect(popup).not.toContain("manualConfiguration");
    expect(popup).not.toContain("iniPlaceholder");
    expect(read("src/application/popup-localization.ts")).not.toContain(
      "activateConfiguration",
    );
    expect(read("src/locales/en/popup.ts")).not.toContain(
      "activateConfiguration",
    );
  });

  // What the section BUILDS is checked by building it, in
  // tests/mounted-surfaces.test.ts and below. What is left here is where it is
  // mounted and where it is not — a fact about the two entry scripts.
  it("gives the diagnostics log a section on the options page and none in the popup", () => {
    const options = read("src/options.ts");
    const popup = read("src/popup.ts");

    expect(options).toContain("createProviderDiagnosticsSection(");
    expect(options).toContain("onOperationSettled");

    // No diagnostics remnants in the popup: not the section, not the copy,
    // not the CSS.
    expect(popup).not.toContain("createProviderDiagnosticsSection");
    expect(popup).not.toContain("includeDiagnostics");
    expect(popup).not.toContain("GET_PROVIDER_DIAGNOSTICS");
    expect(read("src/popup.css")).not.toContain(".provider-diagnostics");
    expect(read("src/options.css")).toContain(".diagnostics-log");
  });

  it("renders rejected-configuration diagnostics with profile, key, and message", () => {
    const en = formatConfigurationDiagnostic("en", {
      severity: "error",
      code: "PROFILE_UNUSABLE",
      profile: "team-admin",
      key: "role_arn",
      message: "role_arn is missing.",
    });
    const ja = formatConfigurationDiagnostic("ja", {
      severity: "error",
      code: "PROFILE_UNUSABLE",
      message: "role_arn is missing.",
    });

    expect(en).toContain("PROFILE_UNUSABLE");
    expect(en).toContain("team-admin/role_arn");
    expect(en).toContain("role_arn is missing.");
    expect(ja).toContain("エラー");
    expect(ja).toContain("role_arn is missing.");
    expect(ja).not.toContain("/");
  });

  it("shares provider transport, copy, and permission logic between both pages", () => {
    const popup = read("src/popup.ts");
    const options = read("src/options.ts");
    const panel = read("src/application/provider-status-panel.ts");

    expect(options).toContain('from "./application/provider-status-panel"');
    expect(options).toContain('from "./application/provider-ui"');
    // Only the shared modules may talk to the provider transport or derive
    // connect origins; the pages must not re-implement either.
    for (const source of [popup, options])
      expect(source).not.toContain("validateProviderIntegrationResponse");
    for (const source of [popup, options])
      expect(source).not.toMatch(/chrome\.permissions\.request\(/);
    expect(panel).toContain("ensureConnectPermissions(");
    expect(popup).not.toContain("connectPermissionOrigins");
    expect(options).not.toContain("connectPermissionOrigins");
  });
});

describe("Shared provider UI helpers", () => {
  it("localizes every provider string in both ja and en", () => {
    const ja = providerCopy("ja");
    const en = providerCopy("en");

    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
    // Almost every parameterised string interpolates the words it is given.
    // The refresh summary counts instead, so it gets the shape it counts.
    const argumentsFor = (key: string): unknown[] =>
      key === "refreshSummary"
        ? [{ ok: 2, failed: 1, skipped: 1 }]
        : ["x", "y", "z"];
    for (const copy of [ja, en])
      for (const [key, value] of Object.entries(copy)) {
        if (typeof value === "string") expect(value.length).toBeGreaterThan(0);
        else if (typeof value === "function")
          expect(
            (value as (...args: unknown[]) => string)(...argumentsFor(key))
              .length,
          ).toBeGreaterThan(0);
        else
          for (const nested of Object.values(value))
            expect(String(nested).length).toBeGreaterThan(0);
        expect(key.length).toBeGreaterThan(0);
      }
    // Nested vocabularies (provider names, storage modes, budget states) have
    // to name the same things in both locales, or one language silently loses
    // a row of the table.
    for (const [key, value] of Object.entries(ja))
      if (typeof value === "object" && value !== null)
        expect(Object.keys(value).sort()).toEqual(
          Object.keys(en[key as keyof typeof en] as object).sort(),
        );
    expect(ja.kindNames.s3).toBe(en.kindNames.s3);
  });

  it("reports the exact invalid Identity Center field instead of throwing", () => {
    const valid = {
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
      accountId: "123456789012",
      roleName: "ConfigReader",
      fetchProfile: "",
      // The S3 source is on, so an identity is required and a blank one is an
      // error rather than an allowed "nothing needs one".
      readsS3: true,
    };

    expect(identityCenterDeploymentFromValues(valid)).toEqual({
      ok: true,
      deployment: {
        kind: "identity-center",
        startUrl: valid.startUrl,
        oidcRegion: valid.oidcRegion,
      },
      fetchIdentity: {
        kind: "assignment",
        accountId: valid.accountId,
        roleName: valid.roleName,
      },
    });
    expect(
      identityCenterDeploymentFromValues({ ...valid, startUrl: "http://x" }),
    ).toEqual({ ok: false, field: "startUrl" });
    expect(
      identityCenterDeploymentFromValues({ ...valid, oidcRegion: "nope!" }),
    ).toEqual({ ok: false, field: "oidcRegion" });
    expect(
      identityCenterDeploymentFromValues({ ...valid, accountId: "12345" }),
    ).toEqual({ ok: false, field: "accountId" });
    expect(
      identityCenterDeploymentFromValues({ ...valid, roleName: "" }),
    ).toEqual({ ok: false, field: "roleName" });
  });

  it("parses only exact S3 object URIs and round-trips saved settings", () => {
    expect(parseS3Uri("s3://config-bucket/team/roles.ini")).toEqual({
      bucket: "config-bucket",
      key: "team/roles.ini",
    });
    for (const invalid of [
      "https://config-bucket/roles.ini",
      "s3://config-bucket/",
      "s3://config-bucket/roles.ini?versionId=1",
      "s3://Config_Bucket/roles.ini",
      "s3://config-bucket/roles.ini#fragment",
    ])
      expect(parseS3Uri(invalid)).toBeNull();

    const entry = buildProviderEntry(
      {
        id: null,
        name: "Team roles",
        kind: "s3",
        sources: ["s3"],
        enabled: true,
        deployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "ap-northeast-1",
        },
        fetchIdentity: {
          kind: "assignment",
          accountId: "123456789012",
          roleName: "ConfigReader",
        },
        s3: {
          bucket: "config-bucket",
          key: "team/roles.ini",
          region: "ap-northeast-1",
        },
        endpoint: "",
      },
      [],
    ) as Extract<ProviderEntry, { kind: "s3" }>;

    const settings = {
      ...defaultProviderIntegrationSettings(),
      providers: [entry],
    };
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(formatS3Uri(entry)).toBe("s3://config-bucket/team/roles.ini");
  });

  it("trims a loopback endpoint and keeps the entry free of S3 fields", () => {
    const entry = buildProviderEntry(
      {
        id: null,
        name: "Local service",
        kind: "loopback",
        enabled: true,
        sources: ["s3"],
        deployment: null,
        s3: null,
        endpoint: " http://127.0.0.1:8765/config ",
      },
      [],
    ) as Extract<ProviderEntry, { kind: "loopback" }>;

    const settings = {
      ...defaultProviderIntegrationSettings(),
      providers: [entry],
    };
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(entry.endpoint).toBe("http://127.0.0.1:8765/config");
    expect(entry).not.toHaveProperty("bucket");
  });

  it("describes terminal results and keeps a loading phase non-terminal", () => {
    const copy = providerCopy("en");
    const response = {
      protocolVersion: 1 as const,
      requestId: "r",
      ok: true,
      code: null,
      status: null,
      settings: null,
    };

    expect(describeProviderTerminal(copy, response)).toEqual({
      text: copy.success,
      alert: false,
    });
    expect(
      describeProviderTerminal(copy, {
        ...response,
        ok: false,
        code: "PROVIDER_FAILED",
      }),
    ).toEqual({ text: `${copy.failure} (PROVIDER_FAILED)`, alert: true });
    expect(describeProviderPhase(copy, null)).toBeNull();
    expect(
      describeProviderPhase(copy, {
        schemaVersion: 1,
        phase: "loading",
        providerId: "s3-config",
        operation: "connect",
        candidate: null,
        failureCode: null,
      }),
    ).toEqual({ text: copy.loading, alert: false, terminal: false });
    expect(
      describeProviderPhase(copy, {
        schemaVersion: 1,
        phase: "failure",
        providerId: "s3-config",
        operation: "connect",
        candidate: null,
        failureCode: "PROVIDER_UNAVAILABLE",
      }),
    ).toEqual({
      text: `${copy.failure} (PROVIDER_UNAVAILABLE)`,
      alert: true,
      terminal: true,
    });
  });
});
