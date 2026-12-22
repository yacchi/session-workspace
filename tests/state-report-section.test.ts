import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createStateReportSection } from "../src/application/state-report-section";

import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { namedReport } from "./state-report-fixture";

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const build = () => {
  const saved: Array<{ name: string; value: string }> = [];
  const copied: string[] = [];
  const section = createStateReportSection({
    locale: "en",
    collect: async () => namedReport(),
    writeClipboard: async (value) => {
      copied.push(value);
    },
    saveFile: (name, value) => {
      saved.push({ name, value });
    },
  });
  const root = section.element as unknown as FakeElement;
  const element = (id: string): FakeElement => {
    const found = findById(root, id);
    if (!found) throw new Error(`no element ${id}`);
    return found;
  };
  return { section, element, saved, copied };
};

describe("the state report section", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("shows, copies and saves the anonymized report by default", async () => {
    const { section, element, saved, copied } = build();
    await section.refresh();
    expect(element("state-report-text").value).toContain(
      "names      anonymized",
    );
    expect(element("state-report-text").value).not.toContain("quartz");

    element("state-report-copy").dispatch("click");
    await settle();
    expect(copied).toHaveLength(1);
    expect(copied[0]).toContain("names      anonymized");
    expect(copied[0]).not.toContain("quartz");

    element("state-report-save").dispatch("click");
    await settle();
    expect(saved[0]?.name).toMatch(/^arw-state-\d{4}-/);
    expect(saved[0]?.value).not.toContain("quartz");
  });

  it("starts with the names checkbox unchecked and the hint hidden", async () => {
    const { element } = build();
    expect(element("state-report-names").checked).toBe(false);
    expect(element("state-report-names-hint").hidden).toBe(true);
  });

  it("shows the real names when the checkbox is checked, and says so in the copy and the file name", async () => {
    const { section, element, saved, copied } = build();
    await section.refresh();

    element("state-report-names").checked = true;
    element("state-report-names").dispatch("change");
    expect(element("state-report-names-hint").hidden).toBe(false);
    expect(element("state-report-text").value).toContain("names      included");
    expect(element("state-report-text").value).toContain(
      "quartz-lantern-admin",
    );

    element("state-report-copy").dispatch("click");
    await settle();
    expect(copied[0]).toContain("quartz-lantern-admin");

    element("state-report-save").dispatch("click");
    await settle();
    expect(saved[0]?.name).toMatch(/^arw-state-with-names-\d{4}-/);
    expect(saved[0]?.value).toContain("quartz-lantern-admin");
  });

  it("returns to the anonymized text when the checkbox is unchecked again", async () => {
    const { section, element } = build();
    await section.refresh();
    element("state-report-names").checked = true;
    element("state-report-names").dispatch("change");
    element("state-report-names").checked = false;
    element("state-report-names").dispatch("change");
    expect(element("state-report-names-hint").hidden).toBe(true);
    expect(element("state-report-text").value).not.toContain("quartz");
  });

  it("starts unchecked when the page is opened again", async () => {
    const first = build();
    await first.section.refresh();
    first.element("state-report-names").checked = true;
    first.element("state-report-names").dispatch("change");

    const reopened = build();
    expect(reopened.element("state-report-names").checked).toBe(false);
    await reopened.section.refresh();
    expect(reopened.element("state-report-text").value).toContain(
      "names      anonymized",
    );
  });

  it("opens the report page in the reader's language, without the report in the address", () => {
    const { section, element } = build();
    const link = element(
      "state-report-problem",
    ) as unknown as HTMLAnchorElement;
    const site = "https://yacchi.github.io/session-workspace";
    expect(link.href).toBe(`${site}/report.html`);
    section.setLocale("ja");
    expect(link.href).toBe(`${site}/ja/report.html`);
  });
});
