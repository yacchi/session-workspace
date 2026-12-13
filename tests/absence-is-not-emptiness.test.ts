import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { createEffectiveConfigurationSection } from "../src/application/effective-configuration-section";
import { createProfileListSection } from "../src/application/profile-list-section";
import { popupCopy } from "../src/application/popup-localization";
import {
  providerCopy,
  codedText,
  failureText,
} from "../src/application/provider-ui";
import {
  describeAbsence,
  failedRead,
  loaded,
  readValue,
  unread,
} from "../src/domain/read-state";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

// THE recurring defect of this codebase, tested by RUNNING the surfaces rather
// than by reading their source.
//
// Four surfaces render a list, and all four began by storing the answer as
// `T | null` and rendering null as "there is nothing here". That is false when
// the read failed, and the advice it implies is the opposite of the right one:
// "no providers yet" invites the reader to add one they already have.
//
// An earlier version of this file asserted that each surface CONTAINED a
// particular variable name. That was a test of the broken shape: it passed
// because the duplication existed, and it would have failed the moment the
// duplication was removed. What matters is what the surface SHOWS, so that is
// what is checked — and the same cases run against every surface, from one
// table, because the whole point is that they no longer decide separately.

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const text = providerCopy("en");
const popupText = popupCopy("en");

// What a surface looks like right now, reduced to the two things that matter:
// the words shown in place of the list, and whether a way out is offered.
interface Shown {
  message: string;
  retryOffered: boolean;
}

interface Surface {
  name: string;
  // Whether a failed read leaves the reader with a way out. A surface that
  // LOSES its contents has to offer one, because there is nothing left to act
  // on until the read succeeds. A surface that keeps everything it had — the
  // popup's role list does, deliberately — has nothing to get back, and a retry
  // button there would offer to restore what never went away.
  retry: "offered" | "nothing-was-lost";
  // Never read, read and empty, read and failed.
  build(): {
    unread(): Shown;
    empty(): Shown;
    failed(code: string): Shown;
  };
  // The words this surface uses for each state, so the table below can assert
  // against the surface's own vocabulary rather than a copy of it.
  words: { unreadable: string; empty: string };
}

const shownOf = (
  element: FakeElement,
  messageId: string,
  retryId: string,
): Shown => ({
  message: findById(element, messageId)?.textContent ?? "",
  retryOffered: findById(element, retryId)?.hidden === false,
});

const surfaces: Surface[] = [
  {
    name: "options provider table",
    retry: "offered",
    words: { unreadable: text.providersUnreadable, empty: text.providersEmpty },
    build: () => {
      const make = () => {
        const section = createProviderListSection({
          locale: "en",
          onSave: async () => null,
        });
        return { section, element: asFake(section.element) };
      };
      return {
        unread: () => {
          const { element } = make();
          return shownOf(element, "provider-list-empty", "provider-list-retry");
        },
        empty: () => {
          const { section, element } = make();
          section.setSettings(defaultProviderIntegrationSettings());
          return shownOf(element, "provider-list-empty", "provider-list-retry");
        },
        failed: (code) => {
          const { section, element } = make();
          section.setUnreadable(code);
          return shownOf(element, "provider-list-empty", "provider-list-retry");
        },
      };
    },
  },
  {
    // The popup's role list — the surface this whole defect class costs the
    // most on, because it is the one thing the window exists to do.
    name: "popup role list",
    retry: "nothing-was-lost",
    words: {
      unreadable: popupText.configurationUnreadable,
      empty: popupText.pasteConfiguration,
    },
    build: () => {
      const make = () =>
        createProfileListSection({
          document,
          locale: () => "en",
          onSwitch: () => {},
        });
      // The words go into the list itself, in place of the rows.
      const shown = (section: ReturnType<typeof make>): Shown => ({
        message: asFake(section.list).textContent ?? "",
        retryOffered: false,
      });
      return {
        unread: () => {
          const section = make();
          section.render();
          return shown(section);
        },
        empty: () => {
          const section = make();
          // A read that ARRIVED and answered "this machine has none".
          section.setActive(null);
          return shown(section);
        },
        failed: (code) => {
          const section = make();
          section.setUnreadable(code);
          return shown(section);
        },
      };
    },
  },
];

