import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// The body of a CSS rule, matched by counting braces so a nested at-rule comes
// back whole instead of up to the first "}".
const cssBlock = (css: string, header: string): string => {
  const start = css.indexOf(`${header} {`);
  expect(start, `missing CSS rule: ${header}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let index = css.indexOf("{", start); index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0)
        return css.slice(css.indexOf("{", start) + 1, index).trim();
    }
  }
  throw new Error(`unterminated CSS rule: ${header}`);
};

// One Identity Center and one profile that resolves against it: the smallest
// file the editor can offer a connection out of.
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

const contains = (parent: FakeElement, node: FakeElement): boolean => {
  for (const child of parent.children) {
    if (child === node) return true;
    if (contains(child, node)) return true;
  }
  return false;
};

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

interface Surface {
  element: FakeElement;
  identityCenterGroup: FakeElement;
  s3Group: FakeElement;
  identityCenterToggle: FakeElement;
  s3Toggle: FakeElement;
  s3Uri: FakeElement;
  save: FakeElement;
}

// The editor is opened through Add, which is the one way into it that needs no
// existing provider: the shape of a source group does not depend on whether the
// connection already exists.
const surface = (): Surface => {
  const list = createProviderListSection({
    locale: "en",
    onSave: async (providers) => ({
      ...defaultProviderIntegrationSettings(),
      providers,
    }),
  });
  const element = asFake(list.element);
  list.setSettings(defaultProviderIntegrationSettings());
  // A connection is chosen out of the reader's static configuration, so the
  // editor has nothing to offer until it has been given one.
  list.setManualConfiguration(parseIni(MANUAL_CONFIGURATION, "tolerant"));
  (findById(element, "provider-add") as FakeElement).dispatch("click");
  return {
    element,
    identityCenterGroup: findById(
      element,
      "provider-editor-source-group-identity-center",
    ) as FakeElement,
    s3Group: findById(
      element,
      "provider-editor-source-group-s3",
    ) as FakeElement,
    identityCenterToggle: findById(
      element,
      "provider-editor-source-identity-center",
    ) as FakeElement,
    s3Toggle: findById(element, "provider-editor-source-s3") as FakeElement,
    s3Uri: findById(element, "provider-editor-s3-uri") as FakeElement,
    save: findById(element, "provider-editor-save") as FakeElement,
  };
};

describe("a data source is one unit: its switch, its words and its own settings", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("gives every source a group carrying its own toggle and explanation", () => {
    const ui = surface();
    const text = providerCopy("en");

    for (const [group, toggle, kind] of [
      [ui.identityCenterGroup, ui.identityCenterToggle, "identity-center"],
      [ui.s3Group, ui.s3Toggle, "s3"],
    ] as const) {
      expect(group).not.toBeNull();
      expect(contains(group, toggle)).toBe(true);
      expect(toggle.type).toBe("checkbox");
      // The words beside the box, and the sentence below it saying what the
      // source reads: both belong to this group and to nothing else.
      const help = findById(group, `${toggle.id}-help`) as FakeElement;
      expect(help.textContent).toBe(text.sourceKindHelp[kind]);
      expect(toggle.getAttribute("aria-describedby")).toBe(help.id);
      expect(help.textContent).not.toBe("");
    }

    // Both groups live in the one fieldset that asks the question.
    const sources = findById(ui.element, "provider-editor-sources");
    expect(sources).not.toBeNull();
    expect(contains(sources as FakeElement, ui.s3Group)).toBe(true);
    expect(contains(sources as FakeElement, ui.identityCenterGroup)).toBe(true);
  });

  it("puts the S3 address inside the S3 source and nowhere else", () => {
    const ui = surface();

    expect(contains(ui.s3Group, ui.s3Uri)).toBe(true);
    // Not among the deployment fields: which session this connection is, the
    // two values that session owns, and the profile its object is read as all
    // belong to the connection, and stay where they were.
    const deployment = findById(
      ui.element,
      "provider-editor-s3",
    ) as FakeElement;
    expect(contains(deployment, ui.s3Uri)).toBe(false);
    for (const id of [
      "provider-editor-ic-session",
      "provider-editor-ic-summary",
    ])
      expect(
        contains(deployment, findById(ui.element, id) as FakeElement),
        id,
      ).toBe(true);
    // THE IDENTITY IS A SETTING OF THE S3 SOURCE, not of the connection. A
    // connection that reads no object needs none, so it belongs beside the
    // address of the object it reads and nowhere else.
    expect(
      contains(
        deployment,
        findById(ui.element, "provider-editor-ic-fetch-role") as FakeElement,
      ),
    ).toBe(false);
    // The Identity Center source has no settings of its own, so its group is
    // the switch and the sentence and nothing more.
    expect(ui.identityCenterGroup.children).toHaveLength(2);
  });

  it("makes the S3 address inert while its source is off, and live when it is on", () => {
    const ui = surface();
    const uriField = findByClass(ui.s3Group, "provider-source-settings")[0];

    // An added connection starts on Identity Center alone.
    expect(ui.s3Toggle.checked).toBe(false);
    expect(ui.s3Uri.disabled).toBe(true);
    expect(uriField.classList.contains("options-field-inert")).toBe(true);
    expect(ui.s3Group.classList.contains("provider-source-group-on")).toBe(
      false,
    );

    ui.s3Toggle.checked = true;
    ui.s3Toggle.dispatch("change");
    expect(ui.s3Uri.disabled).toBe(false);
    expect(uriField.classList.contains("options-field-inert")).toBe(false);
    expect(ui.s3Group.classList.contains("provider-source-group-on")).toBe(
      true,
    );
  });

  it("still reports a validation failure on the field it belongs to", async () => {
    const ui = surface();
    const text = providerCopy("en");
    const value = (id: string, next: string): void => {
      (findById(ui.element, id) as FakeElement).value = next;
    };

    value("provider-editor-name", "Production org");
    // The session is already chosen — it is the only one the file describes —
    // and the S3 source needs an identity to read its object as.
    expect(
      (findById(ui.element, "provider-editor-ic-session") as FakeElement).value,
    ).toBe("corp");
    value("provider-editor-ic-fetch-account", "210987654321");
    value("provider-editor-ic-fetch-role", "ExampleRole");
    ui.s3Toggle.checked = true;
    ui.s3Toggle.dispatch("change");
    value("provider-editor-s3-uri", "not-an-s3-uri");

    ui.save.dispatch("click");
    await settled();

    // The message is on the S3 address, inside the source that owns it, and the
    // control says it is invalid.
    const error = findById(ui.s3Group, "provider-editor-s3-uri-error");
    expect(error?.textContent).toBe(text.fieldInvalid(text.uri));
    expect(ui.s3Uri.getAttribute("aria-invalid")).toBe("true");

    // And a connection that reads nothing still answers on the fieldset.
    ui.s3Toggle.checked = false;
    ui.s3Toggle.dispatch("change");
    ui.identityCenterToggle.checked = false;
    ui.identityCenterToggle.dispatch("change");
    ui.save.dispatch("click");
    await settled();
    expect(
      findById(ui.element, "provider-editor-sources-error")?.textContent,
    ).toBe(text.providerSourcesRequired);
  });

  it("keeps a checkbox the size of a checkbox, by control type rather than per place", () => {
    // The generic rule is for the controls that hold text; the box beside a
    // label is corrected once, where that rule lives.
    const popup = read("src/popup.css");
    expect(cssBlock(popup, "textarea,\ninput,\nselect")).toContain(
      "width: 100%",
    );
    const box = cssBlock(popup, 'input[type="checkbox"],\ninput[type="radio"]');
    expect(box).toContain("width: 16px");
    expect(box).toContain("height: 16px");
    expect(box).toContain("flex: 0 0 auto");

    // So no place that grows a checkbox patches the width again.
    const options = read("src/options.css");
    expect(options).not.toContain("#options-general .options-check input");
    expect(options).not.toContain(".provider-details-check input");
    // The box reads left of its words, once, for every check on the page.
    expect(cssBlock(options, ".options-check label")).toContain(
      "display: flex",
    );
    // A class that sets a display value defines its hidden rule too.
    expect(cssBlock(options, ".options-check label[hidden]")).toContain(
      "display: none",
    );
  });
});
