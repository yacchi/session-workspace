import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import {
  createTagsSettingsSection,
  type TagCount,
} from "../src/application/tags-settings-section";
import { NO_ORGANIZATION_MARKS } from "../src/domain/organization-record";
import type { TagRule } from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

const asFake = (element: unknown): FakeElement => element as FakeElement;

const walk = (node: FakeElement): FakeElement[] => [
  node,
  ...node.children.flatMap(walk),
];

const byId = (root: FakeElement, id: string): FakeElement => {
  const found = walk(root).find((node) => node.id === id);
  if (!found) throw new Error(`no #${id}`);
  return found;
};

const make = (
  rules: readonly TagRule[] = [],
  tags: readonly TagCount[] = [],
  write: (text: string) => Promise<void> = async () => {},
) => {
  const section = createTagsSettingsSection({
    locale: "en",
    rules,
    loadTags: async () => tags,
    onRulesChange: () => {},
    writeClipboard: write,
  });
  return { section, root: asFake(section.element) };
};

const addTag = (root: FakeElement, value: string): void => {
  byId(root, "options-tag-add").value = value;
  byId(root, "options-tag-add-button").dispatch("click");
};

const priorityOf = (root: FakeElement, tag: string, value: string): void => {
  const input = byId(root, `options-tag-rule-${tag}-priority`);
  input.value = value;
  input.dispatch("change");
};

const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const clickCopy = async (root: FakeElement): Promise<void> => {
  byId(root, "options-tag-copy-ini").dispatch("click");
  await settle();
};

describe("the tags section's copy as INI", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it("writes the rules as INI and reports success in a status line", async () => {
    const written: string[] = [];
    const { root } = make(
      [{ tag: "admin", listed: "always", color: "#ff0000", priority: 3 }],
      [],
      async (text) => {
        written.push(text);
      },
    );

    await clickCopy(root);

    expect(written).toHaveLength(1);
    expect(written[0]).toContain("[sws-tag admin]");
    expect(byId(root, "options-tag-copy-ini-status").textContent).toBe(
      copy.iniCopied,
    );
    expect(byId(root, "options-tag-copy-ini-status").getAttribute("role")).toBe(
      "status",
    );
  });

  it("copies the rules as they are when the button is pressed, not as they were at construction", async () => {
    const written: string[] = [];
    const { root } = make(
      [{ tag: "admin", listed: "always", priority: 3 }],
      [],
      async (text) => {
        written.push(text);
      },
    );

    addTag(root, "ops");
    priorityOf(root, "admin", "7");
    await clickCopy(root);

    expect(written[0]).toContain("[sws-tag ops]");
    expect(written[0]).toContain("[sws-tag admin]");
    expect(written[0]).toContain("7");
  });

  it("copies rules the organization fixes like the others", async () => {
    const written: string[] = [];
    const { section, root } = make(
      [{ tag: "admin", listed: "always", priority: 3 }],
      [],
      async (text) => {
        written.push(text);
      },
    );
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      tagRules: new Map([["admin", "fixed"]]),
    });

    await clickCopy(root);

    expect(written[0]).toContain("[sws-tag admin]");
  });

  it("writes nothing and reports an alert when there are no rules", async () => {
    const written: string[] = [];
    const { root } = make([], [], async (text) => {
      written.push(text);
    });

    await clickCopy(root);

    expect(written).toEqual([]);
    const status = byId(root, "options-tag-copy-ini-status");
    expect(status.textContent).toBe(copy.iniNothingToCopy);
    expect(status.getAttribute("role")).toBe("alert");
  });

  it("reports a failed write as an alert, and a later successful write returns the status role", async () => {
    let fail = true;
    const { root } = make(
      [{ tag: "admin", listed: "always" }],
      [],
      async () => {
        if (fail) throw new Error("denied");
      },
    );

    await clickCopy(root);
    const status = byId(root, "options-tag-copy-ini-status");
    expect(status.textContent).toBe(copy.iniCopyFailed);
    expect(status.getAttribute("role")).toBe("alert");

    fail = false;
    await clickCopy(root);
    expect(status.textContent).toBe(copy.iniCopied);
    expect(status.getAttribute("role")).toBe("status");
  });

  it("labels the button and the caution, and points the button at the caution", () => {
    const { root } = make();

    const button = byId(root, "options-tag-copy-ini");
    expect(button.textContent).toBe(copy.copyAsIni);
    expect(byId(root, "options-tag-copy-ini-caution").textContent).toBe(
      copy.iniPasteCaution,
    );
    expect(button.getAttribute("aria-describedby")).toBe(
      "options-tag-copy-ini-caution",
    );
  });
});
