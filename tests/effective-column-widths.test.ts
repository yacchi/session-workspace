import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEffectiveProfileTable } from "../src/application/effective-configuration-section";
import {
  EFFECTIVE_COLUMNS,
  type EffectiveColumn,
} from "../src/domain/effective-configuration";
import { SYNCABLE_STORAGE_KEYS } from "../src/domain/sync-storage";
import { EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY } from "../src/infrastructure/effective-column-widths-repository";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const KEY = EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY;

const view = {
  profiles: [
    {
      name: "working",
      profileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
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

const storedAs = (initial: Record<string, unknown>) => {
  const data: Record<string, unknown> = { ...initial };
  const writes: Record<string, unknown>[] = [];
  vi.stubGlobal("chrome", {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: data[key] }),
        set: async (items: Record<string, unknown>) => {
          writes.push(items);
          Object.assign(data, items);
        },
        remove: async (key: string) => {
          delete data[key];
        },
      },
    },
  });
  return { data, writes };
};

const settle = (): Promise<void> => new Promise((done) => setTimeout(done, 0));

const CHARACTER_PX = 10;
const PADDING_PX = 12;

const leafTexts = (node: FakeElement): string[] =>
  node.children.length === 0
    ? [node.textContent ?? ""]
    : node.children.flatMap(leafTexts);

const widestLinePlusPadding = (cells: readonly HTMLElement[]): number =>
  Math.max(
    ...cells.flatMap((cell) =>
      leafTexts(cell as unknown as FakeElement).map(
        (text) => text.length * CHARACTER_PX + PADDING_PX,
      ),
    ),
  );

const LONG_NAME = "a-considerably-longer-profile-name";

const withProfile = (overrides: object) => ({
  ...view,
  profiles: [...view.profiles, { ...view.profiles[0], ...overrides }],
  profileCount: 2,
});

const mount = async (
  shown: object = view,
  measureNoWrapWidth: (
    cells: readonly HTMLElement[],
  ) => number = widestLinePlusPadding,
): Promise<FakeElement> => {
  const table = createEffectiveProfileTable({
    locale: "en",
    idPrefix: "t",
    sourceLabel: (id) => id,
    measureNoWrapWidth,
  });
  table.render(shown as never);
  await settle();
  return table.element as unknown as FakeElement;
};

const tableOf = (element: FakeElement): FakeElement =>
  element.querySelectorAll("table")[0];

const headingOf = (
  element: FakeElement,
  column: EffectiveColumn,
): FakeElement =>
  element.querySelectorAll("th")[EFFECTIVE_COLUMNS.indexOf(column)];

const handleOf = (element: FakeElement, column: EffectiveColumn): FakeElement =>
  headingOf(element, column)
    .querySelectorAll("span")
    .filter((span) => span.className === "data-table-resize")[0];

const widthOf = (element: FakeElement, column: EffectiveColumn) =>
  headingOf(element, column).style.properties.get("width");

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

const drag = (handle: FakeElement, from: number, to: number): void => {
  handle.dispatch("pointerdown", { clientX: from, pointerId: 1 });
  handle.dispatch("pointermove", { clientX: to, pointerId: 1 });
  handle.dispatch("pointerup", { clientX: to, pointerId: 1 });
};

const press = (key: string) => ({ key, preventDefault: () => undefined });

beforeEach(() => {
  installFakeDocument();
});
afterEach(() => {
  vi.unstubAllGlobals();
  removeFakeDocument();
});

