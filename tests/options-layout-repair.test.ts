import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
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

// The body of a CSS rule, matched by counting braces so a nested at-rule comes
// back whole instead of up to the first "}".
const cssBlock = (css: string, header: string): string => {
  const start = css.indexOf(`${header} {`);
  expect(start, `missing CSS rule: ${header}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let index = start + header.length; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0)
        return css.slice(css.indexOf("{", start) + 1, index).trim();
    }
  }
  throw new Error(`unterminated CSS rule: ${header}`);
};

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

const alpha = (): ProviderEntry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://alpha.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    accountId: "000000000000",
    rolePatterns: ["AlphaRole"],
  },
  derivedFrom: null,
});

const beta = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Beta",
  kind: "loopback",
  enabled: false,
  endpoint: "http://127.0.0.1:8765/config",
});

const twoProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha(), beta()],
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

describe("Options shell shares the viewport height", () => {
  const css = read("src/options.css");

  it("hands the window height down to the panel, which is what scrolls", () => {
    // The shell is bounded by the viewport rather than by its content: without
    // this the page paints a fixed-size frame and the content scrolls inside
    // it, which is exactly the reported defect.
    const main = cssBlock(css, "main");
    expect(main).toContain("height: 100dvh");
    expect(main).toContain("max-height: 100dvh");
    expect(main).toContain("min-height: 0");

    // The frame does not scroll; the selected panel does.
    expect(cssBlock(css, ".options-content")).toContain("overflow: hidden");
    const panel = cssBlock(css, ".options-panel");
    expect(panel).toContain("min-height: 0");
    expect(panel).toContain("overflow: auto");
    expect(cssBlock(css, ".options-body")).toContain("min-height: 0");
  });

  // A PANEL WITH TWO SECTIONS SPLITS THE HEIGHT BETWEEN THEM.
  //
  // Filling the panel is what gives the editors their height, and it was
  // unconditional. The moment General held Display AND AWS Console, the short
  // one was stretched to half the window for four controls. The exception is
  // keyed off the panel because that is the thing that knows it has two.
  it("lets a section fill the panel only when it is the panel's only one", () => {
    expect(cssBlock(css, ".options-panel > .options-section")).toContain(
      "flex: 1 0 auto",
    );
    expect(
      cssBlock(
        css,
        ".options-panel:has(> .options-section ~ .options-section) > .options-section",
      ),
    ).toContain("flex: 0 0 auto");
    // The exception has to win, so it comes after the rule it excepts.
    expect(css.indexOf(".options-panel > .options-section {")).toBeLessThan(
      css.indexOf(".options-panel:has(> .options-section ~"),
    );
  });

  it("stops a short window from compressing a heading onto the form below it", () => {
    // A flex item shrinks below its content by default. That is what drew the
    // script description and the error code on top of the form; the
    // fix is that only the editor gives height back, not the prose.
    expect(cssBlock(css, ".options-panel > .options-section > *")).toContain(
      "flex-shrink: 0",
    );
    expect(
      cssBlock(css, ".options-panel > .options-section > .options-field-grow"),
    ).toContain("flex-shrink: 1");
    // The grow rule has to keep winning over the blanket one, so it must come
    // after it in the sheet.
    expect(css.indexOf(".options-panel > .options-section > *")).toBeLessThan(
      css.indexOf(".options-panel > .options-section > .options-field-grow"),
    );
    // Nothing is stacked out of flow to achieve any of this. A sticky table
    // header stays in the flow and legitimately needs a z-index to cover the
    // rows scrolling under it, so only out-of-flow stacking is forbidden.
    expect(css).not.toContain("position: absolute");
    for (const rule of css.split("}")) {
      if (!rule.includes("z-index")) continue;
      expect(rule, "z-index outside a sticky rule").toContain(
        "position: sticky",
      );
    }
  });

  it("leaves a narrow window with exactly one scroller", () => {
    const narrow = cssBlock(css, "@media (max-width: 720px)");
    expect(cssBlock(narrow, "main")).toContain("max-height: none");
    // The window scrolls there, so the panel stops being a second scroller.
    expect(cssBlock(narrow, ".options-panel")).toContain("overflow: visible");
    expect(cssBlock(narrow, ".options-content")).toContain("overflow: visible");
  });
});

describe("Provider list is the status view", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("renders the auth state of every row and the operations that act on it", () => {
    const selected: string[] = [];
    const connected: string[] = [];
    const disconnected: string[] = [];
    const list = listOf({
      onSelect: (providerId) => selected.push(providerId),
      onConnect: (providerId) => connected.push(providerId),
      onDisconnect: (providerId) => disconnected.push(providerId),
    });
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    list.setAuths([
      {
        schemaVersion: 1,
        method: "identity-center",
        providerId: "s3-alpha000",
        authState: "expired",
        expiresAt: null,
        phase: null,
        failureCode: null,
        approval: null,
      },
    ]);

    const text = providerCopy("en");
    const cards = findById(element, "provider-list-entries");
    expect(cards?.hidden).toBe(false);
    // The card names the provider in its own heading; there is no header row
    // to carry the vocabulary any more, because every value below the heading
    // is announced with the term it belongs to.
    const rows = cards?.children ?? [];
    expect(rows).toHaveLength(2);
    expect(rows[0].children[0].tagName).toBe("h3");
    expect(rows[0].children[0].textContent).toBe("Alpha");
    // The kind is a labelled fact in the definition list below, not a bare
    // word beside the name: an attribute of the provider announced with its
    // own term, like the target and the last fetch.
    expect(findByClass(rows[0], "provider-fact-value")[0].textContent).toBe(
      text.kindNames.s3,
    );
    // One answer to "is this provider working right now". An enabled card
    // answers with its authorization, from the same summaries the removed
    // status block used to render on its own.
    const labelOf = (row: FakeElement): string | null =>
      findByClass(row.children[1], "provider-state-label")[0]?.textContent ??
      null;
    expect(labelOf(rows[0])).toBe(text.authStateNames.expired);
    expect(rows[0].children[1].className).toContain("provider-state-expired");
    // A disabled card says so, and keeps its authorization as a term of its
    // own in the definition list rather than as a second column.
    expect(labelOf(rows[1])).toBe(text.stateDisabled);
    expect(rows[1].children[1].className).toContain("provider-state-disabled");
    const terms = findByClass(rows[1], "provider-fact-term").map(
      (term) => term.textContent,
    );
    const values = findByClass(rows[1], "provider-fact-value").map(
      (value) => value.textContent,
    );
    expect(values[terms.indexOf(text.columnAuth)]).toBe(
      text.authStateNames["not-connected"],
    );

    // Connect lives in the row and names the entry it acts on before running
    // the shared flow. Fetch does not: it is a list action now, because a
    // fetch that refreshed one source of a single script was never a
    // meaningful unit of work.
    const connect = findByClass(rows[0], "provider-row-connect")[0];
    expect(connect).toBeDefined();
    expect(connect.getAttribute("aria-label")).toContain("Alpha");
    connect.dispatch("click");
    expect(connected).toEqual(["s3-alpha000"]);
    expect(findByClass(rows[0], "provider-row-fetch")).toHaveLength(0);
    expect(findById(element, "provider-refresh-all")).not.toBeNull();

    // Disconnect drops a session rather than starting one, so it acts on the
    // same entry from the details dialog that row opens.
    findByClass(rows[0], "provider-row-details")[0].dispatch("click");
    const disconnect = findById(element, "provider-details-disconnect");
    expect(disconnect?.getAttribute("aria-label")).toContain("Alpha");
    disconnect?.dispatch("click");
    expect(disconnected).toEqual(["s3-alpha000"]);
    expect(selected).toEqual(["s3-alpha000", "s3-alpha000", "s3-alpha000"]);
  });

  it("mounts no standalone provider status block on the options page", () => {
    const options = read("src/options.ts");
    const panel = read("src/application/provider-status-panel.ts");

    // The panel has no heading, picker or action row of its own: the table
    // above it carries them.
    expect(options).toContain("providerList.element.append(panelHost)");
    expect(options).not.toContain("presentation:");
    expect(panel).not.toContain("embedded");
    expect(panel).toContain('section.className = "provider-activity"');
    // The options sheet styles the embedded remainder and no longer carries a
    // box for the block that is gone.
    const css = read("src/options.css");
    expect(css).toContain(".provider-activity");
    expect(css).not.toContain(".provider-status {");
  });

  it("keeps the operations reachable from the page without the picker", () => {
    const options = read("src/options.ts");
    for (const call of [
      "panel.connect()",
      "panel.disconnect()",
      "panel.refreshProvider(providerId)",
      "panel.settle()",
    ])
      expect(options).toContain(call);
    // The panel no longer offers a fetch that announces itself through the
    // shared status line: the bulk refresh owns the reporting.
    expect(options).not.toContain("panel.fetch()");
    expect(read("src/application/provider-status-panel.ts")).not.toContain(
      "fetch: () =>",
    );
    expect(options).toContain("panel.selectProvider(providerId)");
  });
});

describe("Provider details are a modal dialog", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("opens over the list instead of replacing it, and traps focus", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());

    const dialog = findById(element, "provider-details-dialog");
    const cards = findById(element, "provider-list-entries");
    const add = findById(element, "provider-add");
    const name = findById(element, "provider-editor-name");
    expect(dialog?.tagName).toBe("dialog");
    expect(dialog?.open).toBe(false);
    expect(dialog?.getAttribute("aria-labelledby")).toBe(
      "provider-details-title",
    );
    expect(findById(dialog as FakeElement, "provider-editor")).not.toBeNull();

    add?.dispatch("click");

    expect(dialog?.open).toBe(true);
    // showModal, not open=true: the focus trap and the Escape key come from it.
    expect(dialog?.modal).toBe(true);
    // The list the entry is being added to stays on screen behind the dialog.
    expect(cards?.hidden).toBe(false);
    expect(cards?.children).toHaveLength(2);
    expect(name?.focused).toBe(1);
  });

  it("closes on Escape and on Cancel, returning focus to what opened it", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const add = findById(element, "provider-add") as FakeElement;
    const cancel = findById(element, "provider-editor-cancel") as FakeElement;

    // Escape closes the dialog itself; the section only observes the close.
    add.dispatch("click");
    dialog.close();
    expect(dialog.open).toBe(false);
    expect(add.focused).toBe(1);

    // Cancel is the same exit, taken deliberately.
    add.dispatch("click");
    cancel.dispatch("click");
    expect(dialog.open).toBe(false);
    expect(add.focused).toBe(2);

    // Opening a row returns focus to that row, not to Add: the Details button
    // it was opened from is where the focus lands.
    const details = findByClass(element, "provider-row-details")[0];
    details.dispatch("click");
    expect(dialog.open).toBe(true);
    expect(findById(element, "provider-editor-name")?.value).toBe("Alpha");
    dialog.close();
    expect(details.focused).toBe(1);
    expect(add.focused).toBe(2);
  });

  it("keeps every control and handler the editor had before the details dialog", () => {
    const list = listOf();
    const element = asFake(list.element);

    for (const id of [
      "provider-list",
      "provider-list-entries",
      "provider-list-empty",
      "provider-add",
      "provider-details-dialog",
      "provider-details-summary",
      "provider-details-view",
      "provider-details-enabled",
      "provider-details-edit",
      "provider-details-danger",
      "provider-details-disconnect",
      "provider-details-remove",
      "provider-editor",
      "provider-editor-title",
      "provider-editor-name",
      "provider-editor-kind",
      "provider-editor-s3",
      "provider-editor-s3-uri",
      // Which session this connection is, and the sentence saying what that
      // means. The start URL, region, account and role are no longer controls:
      // they are chosen or described, never typed.
      "provider-editor-ic-session",
      "provider-editor-ic-summary",
      // The identity the object is read as belongs to the S3 source, with the
      // address of the thing it reads.
      "provider-editor-ic-fetch-account",
      "provider-editor-ic-fetch-role",
      "provider-editor-loopback",
      "provider-editor-endpoint",
      "provider-editor-save",
      "provider-editor-cancel",
    ])
      expect(findById(element, id), id).not.toBeNull();

    // Per-field validation errors are wired to the controls, checked by
    // provoking one: a name that cannot be saved has to mark its own field,
    // not merely put a sentence somewhere on the page. The editor has to be
    // open for a save to mean anything.
    (findById(element, "provider-add") as FakeElement).dispatch("click");
    const name = findById(element, "provider-editor-name") as FakeElement;
    name.value = "";
    (findById(element, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    expect(name.attributes.get("aria-invalid")).toBe("true");
    const error = findById(
      element,
      "provider-editor-name-error",
    ) as FakeElement;
    expect(error.attributes.get("role")).toBe("alert");
    expect(error.textContent?.length ?? 0).toBeGreaterThan(0);
    // The kind switch still swaps the field groups, and the form never submits.
    const kind = findById(element, "provider-editor-kind") as FakeElement;
    kind.value = "loopback";
    kind.dispatch("change");
    expect(findById(element, "provider-editor-s3")?.hidden).toBe(true);
    expect(findById(element, "provider-editor-loopback")?.hidden).toBe(false);
    let prevented = false;
    findById(element, "provider-editor")?.dispatch("submit", {
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
    // Nothing in the table is ever built as markup. A negative over the whole
    // file is one of the few things only the source can answer: no rendering
    // can prove that a path which was never taken would not have used it.
    expect(read("src/application/provider-list-section.ts")).not.toMatch(
      /innerHTML|outerHTML|insertAdjacentHTML/,
    );
  });
});
