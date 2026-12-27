import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const css = (): string => read("src/popup.css");
const popup = (): string => read("src/popup.ts");

const ruleOf = (sheet: string, selector: string): string => {
  const at = sheet.indexOf(`\n${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return sheet.slice(at, sheet.indexOf("}", at));
};

// The action popup is the scarcest surface in the extension and it exists to do
// ONE thing: reach one role out of hundreds. Everything here is a guard against
// that space being spent on something else again.
describe("The popup gives its height to the list", () => {
  it("fills the window and scrolls the list rather than the page", () => {
    const sheet = css();
    expect(ruleOf(sheet, "body")).toContain("height: 600px");
    // Chrome's whole allowance, because it is free: a popup asking for less
    // leaves the pixels unused rather than giving them to anything, and 800 is
    // the ceiling — a wider request is clamped without a word.
    expect(ruleOf(sheet, "body")).toContain("width: 800px");
    const main = ruleOf(sheet, "main");
    expect(main).toContain("display: flex");
    expect(main).toContain("height: 100%");

    const list = ruleOf(sheet, ".popup-list");
    // flex-grow with min-height:0 is what actually makes a flex child scroll —
    // without the min-height it grows to its content and pushes the rest off.
    expect(list).toContain("flex: 1 1 auto");
    expect(list).toContain("min-height: 0");
    expect(list).toContain("overflow-y: auto");

    for (const fixed of [
      ".popup-head",
      ".popup-filter",
      ".popup-attention",
      ".popup-tools",
      ".popup-controls",
      ".popup-tags",
    ])
      expect(ruleOf(sheet, fixed), fixed).toContain("flex: 0 0 auto");
  });

  // Chrome anchors an action popup by its TOP-RIGHT corner, under the button
  // that opened it, so the pointer arrives at the top right every time. The
  // search box and the list are therefore on the right and the consulted-rather-
  // than-used column is on the left: a pointer heading for the list never
  // crosses it. Reversing the two would add the width of the side column to
  // every single interaction.
  it("puts the search and the list where the pointer lands", () => {
    const source = popup();
    expect(source).toContain("root.append(side, mainPane)");
    expect(source).toMatch(
      /side\.append\(\s*head,\s*attention,\s*gap,\s*tools,\s*viewControls\.element,\s*tagChips\.element,?\s*\)/,
    );
    expect(source).toContain("mainPane.append(filters.element, listRegion)");
    // Mode and state belong to the side column; the list column is all list.
    expect(source).toContain(
      "head.append(statusLine.element, multiSession.element, portalOffer.element)",
    );
    expect(source).toContain("titleRow.append(openOptions)");
    expect(source.match(/root\.append\(/g) ?? []).toHaveLength(1);

    const sheet = css();
    expect(ruleOf(sheet, "main")).toContain("flex-direction: row");
    // The side column is a fixed width and the list takes the rest, not the
    // other way round: the list is what benefits from every extra pixel.
    expect(ruleOf(sheet, ".popup-side")).toMatch(/flex: 0 0 \d+px/);
    expect(ruleOf(sheet, ".popup-main")).toContain("flex: 1 1 auto");
  });

  // Nothing in the side column may shorten the list beside it, so it scrolls
  // on its own.
  it("lets the side column scroll without taking height from the list", () => {
    expect(ruleOf(css(), ".popup-side")).toContain("overflow-y: auto");
  });

  // THE CONSULTED COLUMN'S CONTROLS ARE NOT THE ACT THIS WINDOW IS FOR.
  //
  // Neither had a rule of any kind: they inherited the accent button — right
  // for switching a role, too loud for "copy this URL" — and the foot had no
  // layout, so the two sat flush and read as one control with two halves.
  // 報告 2026-08-25.
  it("keeps the tools apart, and quieter than the switch", () => {
    const sheet = css();
    const tools = ruleOf(sheet, ".popup-tools");
    expect(tools).toContain("display: flex");
    expect(tools).toMatch(/gap: \d+px/);

    const quiet = ruleOf(sheet, ".popup-tools button");
    expect(quiet).toContain("background: var(--arw-surface)");
    expect(quiet).not.toContain("--arw-accent-surface");
  });

  it("holds the attention at the top and the tools at the bottom", () => {
    const sheet = css();
    expect(ruleOf(sheet, ".popup-side-gap")).toContain("flex: 1 1 0");
    expect(ruleOf(sheet, ".popup-tags")).not.toContain("margin-top");

    const source = popup();
    expect(source).toContain("attention.append(destination)");
    expect(source).toContain(
      "tools.append(returnToBasis.element, shareUrl.element)",
    );
  });

  it("shows the tools once all of them answered, or at the deadline", () => {
    const source = popup();
    expect(source).toContain("tools.hidden = true");
    const ready = source.match(
      /Promise\.race\(\[\s*Promise\.allSettled\(\[([\s\S]*?)\]\),\s*new Promise<void>\(\(done\) => setTimeout\(done, TOOLS_DEADLINE_MS\)\),\s*\]\)\.then\(\(\) => \{\s*tools\.hidden = false;/,
    )?.[1];
    for (const answer of ["loadReturnToBasis()", "shareUrl.refresh()"])
      expect(ready, answer).toContain(answer);
    expect(ruleOf(css(), ".popup-tools[hidden]")).toContain("display: none");
  });

  it("costs nothing for the regions that have nothing to say", () => {
    const sheet = css();
    for (const collapsing of [".popup-note:empty", ".popup-tools p:empty"])
      expect(sheet, collapsing).toContain(collapsing);
  });

  it("wraps what a press answered, and colours only a failure", () => {
    const sheet = css();
    expect(popup()).toContain('status.className = "popup-note"');
    expect(ruleOf(sheet, ".popup-note")).toContain("overflow-wrap: anywhere");
    expect(ruleOf(sheet, ".popup-note")).not.toContain("--arw-danger");
    expect(ruleOf(sheet, '.popup-note[role="alert"]')).toContain(
      "--arw-danger",
    );
  });

  // Search and order share one row, with no captions above them: two captions
  // would cost two lines of the list to say what the placeholder and the
  // options already say. They stay in the accessibility tree.
  it("hides the root attribute with display none, not overridden by main's flex", () => {
    expect(ruleOf(css(), "main[hidden]")).toContain("display: none");
    expect(popup()).toContain("Promise.allSettled(");
  });
  it("gives every list row exactly its own height", () => {
    const sheet = css();
    const rows = ruleOf(sheet, ".popup-list li");
    expect(rows).toContain("margin: 0");
    expect(rows).toContain("box-sizing: border-box");
    expect(sheet).not.toMatch(/\nli \{/);
    const profile = ruleOf(sheet, ".popup-list .profile");
    expect(profile).toContain("white-space: nowrap");
    expect(profile).toContain("text-overflow: ellipsis");
    expect(ruleOf(sheet, ".popup-list .profile-group")).toContain("margin: 0");
  });

  it("hides the controls when the script declares none", () => {
    expect(ruleOf(css(), ".popup-controls[hidden]")).toContain("display: none");
  });

  it("scrolls the list region it draws into", () => {
    expect(popup()).toContain("viewport: listRegion");
  });

  it("asks the script nothing while the user types", () => {
    const block =
      popup().match(
        /onQuery: \(query\) => \{([\s\S]*?)\n\s*\},\n\s*onOrder:/,
      )?.[1] ?? "";
    expect(block).not.toContain("viewHooks");
  });

  it("asks the script again when the tag selection changes", () => {
    const block =
      popup().match(
        /function applyTagSelection\(tags: readonly string\[\]\): void \{([\s\S]*?)\n\}/,
      )?.[1] ?? "";
    expect(block).toContain("void viewHooks.refresh();");
  });

  it("opens the sandbox only for a script that declares hooks", () => {
    const source = popup();
    expect(source).toMatch(/executor: \(\) =>\s*new SandboxScriptAdapter\(/);
    expect(source.match(/new SandboxFrame\(/g)).toHaveLength(1);
  });

  it("never waits on the script beyond the describe deadline", () => {
    expect(popup().match(/await viewHooks\.\w+/g)).toEqual([
      "await viewHooks.declaresVisible",
    ]);
  });

  it("spends one row on the filter, not four", () => {
    // Both captions exist and are hidden VISUALLY, not removed: dropping the
    // two lines they would cost is only affordable because the accessible
    // names survive. Checked by building the bar, in
    // tests/profile-filter-bar.test.ts; what is left here is the rule that
    // makes it work at all.
    expect(css()).toContain(".visually-hidden");
  });
});

describe("What the popup refuses to spend its space on", () => {
  // The session details are a window of their own, opened from the settings
  // page; that the popup mounts none of them is checked on the mounted tree in
  // tests/wiring-popup.test.ts. What is left here is that the words an older
  // version announced a failed observation with are gone from the codebase —
  // a fact about absence, which no amount of rendering can demonstrate.
  it("keeps no word of a failed observation", () => {
    for (const retired of ["noCompatibleObservation", "workspaceFallback"])
      for (const file of [
        "src/popup.ts",
        "src/application/popup-localization.ts",
        "src/locales/en/popup.ts",
      ])
        expect(read(file), `${file}: ${retired}`).not.toContain(retired);
  });
});