describe("Resizing a column of the effective configuration", () => {
  it("a drag sets the column's width from where it started and stores it", async () => {
    const { data } = storedAs({});
    const element = await mount();
    Object.assign(headingOf(element, "target"), { offsetWidth: 120 });

    drag(handleOf(element, "target"), 100, 130);
    await settle();

    expect(widthOf(element, "target")).toBe("150px");
    expect(data[KEY]).toEqual({ target: 150 });
  });

  it("arrow keys move the width in 16px steps and stop at the minimum", async () => {
    const { data } = storedAs({});
    const element = await mount();
    const handle = handleOf(element, "target");

    handle.dispatch("keydown", press("ArrowRight"));
    expect(widthOf(element, "target")).toBe("64px");
    expect(handle.getAttribute("aria-valuenow")).toBe("64");

    handle.dispatch("keydown", press("ArrowLeft"));
    handle.dispatch("keydown", press("ArrowLeft"));
    expect(widthOf(element, "target")).toBe("48px");
    expect(handle.getAttribute("aria-valuenow")).toBe("48");
    await settle();
    expect(data[KEY]).toEqual({ target: 48 });
  });

  it("a double-click fits the column to its widest no-wrap content, counting rows the filter hides", async () => {
    const { data } = storedAs({});
    const element = await mount(
      withProfile({
        name: LONG_NAME,
        profileName: LONG_NAME,
        roleName: "OtherRole",
      }),
    );
    const filter = byId(element, "t-filter");
    filter.value = "working";
    filter.dispatch("input");
    expect(
      element
        .querySelectorAll("tbody")[0]
        .querySelectorAll("strong")
        .map((name) => name.textContent),
    ).toEqual(["working"]);

    handleOf(element, "profile").dispatch("dblclick");
    await settle();

    const fitted = LONG_NAME.length * CHARACTER_PX + PADDING_PX;
    expect(widthOf(element, "profile")).toBe(`${fitted}px`);
    expect(data[KEY]).toEqual({ profile: fitted });
  });

  it("a double-click counts the header when it is wider than every row", async () => {
    storedAs({});
    const element = await mount();
    const caption =
      headingOf(element, "tags").querySelectorAll("button")[0].textContent ??
      "";

    handleOf(element, "tags").dispatch("dblclick");

    expect(caption).not.toBe("");
    expect(widthOf(element, "tags")).toBe(
      `${caption.length * CHARACTER_PX + PADDING_PX}px`,
    );
  });

  it("a double-click never goes below the minimum width", async () => {
    const { data } = storedAs({});
    const element = await mount(view, () => 10);

    handleOf(element, "profile").dispatch("dblclick");
    await settle();

    expect(widthOf(element, "profile")).toBe("48px");
    expect(data[KEY]).toEqual({ profile: 48 });
  });

  it("Delete and Backspace return that column to automatic and remove its entry", async () => {
    const { data } = storedAs({
      [KEY]: { target: 200, profile: 120, tags: 90 },
    });
    const element = await mount();
    const handled: boolean[] = [];
    const key = (name: string) => ({
      key: name,
      preventDefault: () => handled.push(true),
    });

    handleOf(element, "target").dispatch("keydown", key("Delete"));
    await settle();
    expect(widthOf(element, "target")).toBeUndefined();
    expect(data[KEY]).toEqual({ profile: 120, tags: 90 });

    handleOf(element, "profile").dispatch("keydown", key("Backspace"));
    await settle();
    expect(widthOf(element, "profile")).toBeUndefined();
    expect(widthOf(element, "tags")).toBe("90px");
    expect(data[KEY]).toEqual({ tags: 90 });
    expect(handled).toHaveLength(2);
  });

  it("offers to reset every width only while some width is stored, and clears them all", async () => {
    const { data } = storedAs({ [KEY]: { target: 200, profile: 120 } });
    const element = await mount();
    const reset = byId(element, "t-reset-widths");

    expect(reset.hidden).toBe(false);
    expect(reset.textContent).toBe("Reset column widths");

    reset.dispatch("click");
    await settle();

    for (const column of EFFECTIVE_COLUMNS)
      expect(widthOf(element, column)).toBeUndefined();
    expect(tableOf(element).style.properties.has("table-layout")).toBe(false);
    expect(data[KEY]).toEqual({});
    expect(reset.hidden).toBe(true);

    handleOf(element, "target").dispatch("keydown", press("ArrowRight"));
    expect(reset.hidden).toBe(false);
  });

  it("hides the reset button when nothing is stored", async () => {
    storedAs({});
    const element = await mount();

    expect(byId(element, "t-reset-widths").hidden).toBe(true);
  });

  it("applies stored widths on load and keeps the automatic layout for the other columns", async () => {
    storedAs({ [KEY]: { target: 200, profile: 120 } });
    const element = await mount();

    expect(widthOf(element, "target")).toBe("200px");
    expect(widthOf(element, "profile")).toBe("120px");
    expect(handleOf(element, "target").getAttribute("aria-valuenow")).toBe(
      "200",
    );
    expect(tableOf(element).style.properties.has("table-layout")).toBe(false);
  });

  it("keeps the automatic layout when no column has a stored width", async () => {
    storedAs({});
    const element = await mount();

    expect(tableOf(element).style.properties.has("table-layout")).toBe(false);
    for (const column of EFFECTIVE_COLUMNS)
      expect(widthOf(element, column)).toBeUndefined();
  });

  it("ignores a malformed stored value and falls back to automatic", async () => {
    for (const malformed of [
      "wide",
      120,
      null,
      [200],
      { target: "200" },
      { target: -4 },
      { target: 0 },
      { target: Number.NaN },
      { target: 200, profile: "x" },
    ]) {
      storedAs({ [KEY]: malformed });
      const element = await mount();

      expect(widthOf(element, "target"), JSON.stringify(malformed)).toBe(
        undefined,
      );
      expect(tableOf(element).style.properties.has("table-layout")).toBe(false);
    }
  });

  it("drops entries for column ids that no longer exist, and does not write them back", async () => {
    const { data, writes } = storedAs({
      [KEY]: { retired: 300, target: 200 },
    });
    const element = await mount();

    expect(widthOf(element, "target")).toBe("200px");
    expect(writes).toEqual([]);

    handleOf(element, "target").dispatch("keydown", press("ArrowRight"));
    await settle();
    expect(data[KEY]).toEqual({ target: 216 });
  });

  it("keeps a hidden column's width, so showing the column again restores it", async () => {
    storedAs({ [KEY]: { target: 200 } });
    const element = await mount();
    const box = byId(element, "t-column-target");

    box.checked = false;
    box.dispatch("change");
    box.checked = true;
    box.dispatch("change");

    expect(widthOf(element, "target")).toBe("200px");
    expect(tableOf(element).style.properties.has("table-layout")).toBe(false);
  });

  it("is never synced across devices", () => {
    expect(SYNCABLE_STORAGE_KEYS).not.toContain(KEY);
  });
});
