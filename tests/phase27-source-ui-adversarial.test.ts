// Adversarial checks on the regrouped provider details dialog: each data
// source now carries its own toggle, explanation and settings, and checkboxes
// are no longer stretched to the full width of the form. These tests probe
// the seams a worker doing this kind of regrouping is likely to leave open:
// a saved value that should have been dropped, a validation failure that
// lands on the wrong element, a focus target left stale, and a "fix" that
// turns out to be a per-control patch rather than a rule scoped by control
// type.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// One Identity Center and one profile that resolves against it: the smallest
// file the editor can offer anything out of.
const MANUAL_CONFIGURATION = [
  "[sso-session corp]",
  "sso_region = ap-northeast-1",
  "sso_start_url = https://example.awsapps.com/start",
  "",
  "[profile reader]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ConfigReader",
].join("\n");

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) found.push(child);
    found.push(...findByClass(child, name));
  }
  return found;
};

const allCheckboxes = (element: FakeElement): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.type === "checkbox") found.push(child);
    found.push(...allCheckboxes(child));
  }
  return found;
};

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

interface Surface {
  element: FakeElement;
  identityCenterToggle: FakeElement;
  s3Toggle: FakeElement;
  s3Uri: FakeElement;
  s3UriField: FakeElement;
  save: FakeElement;
  sourcesError: FakeElement;
}

const surfaceFor = (
  settings: ProviderIntegrationSettings,
  onSave: (
    providers: ProviderIntegrationSettings["providers"],
  ) => Promise<ProviderIntegrationSettings>,
): Surface => {
  const list = createProviderListSection({
    locale: "en",
    onSave,
    permissions: { contains: async () => true, request: async () => true },
  });
  const element = asFake(list.element);
  list.setSettings(settings);
  // A connection is CHOSEN out of the reader's static configuration, so the
  // editor has nothing to offer until it has been given one. Handing it over
  // before the dialog opens is what the options page does.
  list.setManualConfiguration(parseIni(MANUAL_CONFIGURATION, "tolerant"));
  (findById(element, "provider-add") as FakeElement).dispatch("click");
  return {
    element,
    identityCenterToggle: findById(
      element,
      "provider-editor-source-identity-center",
    ) as FakeElement,
    s3Toggle: findById(element, "provider-editor-source-s3") as FakeElement,
    s3Uri: findById(element, "provider-editor-s3-uri") as FakeElement,
    s3UriField: findByClass(element, "provider-source-settings")[0],
    save: findById(element, "provider-editor-save") as FakeElement,
    sourcesError: findById(
      element,
      "provider-editor-sources-error",
    ) as FakeElement,
  };
};

const value = (element: FakeElement, id: string, next: string): void => {
  (findById(element, id) as FakeElement).value = next;
};

// Everything the editor needs before a save can get as far as the sources. The
// session's own two values are not among it any more: they are chosen, and the
// dropdown already holds the only session this configuration describes.
const fillIdentityCenter = (element: FakeElement): void => {
  expect(
    (findById(element, "provider-editor-ic-session") as FakeElement).value,
  ).toBe("corp");
  value(element, "provider-editor-ic-fetch-account", "210987654321");
  value(element, "provider-editor-ic-fetch-role", "ExampleRole");
};

