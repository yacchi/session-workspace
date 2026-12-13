import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import {
  installFakeDocument,
  removeFakeDocument,
  FakeElement,
} from "./fake-dom";
import {
  idsOfSurfaces,
  mountOptionsSurfaces,
  mountPopupSurfaces,
  type MountedSurface,
} from "./mounted-surfaces";

// Invariants that belong to a PAGE rather than to any one component, checked by
// building the components and looking at the tree.
//
// These were regular expressions over the TypeScript: `/\.id\s*=\s*"([^"]+)"/g`
// for the ids, `/text\.(\w+)/g` for the vocabulary. That approach reads the
// SHAPE of the implementation — it passes on code that never runs, cannot see
// an id built from a template, and fails when a variable is renamed by a
// refactor that changed no behaviour. Six of them did exactly that.

describe("Everything the two pages mount", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  // A collision makes label[for] and aria-describedby resolve to the wrong
  // element: nothing throws, and the page is quietly wrong for anyone using a
  // screen reader. The options page mounts nine components and the popup one,
  // so this cannot be checked from inside any of them.
  it("gives every control an id no other control on the same page has", () => {
    for (const [page, surfaces] of [
      ["options", mountOptionsSurfaces()],
      ["popup", mountPopupSurfaces()],
    ] as const) {
      const collisions = [...idsOfSurfaces(surfaces)]
        .filter(([, owners]) => owners.length > 1)
        .map(([id, owners]) => `${id} (${owners.join(", ")})`);
      expect(collisions, `${page} page`).toEqual([]);
    }
  });

  // The popup and the options page both mount the provider status panel. Its
  // ids therefore have to be unique across BOTH pages, or opening one after the
  // other in the same document — which the options page effectively does — puts
  // two elements with one id in the tree.
  it("keeps the shared panel's ids distinct from everything either page adds", () => {
    const options = idsOfSurfaces(mountOptionsSurfaces());
    const popup = idsOfSurfaces(mountPopupSurfaces());
    const shared = [...popup.keys()].filter((id) => options.has(id));

    // The panel is mounted by both, so its own ids appearing in both is the
    // expected case; what must not happen is a NON-panel id colliding with it.
    for (const id of shared)
      expect(
        options.get(id)?.every((owner) => owner.startsWith("provider status")),
        `${id} is created by ${options.get(id)?.join(", ")}`,
      ).toBe(true);
  });
});

// The controls each surface is expected to expose, checked by looking for them
// in the tree it built rather than for their names in its source. A control
// that is constructed and never appended passes the second and fails the first,
// and it is the first that decides whether anyone can press it.
describe("Every mounted component builds the controls it owns", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it.each([
    {
      surface: "provider diagnostics",
      controls: [
        "provider-diagnostics",
        "provider-diagnostics-refresh",
        "provider-diagnostics-clear",
        "provider-diagnostics-list",
        "provider-rejection-list",
      ],
    },
    {
      surface: "provider list",
      controls: [
        "provider-list-entries",
        "provider-add",
        "provider-list-empty",
      ],
    },
    {
      surface: "effective configuration",
      controls: [
        "effective-configuration-refresh",
        "effective-configuration-status",
        "effective-configuration-table",
      ],
    },
  ])("$surface", ({ surface, controls }) => {
    const mounted = mountOptionsSurfaces().find(
      (entry) => entry.name === surface,
    );
    expect(
      mounted,
      `${surface} is not mounted by the options page`,
    ).toBeDefined();
    const ids = idsOfSurfaces(mounted ? [mounted] : []);
    for (const control of controls)
      expect(ids.has(control), `${surface} did not build ${control}`).toBe(
        true,
      );
  });
});

// Every component localizes its own vocabulary rather than being handed strings
// by the page that mounts it. The old test asserted that particular copy KEYS
// appeared in particular source files, which is a fact about the source; what
// matters is that the rendered words change with the language.
describe("Every mounted component localizes itself", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const textOf = (element: FakeElement, into: string[] = []): string[] => {
    if (element.textContent) into.push(element.textContent);
    for (const child of element.children) textOf(child, into);
    return into;
  };

  const rendered = (surfaces: readonly MountedSurface[]): Map<string, string> =>
    new Map(
      surfaces.map((surface) => [
        surface.name,
        textOf(surface.element).join(" "),
      ]),
    );

  it("renders different words in each language", () => {
    const en = rendered(mountOptionsSurfaces("en"));
    const ja = rendered(mountOptionsSurfaces("ja"));

    for (const [name, english] of en) {
      const japanese = ja.get(name) ?? "";
      // A component with no words of its own is fine; one with words that do
      // not change is a component whose strings are hard-coded in one language.
      if (english.trim().length === 0) continue;
      expect(
        japanese,
        `${name} renders the same text in both languages`,
      ).not.toBe(english);
    }
  });

  // A key name on screen is what happens when a lookup misses: the reader sees
  // "providerAdd" where a sentence should be.
  it("never renders the name of a copy key instead of its value", () => {
    // Only the camelCase keys. A key like "fetch" or "save" is also an ordinary
    // English word, and prose containing it is prose, not a failed lookup —
    // flagging those would make this test cry wolf on correct copy. A token
    // with an interior capital never occurs in a rendered sentence.
    const keys = Object.keys(providerCopy("en")).filter((key) =>
      /[a-z][A-Z]/.test(key),
    );
    for (const [name, text] of rendered(mountOptionsSurfaces("en")))
      for (const key of keys)
        expect(
          text.split(" ").includes(key),
          `${name} rendered the key "${key}" itself`,
        ).toBe(false);
  });
});
