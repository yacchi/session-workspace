import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createShareConsoleUrlControl } from "../src/application/share-console-url";
import { popupCopy } from "../src/application/popup-localization";

const copy = popupCopy("en");
const slotted =
  "https://123456789012-lr4nym6k.ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#logsV2:log-groups";
const plain =
  "https://123456789012.ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#logsV2:log-groups";

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

const fake = (element: unknown): FakeElement => element as FakeElement;

const controlWith = (
  url: string | null | (() => Promise<string | null>),
  writeClipboard: (text: string) => Promise<void> = async () => undefined,
) => {
  const control = createShareConsoleUrlControl({
    document,
    locale: () => "en",
    readActiveTabUrl: typeof url === "function" ? url : async () => url,
    writeClipboard,
  });
  const element = fake(control.element);
  return {
    control,
    element,
    status: element.children[0],
    button: element.children[1],
  };
};

describe("The control that hands over a shareable Console URL", () => {
  it("is not there until it has been asked what the reader is looking at", () => {
    const { element } = controlWith(slotted);

    expect(element.hidden).toBe(true);
  });

  it("appears for a page whose hostname carries a slot", async () => {
    const { control, element, button } = controlWith(slotted);

    await control.refresh();

    expect(element.hidden).toBe(false);
    expect(button.textContent).toBe(copy.shareConsoleUrl);
  });

  // The address bar already copies the URL. This exists for the one thing the
  // address bar cannot do, so on a page where there is nothing to do it is not
  // an offer worth making.
  it("stays away for a Console page with no slot, and for anything else", async () => {
    for (const url of [
      "https://ap-northeast-1.console.aws.amazon.com/console/home",
      "https://example.com/",
      null,
    ]) {
      const { control, element } = controlWith(url);
      await control.refresh();
      expect(element.hidden).toBe(true);
    }
  });

  it("copies the URL with the slot taken out", async () => {
    const written: string[] = [];
    const { control, button } = controlWith(slotted, async (text) => {
      written.push(text);
    });

    await control.refresh();
    button.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();

    expect(written).toEqual([plain]);
  });

  // A clipboard that refused is not a reason to withhold the answer: the URL
  // goes on screen where it can be selected by hand.
  it("shows the URL when the clipboard refuses it", async () => {
    const { control, button, status } = controlWith(slotted, async () => {
      throw new Error("denied");
    });

    await control.refresh();
    button.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(status.textContent).toContain(plain);
    expect(status.getAttribute("role")).toBe("alert");
  });

  // The reader saw the control appear for a page. If the tab moved on, a
  // message about where they used to be is worse than none at all.
  it("drops what it said when it is asked again", async () => {
    let url: string | null = slotted;
    const { control, button, status } = controlWith(async () => url);

    await control.refresh();
    button.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();
    expect(status.textContent).toBe(copy.shareConsoleUrlCopied);

    url = "https://example.com/";
    await control.refresh();

    expect(status.textContent).toBe("");
  });

  // Reading the tab is a question that can simply fail. It is not a failure to
  // report — the reader did not ask for anything.
  it("says nothing when the tab cannot be read", async () => {
    const { control, element } = controlWith(async () => {
      throw new Error("no tabs");
    });

    await control.refresh();

    expect(element.hidden).toBe(true);
  });

  it("relabels itself when the page changes language", async () => {
    const locales: Array<"en" | "ja"> = ["en"];
    const control = createShareConsoleUrlControl({
      document,
      locale: () => locales[locales.length - 1],
      readActiveTabUrl: async () => slotted,
      writeClipboard: async () => undefined,
    });
    const button = fake(control.element).children[1];

    locales.push("ja");
    control.applyLocale();

    expect(button.textContent).toBe(popupCopy("ja").shareConsoleUrl);
  });
});

// Nothing above proves the button is wired to the clipboard rather than to a
// value computed at press time — which would copy from whatever tab is active
// THEN, silently, after the reader stopped looking.
describe("What the button copies was decided when it appeared", () => {
  it("copies the page it was shown for, not the one active at the press", async () => {
    const written: string[] = [];
    let url = slotted;
    const { control, button } = controlWith(
      async () => url,
      async (text) => {
        written.push(text);
      },
    );

    await control.refresh();
    url =
      "https://999999999999-zzzzzzzz.us-east-1.console.aws.amazon.com/console/home";
    button.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();

    expect(written).toEqual([plain]);
  });
});
