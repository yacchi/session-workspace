import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const find = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) {
    return element;
  }
  for (const child of element.children) {
    const hit = find(child, id);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = find(element, id);
  if (!found) {
    throw new Error(`missing element #${id}`);
  }
  return found;
};

const entryOf = (derivedFrom: string | null): ProviderEntry => ({
  id: "s3-entry000",
  name: "Production",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "111111111111",
    roleName: "Admin",
  },
  derivedFrom,
});

const openedOn = (entry: ProviderEntry): FakeElement => {
  const list = createProviderListSection({
    locale: "en",
    onSave: async () => null,
  });
  const element = asFake(list.element);
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers: [entry],
  });
  // The row's own control is what a reader presses; going through it rather
  // than calling an internal keeps this a test of the surface.
  const details = (function search(node: FakeElement): FakeElement | null {
    if (node.className.split(/\s+/).includes("provider-row-details")) {
      return node;
    }
    for (const child of node.children) {
      const hit = search(child);
      if (hit) {
        return hit;
      }
    }
    return null;
  })(element);
  if (!details) {
    throw new Error("the row has no details control");
  }
  details.dispatch("click");
  return element;
};

// The block a control was built into: its label, its help and its error. What
// is hidden or shown is the block, never the bare control, so this is what a
// test about visibility has to look at.
const fieldOf = (element: FakeElement, id: string): FakeElement | null => {
  const holds = (node: FakeElement): boolean =>
    node.id === id || node.children.some(holds);
  const search = (node: FakeElement): FakeElement | null => {
    for (const child of node.children) {
      const deeper = search(child);
      if (deeper) {
        return deeper;
      }
      if (
        child.className.split(/\s+/).includes("options-field") &&
        holds(child)
      )
        return child;
    }
    return null;
  };
  return search(element);
};

describe("a connection read out of the manual configuration", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("says which session it is, and where its values are written", () => {
    const element = openedOn(entryOf("prod"));

    // NOT just "you cannot change this". A value with no explanation is a dead
    // end; the value IS editable, and this says where. It is one sentence
    // rather than a row of read-only fields, because a fact laid out like a
    // field claims to be one.
    const summary = byId(element, "provider-editor-ic-summary");
    expect(summary.hidden).toBe(false);
    expect(summary.textContent).toBe(
      providerCopy("en").identityCenterSessionSummaryNamed(
        "prod",
        "https://example.awsapps.com/start",
        "ap-northeast-1",
      ),
    );
    expect(summary.textContent).toContain("prod");
  });

  it("offers no session to swap it for, because changing it would be a different Identity Center", () => {
    // The chooser exists only while a connection is being added: an entry that
    // pointed somewhere else would be a new connection wearing this one's id,
    // and its authorization, its cached payload and its diagnostics with it.
    const element = openedOn(entryOf("prod"));

    expect(fieldOf(element, "provider-editor-ic-session")?.hidden).toBe(true);
    // And it is empty, so nothing is left offered behind the hidden field.
    expect(byId(element, "provider-editor-ic-session").children).toHaveLength(
      0,
    );
  });

  it("shows a permission set it names directly, as the older setting it is", () => {
    const element = openedOn(entryOf("prod"));

    const note = byId(element, "provider-editor-ic-assignment");
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe(
      providerCopy("en").fetchAssignmentLegacy("111111111111", "Admin"),
    );
  });
});

describe("a connection somebody typed", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("names no session, and still says what it connects to", () => {
    const element = openedOn(entryOf(null));

    const summary = byId(element, "provider-editor-ic-summary");
    expect(summary.hidden).toBe(false);
    expect(summary.textContent).toBe(
      providerCopy("en").identityCenterSessionSummary(
        "https://example.awsapps.com/start",
        "ap-northeast-1",
      ),
    );
  });

  it("names the profile it is read as, when it has one", () => {
    const element = openedOn({
      ...entryOf(null),
      kind: "s3",
      fetchIdentity: { kind: "profile", profileName: "reader" },
    } as ProviderEntry);

    expect(byId(element, "provider-editor-ic-fetch-profile").value).toBe(
      "reader",
    );
    expect(byId(element, "provider-editor-ic-assignment").hidden).toBe(true);
  });
});
