import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createPopupViewControls } from "../src/application/popup-view-controls";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const fake = (element: unknown): FakeElement => element as FakeElement;

const controls = [
  {
    kind: "toggle" as const,
    id: "showAll",
    label: "<b>x</b>",
    default: false,
  },
  {
    kind: "select" as const,
    id: "team",
    label: "Team",
    options: [
      { value: "ops", label: "Ops" },
      { value: "dev", label: "Dev" },
    ],
    default: "ops",
  },
];

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

describe("Popup view controls", () => {
  it("renders declared toggles and selects with their current states", () => {
    const calls: Array<[string, boolean | string]> = [];
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: (id, value) => calls.push([id, value]),
    });
    const element = fake(view.element);

    expect(element.tagName).toBe("div");
    expect(element.className).toBe("popup-controls");
    expect(element.hidden).toBe(true);
    expect(element.children).toHaveLength(0);

    view.show(controls, { showAll: true, team: "dev" });

    expect(element.hidden).toBe(false);
    expect(element.children).toHaveLength(2);
    expect(
      element.children.every((child) => child.className === "popup-control"),
    ).toBe(true);

    const toggleLabel = element.children[0];
    expect(toggleLabel.children[0].tagName).toBe("input");
    expect(toggleLabel.children[0].type).toBe("checkbox");
    expect(toggleLabel.children[0].checked).toBe(true);
    expect(toggleLabel.children[1].tagName).toBe("span");
    expect(toggleLabel.children[1].textContent).toBe("<b>x</b>");

    const selectLabel = element.children[1];
    expect(selectLabel.children[0].tagName).toBe("span");
    expect(selectLabel.children[0].textContent).toBe("Team");
    expect(selectLabel.children[1].tagName).toBe("select");
    expect(
      selectLabel.children[1].options.map((option) => [
        option.value,
        option.textContent,
      ]),
    ).toEqual([
      ["ops", "Ops"],
      ["dev", "Dev"],
    ]);
    expect(selectLabel.children[1].value).toBe("dev");
  });

  it("uses defaults when state entries are missing", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });
    const defaultControls = [
      {
        kind: "toggle" as const,
        id: "showAll",
        label: "Show all",
        default: true,
      },
      ...controls.slice(1),
    ];

    view.show(defaultControls, {});

    const children = fake(view.element).children;
    expect(children[0].children[0].checked).toBe(true);
    expect(children[1].children[1].value).toBe("ops");
  });

  it("replaces controls and hides the container when there are none", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, {});
    view.show([controls[0]], {});
    expect(fake(view.element).children).toHaveLength(1);

    view.show([], {});
    expect(fake(view.element).hidden).toBe(true);
    expect(fake(view.element).children).toHaveLength(0);
  });

  it("reports values read from controls when they change", () => {
    const calls: Array<[string, boolean | string]> = [];
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: (id, value) => calls.push([id, value]),
    });

    view.show(controls, {});
    const children = fake(view.element).children;
    const toggle = children[0].children[0];
    const select = children[1].children[1];
    toggle.checked = true;
    toggle.dispatch("change");
    select.value = "dev";
    select.dispatch("change");

    expect(calls).toEqual([
      ["showAll", true],
      ["team", "dev"],
    ]);
  });

  it("updates identical declarations in place", () => {
    const calls: Array<[string, boolean | string]> = [];
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: (id, value) => calls.push([id, value]),
    });

    view.show(controls, { showAll: true, team: "dev" });
    const children = fake(view.element).children;
    const toggle = children[0].children[0];
    const select = children[1].children[1];
    select.focus();
    const focusedCount = select.focused;

    view.show(structuredClone(controls), { showAll: false, team: "ops" });

    const updatedChildren = fake(view.element).children;
    expect(updatedChildren[0]).toBe(children[0]);
    expect(updatedChildren[1]).toBe(children[1]);
    expect(updatedChildren[0].children[0]).toBe(toggle);
    expect(updatedChildren[1].children[1]).toBe(select);
    expect(toggle.checked).toBe(false);
    expect(select.value).toBe("ops");
    expect(calls).toEqual([]);
    expect(select.focused).toBe(focusedCount);
    expect(document.activeElement).toBe(select);
  });

  it("uses defaults for missing states during an in-place update", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, { showAll: true, team: "dev" });
    view.show(structuredClone(controls), {});

    const children = fake(view.element).children;
    expect(children[0].children[0].checked).toBe(false);
    expect(children[1].children[1].value).toBe("ops");
  });

  it("restores focus by id after rebuilding a changed declaration", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, {});
    const oldSelect = fake(view.element).children[1].children[1];
    oldSelect.focus();
    const changedControls = controls.map((control) =>
      control.kind === "select" ? { ...control, label: "Group" } : control,
    );

    view.show(changedControls, {});

    const newSelect = fake(view.element).children[1].children[1];
    expect(newSelect).not.toBe(oldSelect);
    expect(newSelect.focused).toBe(1);
    expect(document.activeElement).toBe(newSelect);
  });

  it("does not restore focus when the focused control is gone", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, {});
    fake(view.element).children[1].children[1].focus();
    view.show([controls[0]], {});

    expect(fake(view.element).children[0].children[0].focused).toBe(0);
  });

  it("does not restore focus from outside the controls", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, {});
    const outside = fake(document.createElement("button"));
    outside.focus();
    const changedControls = controls.map((control) =>
      control.kind === "select" ? { ...control, label: "Group" } : control,
    );

    view.show(changedControls, {});

    expect(fake(view.element).children[0].children[0].focused).toBe(0);
    expect(fake(view.element).children[1].children[1].focused).toBe(0);
    expect(document.activeElement).toBe(outside);
  });

  it("rebuilds a select when its options change", () => {
    const view = createPopupViewControls({
      document: document as unknown as Document,
      onChange: () => undefined,
    });

    view.show(controls, {});
    const oldSelect = fake(view.element).children[1].children[1];
    const changedControls = controls.map((control) =>
      control.kind === "select"
        ? {
            ...control,
            options: [...control.options, { value: "qa", label: "QA" }],
          }
        : control,
    );

    view.show(changedControls, {});

    const newSelect = fake(view.element).children[1].children[1];
    expect(newSelect).not.toBe(oldSelect);
    expect(
      newSelect.options.map((option) => [option.value, option.textContent]),
    ).toEqual([
      ["ops", "Ops"],
      ["dev", "Dev"],
      ["qa", "QA"],
    ]);
  });
});
