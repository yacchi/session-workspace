import { existsSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";

import { describe, expect, it } from "vitest";

import { popupCopy } from "../src/application/popup-localization";
import {
  formatConfigurationDiagnostic,
  providerCopy,
} from "../src/application/provider-ui";
import type { Diagnostic } from "../src/domain/diagnostics";
import {
  MAX_STORED_DIAGNOSTICS,
  capDiagnostics,
  validateDiagnostics,
} from "../src/domain/diagnostics";
import { ChromeSessionActivationDiagnosticsRepository } from "../src/infrastructure/activation-diagnostics-repository";
import { validateProviderIntegrationResponse } from "../src/shared/provider-integration-messages";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// Extracts every `href="..."` / `src="..."` reference from a static HTML shell
// so it can be resolved against the filesystem. A worker moving files around
// (or leaving a stray reference to something that used to live in popup.html)
// would otherwise only be caught at `vite build` time, if at all.
const referencedAssets = (html: string): string[] => {
  const found: string[] = [];
  const pattern = /(?:href|src)="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    const value = match[1];
    if (/^https?:\/\//.test(value)) continue;
    found.push(value);
  }
  return found;
};

describe("phase7 layout adversarial checks", () => {
  it("resolves every asset popup.html and options.html reference to a real file on disk", () => {
    for (const shell of ["popup.html", "options.html"]) {
      const html = read(shell);
      const assets = referencedAssets(html);
      // Each shell must actually reference at least its own stylesheet and
      // script; an empty list here would mean the regex (or the shell) is
      // broken, not that there is nothing to check.
      expect(assets.length).toBeGreaterThanOrEqual(2);
      for (const asset of assets) {
        // A root-relative path is either a source file ("/src/popup.css") or
        // one vite serves verbatim from public/ ("/theme-init.js"); anything
        // else resolves against the shell's own directory.
        const candidates = asset.startsWith("/")
          ? [
              resolve(root, asset.slice(1)),
              resolve(root, "public", asset.slice(1)),
            ]
          : [resolve(dirname(resolve(root, shell)), asset)];
        expect(candidates.some(existsSync), asset).toBe(true);
      }
    }
  });

  it("keeps popup and provider locale copy fully bilingual: no key exists in only one of ja/en", () => {
    // TypeScript's `cond ? {ja} : {en}` pattern only rejects code that reads a
    // key missing from one branch -- it does not reject the branches
    // themselves having different key sets when nothing reads the odd one
    // out. Reflection catches what the type system silently allows.
    const popupJaKeys = Object.keys(popupCopy("ja")).sort();
    const popupEnKeys = Object.keys(popupCopy("en")).sort();
    expect(popupJaKeys).toEqual(popupEnKeys);

    const providerJaKeys = Object.keys(providerCopy("ja")).sort();
    const providerEnKeys = Object.keys(providerCopy("en")).sort();
    expect(providerJaKeys).toEqual(providerEnKeys);

    // The manual-configuration copy the worker added must be new prose in
    // both locales, not an English string silently reused as the Japanese
    // one (a placeholder INI snippet is legitimately identical, so this
    // checks the surrounding help text instead).
    const ja = providerCopy("ja");
    const en = providerCopy("en");
    for (const key of [
      "sectionManual",
      "manualHelp",
      "manualActivate",
    ] as const)
      expect(ja[key]).not.toBe(en[key]);
  });

  it("never describes the manual configuration as a provider kind you could select instead", () => {
    // The manual configuration used to be one provider kind among several and
    // the copy still explained it that way ("even when the source is not
    // manual"). It is now a separate, always-present thing with its own menu
    // entry, and no string may tell the user to select it as a source.
    const strings = (value: unknown): string[] =>
      typeof value === "string"
        ? [value]
        : typeof value === "object" && value !== null
          ? Object.values(value).flatMap(strings)
          : [];
    const stale = [
      "取得元が手動",
      "取得元として手動",
      "手動を選",
      "種別を手動",
      "manual provider",
      "manual source",
      "provider kind manual",
      "select manual",
      "selected provider is manual",
      "even when another provider is selected",
    ];
    for (const locale of ["ja", "en"] as const) {
      const copy = providerCopy(locale);
      for (const line of strings(copy))
        for (const phrase of stale)
          expect(line.toLowerCase()).not.toContain(phrase.toLowerCase());
      // And the selectable kinds themselves no longer include it.
      expect(Object.keys(copy.kindNames)).not.toContain("manual");
    }
  });

  it("caps stored activation diagnostics at MAX_STORED_DIAGNOSTICS entries and removes the key entirely on an empty write", async () => {
    const store = new Map<string, unknown>();
    const area: chrome.storage.StorageArea = {
      get: async (key: unknown) => {
        const k = key as string;
        return k in Object.fromEntries(store) ? { [k]: store.get(k) } : {};
      },
      set: async (items: Record<string, unknown>) => {
        for (const [k, v] of Object.entries(items)) store.set(k, v);
      },
      remove: async (key: unknown) => {
        for (const k of Array.isArray(key) ? key : [key as string])
          store.delete(k);
      },
    } as unknown as chrome.storage.StorageArea;
    const repository = new ChromeSessionActivationDiagnosticsRepository(area);

    const overflowing: Diagnostic[] = Array.from(
      { length: MAX_STORED_DIAGNOSTICS + 25 },
      (_, index) => ({
        severity: "error",
        code: "PROFILE_UNUSABLE",
        profile: `profile-${index}`,
        message: "Profile is not usable.",
      }),
    );
    await repository.write(overflowing);
    const storageKey = "configuration.provider.activation-diagnostics";
    const stored = store.get(storageKey);
    expect(Array.isArray(stored)).toBe(true);
    expect((stored as unknown[]).length).toBe(MAX_STORED_DIAGNOSTICS);
    expect(validateDiagnostics(stored)).toBe(true);
    // Storing the FIRST MAX_STORED_DIAGNOSTICS entries, not an arbitrary
    // subset, is what lets the most recent rejection stay legible.
    expect((stored as Diagnostic[])[0].profile).toBe("profile-0");

    // A write of an empty diagnostics list must remove the storage key
    // entirely (so `.read()` sees "never written", not "written empty"),
    // never merely `.set()` an empty array.
    await repository.write([]);
    expect(store.has(storageKey)).toBe(false);
    expect(await repository.read()).toEqual([]);
  });

  it("keeps the offending profile name intact end-to-end: capped, stored, validated, and formatted for display", () => {
    // This is the concrete regression the move was supposed to fix: a
    // CANDIDATE_INVALID / PROFILE_UNUSABLE failure must still name the
    // offending profile after passing through every stage the real message
    // path puts it through (bounding for storage, the wire-format validator,
    // then the shared formatter both pages call to render it).
    const rejected: Diagnostic = {
      severity: "error",
      code: "PROFILE_UNUSABLE",
      profile: "night-audit-role",
      key: "role_arn",
      message: "role_arn is missing.",
    };

    const capped = capDiagnostics([rejected]);
    expect(capped).toHaveLength(1);
    expect(capped[0]?.profile).toBe("night-audit-role");

    // The GET_PROVIDER_DIAGNOSTICS response contract validates this exact
    // shape before either page is allowed to render it.
    const response = validateProviderIntegrationResponse(
      {
        protocolVersion: 1,
        requestId: "diagnostics-1",
        ok: true,
        code: null,
        status: null,
        settings: null,
        diagnostics: [],
        configurationDiagnostics: capped,
      },
      "diagnostics-1",
    );
    expect(response).not.toBeNull();
    expect(response?.configurationDiagnostics).toHaveLength(1);

    const rendered = formatConfigurationDiagnostic(
      "en",
      response!.configurationDiagnostics![0]!,
    );
    expect(rendered).toContain("night-audit-role");
    expect(rendered).toContain("role_arn");
    expect(rendered).toContain("PROFILE_UNUSABLE");
  });
});
