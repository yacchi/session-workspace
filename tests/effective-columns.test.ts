import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { providerCopy } from "../src/application/provider-ui";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createEffectiveProfileTable } from "../src/application/effective-configuration-section";
import {
  EFFECTIVE_COLUMNS,
  type EffectiveColumn,
} from "../src/domain/effective-configuration";
import {
  DEFAULT_UI_SETTINGS,
  parseUiSettings,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

// The table grew past the width it has. A chooser is the difference between
// adding a column and taking width from the ones this reader came for — so what
// is checked here is that hiding one actually takes its cells out of the head
// AND out of every row, rather than blanking them and keeping their width.

const view = {
  profiles: [
    {
      name: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: "#ff9900",
      colorOrigin: { kind: "own" as const },
      priority: null,
      priorityOrigin: { kind: "none" as const },
      tags: [],
      usable: true,
      reasons: [],
      origin: { kind: "declared" as const, sourceIds: ["manual"] },
    },
  ],
  usableCount: 1,
  profileCount: 1,
  revision: 4,
  switchable: true,
  diagnostics: [],
};

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const asFake = (element: unknown): FakeElement => element as FakeElement;

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = (function find(node: FakeElement): FakeElement | null {
    if (node.id === id) return node;
    for (const child of node.children) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  })(element);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

// Cells the reader can actually see. The head is one row of `th`; the body is
// every `td` of every row.
//
// A hidden column is taken out by a CLASS ON THE TABLE rather than by a flag on
// every cell. Turning one off used to rebuild every row — a configuration of
// 1535 profiles is twelve thousand elements, built again to change eight flags
// that the rows already carried — so the toggle is now one class and the cells
// stay exactly where they were.
const tableElementOf = (element: FakeElement): FakeElement =>
  element.querySelectorAll("table")[0];

const shown = (element: FakeElement, tag: "th" | "td"): FakeElement[] => {
  const table = tableElementOf(element);
  return element
    .querySelectorAll(tag)
    .filter(
      (cell) =>
        !cell.hidden &&
        !EFFECTIVE_COLUMNS.some(
          (column) =>
            cell.classList.contains(`effective-col-${column}`) &&
            table.classList.contains(`hide-${column}`),
        ),
    );
};

const build = (
  columns?: readonly EffectiveColumn[],
): { element: FakeElement; changed: Array<readonly EffectiveColumn[]> } => {
  const changed: Array<readonly EffectiveColumn[]> = [];
  const table = createEffectiveProfileTable({
    locale: "en",
    idPrefix: "t",
    sourceLabel: (id) => id,
    columns,
    onColumnsChange: (next) => changed.push(next),
  });
  table.render(view as never);
  return { element: asFake(table.element), changed };
};

beforeEach(() => {
  installFakeDocument();
});
afterEach(() => {
  removeFakeDocument();
});

describe("Choosing which columns the effective configuration shows", () => {
  it("starts with all of them", () => {
    const { element } = build();

    expect(shown(element, "th")).toHaveLength(EFFECTIVE_COLUMNS.length);
    expect(shown(element, "td")).toHaveLength(EFFECTIVE_COLUMNS.length);
  });

  it("takes the cells of a column that is turned off out of the head and every row", () => {
    const { element, changed } = build();
    const box = byId(element, "t-column-color");

    box.checked = false;
    box.dispatch("change");

    expect(shown(element, "th")).toHaveLength(EFFECTIVE_COLUMNS.length - 1);
    expect(shown(element, "td")).toHaveLength(EFFECTIVE_COLUMNS.length - 1);
    // The whole list is reported, not the change: a reader of it never has to
    // reconstruct a state from a sequence of edits.
    expect(changed.at(-1)).toEqual(
      EFFECTIVE_COLUMNS.filter((column) => column !== "color"),
    );
  });

  // THE ROWS ARE NOT REBUILT. The cost of the chooser used to be the whole
  // table: every row was thrown away and made again to change which cells were
  // flagged, and the cells for the hidden column were built either way. On a
  // real catalogue that is twelve thousand elements per click, which is what
  // "the column setting is heavy" was (2026-08-24).
  it("does not rebuild the rows it already has", () => {
    const { element } = build();
    const before = element.querySelectorAll("td");
    const box = byId(element, "t-column-color");

    box.checked = false;
    box.dispatch("change");

    const after = element.querySelectorAll("td");
    expect(after).toHaveLength(before.length);
    for (const [index, cell] of before.entries())
      expect(after[index]).toBe(cell);
  });

  // The row still has to be identifiable. Offered but fixed, rather than left
  // out of the chooser, so it is visible that this is the column that stays.
  it("will not let the profile name go", () => {
    const { element } = build();
    const box = byId(element, "t-column-profile");

    expect(box.disabled).toBe(true);
    expect(box.checked).toBe(true);
  });

  // Whether a profile renews itself was only ever said in the popup's detail
  // pane, one row at a time. It is said in both directions here: a column that
  // marked the exceptions alone would be blank for every row of a configuration
  // whose script never writes `sws_auto_renew`, which is most of them.
  it("says whether each profile renews itself, either way", () => {
    const renewCell = (profile: Record<string, unknown>): string => {
      const table = createEffectiveProfileTable({
        locale: "en",
        idPrefix: "t",
        sourceLabel: (id) => id,
      });
      table.render({ ...view, profiles: [profile] } as never);
      const cell = shown(asFake(table.element), "td")[
        EFFECTIVE_COLUMNS.indexOf("renew")
      ];
      return cell.children.map((child) => child.textContent ?? "").join("");
    };

    expect(renewCell({ ...view.profiles[0], arwAutoRenew: true })).toBe("On");
    expect(renewCell({ ...view.profiles[0], arwAutoRenew: false })).toBe("Off");
  });

  it("renders a stored preference", () => {
    const { element } = build(["profile", "usable"]);

    expect(shown(element, "th")).toHaveLength(2);
    expect(shown(element, "td")).toHaveLength(2);
  });

  // Storage is not trusted to have kept the rule. A list with no profile name
  // is damage rather than a narrower view — a table of anonymous rows — so the
  // whole record falls back to the defaults instead of being rendered.
  it("refuses a stored list that would leave rows unidentifiable", () => {
    for (const effectiveColumns of [
      ["color", "usable"],
      [],
      ["profile", "profile"],
      ["profile", "not-a-column"],
    ])
      expect(
        parseUiSettings({ ...DEFAULT_UI_SETTINGS, effectiveColumns }),
        `accepted ${JSON.stringify(effectiveColumns)}`,
      ).toBeNull();
    expect(
      parseUiSettings({
        ...DEFAULT_UI_SETTINGS,
        effectiveColumns: ["profile", "usable"],
      }),
    ).not.toBeNull();
  });
});

// A PREVIEW IS READ TO ANSWER ONE QUESTION: did my edit do what I meant.
//
// Measured 2026-08-05 on a real catalogue: the preview drew 1519 rows. The
// filter was there, but everything arrived before anybody typed.
describe("How many rows a preview draws", () => {
  const many = (count: number) => ({
    ...view,
    // `profileName`, which is what the sort compares. The single-profile
    // fixture above never sorted, so it never noticed it had the wrong key.
    profiles: Array.from({ length: count }, (_unused, index) => ({
      ...view.profiles[0],
      name: `profile-${String(index).padStart(4, "0")}`,
      profileName: `profile-${String(index).padStart(4, "0")}`,
    })),
  });

  const capped = (firstRows?: number) => {
    const table = createEffectiveProfileTable({
      locale: "en",
      idPrefix: "t",
      sourceLabel: (id) => id,
      firstRows,
    });
    return { table, element: asFake(table.element) };
  };

  const drawn = (element: FakeElement): FakeElement[] =>
    element
      .querySelectorAll("tr")
      .filter((row) => row.children.some((cell) => cell.tagName === "td"));

  it("stops at the cap, says how many there are, and offers the rest", () => {
    const { table, element } = capped(5);
    table.render(many(20) as never);

    expect(drawn(element)).toHaveLength(5);
    const showAll = byId(element, "t-show-all");
    expect(showAll.hidden).toBe(false);
    expect(showAll.textContent).toContain("20");

    showAll.dispatch("click");
    expect(drawn(element)).toHaveLength(20);
    expect(byId(element, "t-show-all").hidden).toBe(true);
  });

  // The live configuration is a reference, not a question. A reader who scrolls
  // to the bottom of what looks like the whole list and finds it was not is
  // worse served than one who waits.
  it("draws everything when no cap was asked for", () => {
    const { table, element } = capped();
    table.render(many(20) as never);

    expect(drawn(element)).toHaveLength(20);
    expect(byId(element, "t-show-all").hidden).toBe(true);
  });

  it("folds back when a new answer arrives", () => {
    const { table, element } = capped(5);
    table.render(many(20) as never);
    byId(element, "t-show-all").dispatch("click");
    expect(drawn(element)).toHaveLength(20);

    // A second run is a second question. "Show everything" answered the first.
    table.render(many(20) as never);
    expect(drawn(element)).toHaveLength(5);
  });
});

// "NOTHING HERE" IS NOT ONE SENTENCE — IT IS THREE.
//
// No answer yet, an answer holding nothing, and an answer whose rows the filter
// removed are three different facts, and each of them was at some point told in
// another's words. The trial run borrowed the live configuration's "you have
// not fetched anything yet" and told a reader holding 1519 profiles they had no
// configuration (reported 2026-08-05); then the fix printed the trial run's
// "this run produced no profiles" before any run had happened, which blamed the
// reader's script for something they had not done (reported 2026-08-05); and an
// answer holding nothing said "nothing matches the filter" to a reader whose
// filter was empty.
const emptyView = { ...view, profiles: [], usableCount: 0, profileCount: 0 };

const tableOf = (noProfilesLabel?: () => string) => {
  const table = createEffectiveProfileTable({
    locale: "en",
    idPrefix: "t",
    sourceLabel: (id) => id,
    noProfilesLabel,
  });
  return { table, element: asFake(table.element) };
};

describe("What an empty table says", () => {
  it("says nothing has been answered yet, whoever mounted it", () => {
    // Including the caller that has a sentence for a run producing nothing:
    // that sentence is about a run, and no run has happened.
    for (const label of [undefined, () => "this run produced nothing"]) {
      const { table, element } = tableOf(label);
      table.render(null);

      expect(byId(element, "t-summary").textContent).toBe(
        providerCopy("en").effectiveEmpty,
      );
      expect(byId(element, "t-empty").textContent).toBe("");
    }
  });

  it("says what the caller asked it to say once an answer holding nothing arrives", () => {
    const { table, element } = tableOf(() => "this run produced nothing");
    table.render(emptyView as never);

    expect(byId(element, "t-empty").textContent).toBe(
      "this run produced nothing",
    );
    // And the summary counts what arrived rather than repeating the sentence.
    expect(byId(element, "t-summary").textContent).toContain(
      providerCopy("en").effectiveSummary("0", "0"),
    );
  });

  it("falls back to the configuration's own wording for an answer holding nothing", () => {
    const { table, element } = tableOf();
    table.render(emptyView as never);

    expect(byId(element, "t-empty").textContent).toBe(
      providerCopy("en").effectiveNoProfiles,
    );
  });

  it("blames the filter only when there is something for it to have removed", () => {
    const { table, element } = tableOf(() => "this run produced nothing");
    table.render(view as never);
    expect(byId(element, "t-empty").textContent).toBe("");

    const filter = byId(element, "t-filter");
    filter.value = "nothing-matches-this";
    filter.dispatch("input");
    expect(byId(element, "t-empty").textContent).toBe(
      providerCopy("en").effectiveFilterEmpty,
    );

    // The same empty result, from an answer that never had rows, is not the
    // filter's doing.
    table.render(emptyView as never);
    expect(byId(element, "t-empty").textContent).toBe(
      "this run produced nothing",
    );
  });
});

describe("The stylesheet hides every column's cells", () => {
  it("names every hideable column in the rule that sets display: none", () => {
    const css = read("src/options.css");
    const hidingSelectors = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(
        ([, selector, body]) =>
          /display:\s*none/.test(body) &&
          selector.includes(".effective-table.hide-"),
      )
      .map(([, selector]) => selector.split(",").map((entry) => entry.trim()));

    expect(hidingSelectors).toHaveLength(1);
    const [selectors] = hidingSelectors;
    for (const column of EFFECTIVE_COLUMNS.filter(
      (column) => column !== "profile",
    ))
      expect(selectors, `column ${column}`).toContain(
        `.effective-table.hide-${column} .effective-col-${column}`,
      );
  });
});