describe("phase27 provider source UI adversarial", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("toggles the S3 field live and back to inert, without touching the Identity Center group", () => {
    const ui = surfaceFor(defaultProviderIntegrationSettings(), async (p) => ({
      ...defaultProviderIntegrationSettings(),
      providers: p,
    }));

    // Starts off: inert and disabled.
    expect(ui.s3Toggle.checked).toBe(false);
    expect(ui.s3Uri.disabled).toBe(true);
    expect(ui.s3UriField.classList.contains("options-field-inert")).toBe(true);

    // On: live and enabled.
    ui.s3Toggle.checked = true;
    ui.s3Toggle.dispatch("change");
    expect(ui.s3Uri.disabled).toBe(false);
    expect(ui.s3UriField.classList.contains("options-field-inert")).toBe(false);
    // Identity Center was never touched by flipping S3.
    expect(ui.identityCenterToggle.checked).toBe(true);
    expect(ui.identityCenterToggle.disabled).toBe(false);

    // Off again: back to inert and disabled, not stuck live from the flip.
    ui.s3Toggle.checked = false;
    ui.s3Toggle.dispatch("change");
    expect(ui.s3Uri.disabled).toBe(true);
    expect(ui.s3UriField.classList.contains("options-field-inert")).toBe(true);
  });

  it("drops a typed S3 URI from the saved entry when the S3 source is off", async () => {
    let saved: ProviderIntegrationSettings["providers"] | null = null;
    const ui = surfaceFor(defaultProviderIntegrationSettings(), async (p) => {
      saved = p;
      return { ...defaultProviderIntegrationSettings(), providers: p };
    });

    fillIdentityCenter(ui.element);
    // The S3 source stays off (default state after Add), but the operator
    // typed an address into its field anyway -- the field is on screen and
    // nothing stops a stray value being left in it before the source is
    // switched on and off again, or before it is ever switched on at all.
    expect(ui.s3Toggle.checked).toBe(false);
    value(ui.element, "provider-editor-s3-uri", "s3://leftover-bucket/key");

    ui.save.dispatch("click");
    await settled();

    expect(saved).not.toBeNull();
    const entry = saved![0];
    expect(entry.kind).toBe("s3");
    if (entry.kind !== "s3") throw new Error("unreachable");
    expect(entry.sources).toEqual(["identity-center"]);
    // The typed value must not have been carried into the saved record: the
    // source that reads it was off, so the field is inert and whatever sits
    // in it is not data.
    expect(entry.bucket).toBe("");
    expect(entry.key).toBe("");
    expect(entry.region).toBe("");
  });

  it("refuses to save with both sources off, and sends focus back to the fieldset rather than silently failing", async () => {
    let saveCalled = false;
    const ui = surfaceFor(defaultProviderIntegrationSettings(), async (p) => {
      saveCalled = true;
      return { ...defaultProviderIntegrationSettings(), providers: p };
    });
    const text = providerCopy("en");

    fillIdentityCenter(ui.element);
    ui.identityCenterToggle.checked = false;
    ui.identityCenterToggle.dispatch("change");
    expect(ui.s3Toggle.checked).toBe(false);

    const focusedBefore = ui.identityCenterToggle.focused;
    ui.save.dispatch("click");
    await settled();

    expect(saveCalled).toBe(false);
    expect(ui.sourcesError.textContent).toBe(text.providerSourcesRequired);
    // Focus is sent to a control the operator can act on immediately, not left
    // wherever it happened to be.
    expect(ui.identityCenterToggle.focused).toBeGreaterThan(focusedBefore);
  });

  it("keeps a per-field validation error on the S3 control while its source is on, not on the fieldset", async () => {
    let saveCalled = false;
    const ui = surfaceFor(defaultProviderIntegrationSettings(), async (p) => {
      saveCalled = true;
      return { ...defaultProviderIntegrationSettings(), providers: p };
    });
    const text = providerCopy("en");

    fillIdentityCenter(ui.element);
    ui.s3Toggle.checked = true;
    ui.s3Toggle.dispatch("change");
    value(ui.element, "provider-editor-s3-uri", "not-a-uri");

    const focusedBefore = ui.s3Uri.focused;
    ui.save.dispatch("click");
    await settled();

    expect(saveCalled).toBe(false);
    // The fieldset-level error (for "no source selected") must stay empty:
    // this is a per-field failure of one control, not a failure of the
    // question the fieldset asks.
    expect(ui.sourcesError.textContent ?? "").toBe("");
    expect(ui.s3Uri.getAttribute("aria-invalid")).toBe("true");
    expect(ui.s3Uri.focused).toBeGreaterThan(focusedBefore);
    const error = findById(ui.element, "provider-editor-s3-uri-error");
    expect(error?.textContent).toBe(text.fieldInvalid(text.uri));
  });

  it("sizes every checkbox in the dialog as a checkbox, by element type, not by a class carrying its own width", () => {
    const ui = surfaceFor(defaultProviderIntegrationSettings(), async (p) => ({
      ...defaultProviderIntegrationSettings(),
      providers: p,
    }));
    // Open the details view of the existing (just-added, then cancelled? no --
    // use the general preferences checkbox too, which shares the same rule) --
    // collect every checkbox the editor currently has on screen.
    const checkboxes = allCheckboxes(ui.element);
    expect(checkboxes.length).toBeGreaterThanOrEqual(2);
    for (const checkbox of checkboxes) {
      // None of them carry an inline style: the fix lives in a stylesheet rule
      // keyed on the control type, never a per-node JS override bolted onto
      // just this one checkbox.
      expect(checkbox.style.properties.size).toBe(0);
    }

    // The stylesheet itself: sized once, for input[type=checkbox] (and radio),
    // not re-declared per class that happens to wrap one.
    const popup = read("src/popup.css");
    const checkboxRuleIndex = popup.indexOf('input[type="checkbox"]');
    expect(checkboxRuleIndex).toBeGreaterThanOrEqual(0);
    const options = read("src/options.css");
    // No one-off overrides scoped to a single control's class remain: those
    // would mean the fix was patched per place rather than by control type.
    expect(options).not.toContain("provider-editor-source-s3 {");
    expect(options).not.toContain("provider-editor-source-identity-center {");
    expect(options).not.toMatch(/#provider-editor-source-\w+\s*\{[^}]*width/);
  });
});