describe.each(surfaces)("$name", (surface) => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("says it could not read, and offers a way out, when the read failed", () => {
    const shown = surface.build().failed("SOME_CODE");

    // The reader gets a term to quote and an action to take.
    expect(shown.message).toContain(surface.words.unreadable);
    expect(shown.message).toContain("SOME_CODE");
    // A way out, unless there was nothing to lose — see Surface.retry.
    expect(shown.retryOffered).toBe(surface.retry === "offered");
    // And crucially NOT the words for an empty answer, which would invite them
    // to add something they already have.
    expect(shown.message).not.toContain(surface.words.empty);
  });

  it("says there is nothing only when the answer really was nothing", () => {
    const shown = surface.build().empty();

    expect(shown.message).toBe(surface.words.empty);
    // Retrying an answer that arrived would change nothing.
    expect(shown.retryOffered).toBe(false);
  });

  it("does not claim emptiness before it has asked", () => {
    const shown = surface.build().unread();

    expect(shown.message).not.toBe(surface.words.empty);
    expect(shown.retryOffered).toBe(false);
  });
});

// The effective configuration is the one that was still wrong when the first
// version of this file was written: its catch replaced the table with an empty
// configuration, so a page that failed to read told the user they had no
// profiles. It is driven through its own loader here.
describe("effective configuration", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const sectionWith = (load: () => Promise<never>) =>
    createEffectiveConfigurationSection({
      locale: "en",
      sourceLabel: (id) => id,
      load,
    });

  it("keeps the last good answer instead of replacing it with nothing", async () => {
    const section = sectionWith(() => Promise.reject(new Error("unreadable")));
    const element = asFake(section.element);

    await section.refresh();

    const status = findById(element, "effective-configuration-status");
    expect(status?.textContent).toContain(text.effectiveFailed);
    expect(status?.textContent).toContain("EFFECTIVE_CONFIGURATION_UNREADABLE");
    // The summary is what would have announced "0 of 0 usable" had the table
    // been re-rendered as empty.
    expect(
      findById(element, "effective-configuration-summary")?.textContent ?? "",
    ).not.toContain("0");
  });
});

describe("The one decision, in one place", () => {
  it("has one shape for an answer, with no null to mistake for emptiness", () => {
    expect(readValue(unread<number[]>())).toBeNull();
    expect(readValue(failedRead<number[]>("CODE"))).toBeNull();
    expect(readValue(loaded([1]))).toEqual([1]);

    const words = {
      loading: "loading",
      unreadable: "unreadable",
      empty: "empty",
    };
    const isEmpty = (value: number[]): boolean => value.length === 0;

    expect(describeAbsence(unread<number[]>(), words, isEmpty)).toEqual({
      text: "loading",
      retryable: false,
      code: null,
    });
    expect(
      describeAbsence(failedRead<number[]>("CODE"), words, isEmpty),
    ).toEqual({
      text: "unreadable (CODE)",
      retryable: true,
      code: "CODE",
    });
    expect(describeAbsence(loaded<number[]>([]), words, isEmpty)).toEqual({
      text: "empty",
      retryable: false,
      code: null,
    });
    // null means "render the list": there is one and it has something in it.
    expect(describeAbsence(loaded([1]), words, isEmpty)).toBeNull();
  });
});

// The decision now exists once. This is the one assertion here that reads
// source rather than behaviour, and it earns that: it is about there being no
// SECOND implementation, which is precisely a fact about the source and cannot
// be observed by running one surface.
describe("There is no second implementation of it", () => {
  it("leaves no surface deciding for itself", () => {
    const surfaceFiles = [
      "src/application/profile-list-section.ts",
      "src/application/provider-status-panel.ts",
      "src/application/provider-list-section.ts",
      "src/application/effective-configuration-section.ts",
    ];
    for (const file of surfaceFiles) {
      const source = read(file);
      // Every one of them asks the shared question...
      expect(source, `${file} does not use the shared decision`).toContain(
        "describeAbsence(",
      );
      // ...and none of them keeps a private flag beside the answer, which is
      // what let three of them drift apart in the first place. Each had its own
      // name for the same idea, which is why fixing one fixed none of the rest.
      for (const retired of [
        "configurationReadable",
        "settingsKnown",
        "unreadableCode",
      ])
        expect(source, `${file} still keeps ${retired}`).not.toContain(retired);
    }
  });
});

describe("A refusal always names something", () => {
  it("assembles every failure message in one place", () => {
    expect(failureText(text, "SOME_CODE")).toBe(`${text.failure} (SOME_CODE)`);
    // A refusal that carries no code is itself reported as that defect, rather
    // than rendering as a bare sentence with nothing to search for.
    for (const missing of [null, ""])
      expect(failureText(text, missing)).toBe(
        `${text.failure} (UNSPECIFIED_FAILURE)`,
      );
    expect(codedText("Something specific.", "CODE")).toBe(
      "Something specific. (CODE)",
    );
  });
});
