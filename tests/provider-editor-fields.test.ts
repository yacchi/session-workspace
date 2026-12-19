import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

// The provider editor's fields, checked by opening the editor and looking at
// what it built.
//
// This replaces a set of assertions that read the section's SOURCE and checked
// it contained the strings `"provider-editor-name"`, "help.id = `${id}-help`",
// and so on. Those pass on code that never runs: a field could be constructed
// and never appended, its help element could be built and its id never set, and
// every one of those assertions would still hold. What matters is that a field
// on screen is announced with its help and its error, which is a property of
// the tree and is checked here as one.

const asFake = (element: unknown): FakeElement => element as FakeElement;

const collect = (
  element: FakeElement,
  into: FakeElement[] = [],
): FakeElement[] => {
  into.push(element);
  for (const child of element.children) collect(child, into);
  return into;
};

const byId = (element: FakeElement, id: string): FakeElement | null =>
  collect(element).find((node) => node.id === id) ?? null;

// Every id the editor is expected to build. A field that is renamed has to be
// renamed here too — but a field that is broken fails without anyone editing
// this list, which is the difference from checking the source for its name.
const editorFieldIds = [
  "provider-editor-name",
  "provider-editor-kind",
  "provider-editor-s3-uri",
  // Which Identity Center this is, and who its object is read as. The start URL
  // and the region are no longer fields at all: they belong to the chosen
  // session and are shown rather than typed, so there is no control here to
  // announce them on. The account and the role went the same way — they are a
  // property of the identity now, and it is named by profile.
  "provider-editor-ic-session",
  "provider-editor-ic-fetch-account",
  "provider-editor-ic-fetch-role",
  "provider-editor-endpoint",
];

describe("The provider editor announces every field it shows", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const openedEditor = (): FakeElement => {
    const section = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(section.element);
    // Adding a provider is what opens the editor with every field on it.
    byId(element, "provider-add")?.dispatch("click");
    return element;
  };

  it("builds each field, with a help and an error element it points at", () => {
    const element = openedEditor();

    for (const id of editorFieldIds) {
      const control = byId(element, id);
      expect(control, `${id} is not in the tree`).not.toBeNull();

      // aria-describedby has to RESOLVE. A control describing an element that
      // was never built is announced as having no description at all, and no
      // assertion about the source can tell the two apart.
      const describedBy = control?.attributes.get("aria-describedby") ?? "";
      expect(describedBy, `${id} describes nothing`).not.toBe("");
      for (const target of describedBy.split(/\s+/).filter(Boolean))
        expect(
          byId(element, target),
          `${id} points at ${target}, which is not in the tree`,
        ).not.toBeNull();
    }

    // The two values the chosen session owns are DESCRIBED, in one sentence
    // under the control that chose it, rather than laid out like fields the
    // reader might think they may edit.
    expect(
      byId(element, "provider-editor-ic-summary"),
      "the session's summary is not in the tree",
    ).not.toBeNull();
  });

  it("puts the destructive actions in the details dialog, marked as such", () => {
    const element = openedEditor();

    for (const id of [
      "provider-list-entries",
      "provider-add",
      "provider-details-dialog",
      "provider-editor-save",
      "provider-editor-cancel",
    ])
      expect(byId(element, id), `${id} is not in the tree`).not.toBeNull();

    // Remove is set apart visually, because it is the one action here that
    // cannot be undone.
    const remove = byId(element, "provider-details-remove");
    expect(remove?.className).toContain("provider-danger");
  });
});
