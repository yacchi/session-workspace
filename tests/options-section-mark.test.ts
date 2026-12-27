import {
  ORGANIZATION_SECTION_LINK,
  requestedSectionOf,
} from "../src/domain/options-section";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createOptionsSectionShell } from "../src/application/options-section-shell";
import { providerCopy } from "../src/application/provider-ui";
import { optionsSectionLabels } from "./mounted-surfaces";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

describe("The proposal mark on the options menu", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const make = () => {
    const shell = createOptionsSectionShell({
      labels: optionsSectionLabels("en"),
    });
    shell.select("appearance");
    return shell;
  };

  it("marks a section that is not the current one", () => {
    const shell = make();

    shell.setMark("assistant", true);

    const tab = asFake(shell.tabOf("assistant"));
    expect(tab.children).toHaveLength(2);
    expect(tab.children[1].className).toBe("options-menu-mark");
  });

  it("gives the mark an empty text and hides it from assistive technology", () => {
    const shell = make();

    shell.setMark("assistant", true);

    const mark = asFake(shell.tabOf("assistant")).children[1];
    expect(mark.textContent).toBe("");
    expect(mark.getAttribute("aria-hidden")).toBe("true");
  });

  it("does not mark the section that is current", () => {
    const shell = make();

    shell.setMark("appearance", true);

    const tab = asFake(shell.tabOf("appearance"));
    expect(tab.children).toHaveLength(0);
    expect(tab.getAttribute("aria-label")).toBeNull();
  });

  it("clears the mark when the section is opened from its tab", () => {
    const shell = make();
    shell.setMark("assistant", true);

    shell.select("assistant");

    const tab = asFake(shell.tabOf("assistant"));
    expect(tab.children).toHaveLength(0);
    expect(tab.getAttribute("aria-label")).toBeNull();
  });

  it("clears the mark when the section is selected", () => {
    const shell = make();
    shell.setMark("script", true);

    shell.select("script");

    expect(asFake(shell.tabOf("script")).children).toHaveLength(0);
  });

  it("clears the mark with setMark false", () => {
    const shell = make();
    shell.setMark("assistant", true);

    shell.setMark("assistant", false);

    const tab = asFake(shell.tabOf("assistant"));
    expect(tab.children).toHaveLength(0);
    expect(tab.getAttribute("aria-label")).toBeNull();
  });

  it("names a marked tab with its label and the proposal copy", () => {
    const shell = make();
    shell.setMark("assistant", true);

    expect(asFake(shell.tabOf("assistant")).getAttribute("aria-label")).toBe(
      `${optionsSectionLabels("en").sections.assistant}: Proposal pending`,
    );
  });

  it("keeps the label text unchanged while marked", () => {
    const shell = make();
    shell.setMark("assistant", true);

    const label = asFake(shell.tabOf("assistant")).children[0];
    expect(label.textContent).toBe(
      optionsSectionLabels("en").sections.assistant,
    );
  });

  it("keeps an unmarked tab's text equal to its label", () => {
    const shell = make();

    expect(asFake(shell.tabOf("assistant")).textContent).toBe(
      optionsSectionLabels("en").sections.assistant,
    );
  });

  it("re-applies the mark and its label when the language changes", () => {
    const shell = make();
    shell.setMark("assistant", true);

    shell.setLabels(optionsSectionLabels("ja"));

    const tab = asFake(shell.tabOf("assistant"));
    expect(tab.getAttribute("aria-label")).toBe(
      `${providerCopy("ja").sectionAssistant}: ${providerCopy("ja").optionsProposalMark}`,
    );
    expect(tab.children).toHaveLength(2);
    expect(tab.children[0].textContent).toBe(
      providerCopy("ja").sectionAssistant,
    );
    expect(tab.children[1].className).toBe("options-menu-mark");
  });
});

describe("a link to the organization section", () => {
  it("is read back from the link the popup opens, and nothing else is", () => {
    expect(
      requestedSectionOf(new URL(ORGANIZATION_SECTION_LINK, "https://x").hash),
    ).toBe("organization");
    for (const hash of ["", "#providers", "#organization2"])
      expect(requestedSectionOf(hash)).toBeNull();
  });
});
