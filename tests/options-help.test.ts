import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import {
  HELP_HOVER_CLOSE_MS,
  HELP_HOVER_OPEN_MS,
  createOptionsHelp,
  type HelpAnimation,
} from "../src/application/options-help";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const ANIMATIONS: readonly HelpAnimation[] = ["tag-listing", "tag-color"];

const setup = (animations: readonly HelpAnimation[] = ANIMATIONS) => {
  const help = createOptionsHelp("tag-color-help", animations);
  help.setText("About tag colours", "Body");
  const element = help.element as unknown as FakeElement;
  const [button, popover] = element.children;
  return { element, button, popover };
};

const recordStates = (popover: FakeElement): string[] => {
  const states: string[] = [];
  popover.addEventListener("beforetoggle", (event) => {
    states.push((event as { newState: string }).newState);
  });
  return states;
};

const tagNames = (node: FakeElement): string[] =>
  node.children.map((child) => child.tagName);

const click = (button: FakeElement): ReturnType<typeof vi.fn> => {
  const preventDefault = vi.fn();
  button.dispatch("click", { preventDefault });
  return preventDefault;
};

describe("options help structure", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("builds the wrapper with the button and the popover", () => {
    const { element, button, popover } = setup();
    expect(element.tagName).toBe("span");
    expect(element.className).toBe("options-help");
    expect(element.children).toHaveLength(2);

    expect(button.tagName).toBe("button");
    expect(button.type).toBe("button");
    expect(button.id).toBe("tag-color-help");
    expect(button.className).toBe("options-help-button");
    expect(button.textContent).toBe("?");
    expect(button.getAttribute("aria-describedby")).toBe("tag-color-help-text");
    expect(button.popoverTargetElement).toBe(popover);
    expect(button.style.properties.get("anchor-name")).toBe("--tag-color-help");

    expect(popover.tagName).toBe("div");
    expect(popover.id).toBe("tag-color-help-popover");
    expect(popover.className).toBe("options-help-popover");
    expect(popover.getAttribute("popover")).toBe("auto");
    expect(popover.style.properties.get("position-anchor")).toBe(
      "--tag-color-help",
    );
    expect(tagNames(popover)).toEqual(["p"]);
    const [text] = popover.children;
    expect(text.id).toBe("tag-color-help-text");
    expect(text.className).toBe("options-help-text");
  });

  it("puts the label on the button and the body in the paragraph", () => {
    const { button, popover } = setup();
    expect(button.getAttribute("aria-label")).toBe("About tag colours");
    expect(popover.children[0].textContent).toBe("Body");
  });
});

describe("options help pictures", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const tagNamesOf = (node: FakeElement): string[] => tagNames(node);

  it("adds nothing until the popover is first opened", () => {
    const { popover } = setup();
    expect(tagNamesOf(popover)).toEqual(["p"]);
  });

  it("adds one picture per animation on first opening, source before img", () => {
    const { button, popover } = setup();
    button.dispatch("focus");
    expect(tagNamesOf(popover)).toEqual(["picture", "picture", "p"]);

    for (const [index, name] of ANIMATIONS.entries()) {
      const picture = popover.children[index];
      expect(picture.className).toBe("options-help-animation");
      expect(tagNames(picture)).toEqual(["source", "img"]);
      const [source, img] = picture.children;
      expect(source.getAttribute("media")).toBe(
        "(prefers-reduced-motion: reduce)",
      );
      expect(source.getAttribute("srcset")).toBe(`/help/${name}-still.svg`);
      expect(img.getAttribute("src")).toBe(`/help/${name}.svg`);
      expect(img.getAttribute("alt")).toBe("");
      expect(img.getAttribute("width")).toBe("320");
      expect(img.getAttribute("height")).toBe("160");
    }
  });

  it("does not add pictures again when reopened", () => {
    const { button, popover } = setup();
    button.dispatch("focus");
    button.dispatch("blur");
    button.dispatch("focus");
    expect(tagNamesOf(popover)).toEqual(["picture", "picture", "p"]);
  });

  it("opens with nothing prepended when there are no animations", () => {
    const help = createOptionsHelp("x", []);
    const element = help.element as unknown as FakeElement;
    const [button, popover] = element.children;
    button.dispatch("focus");
    expect(popover.popoverOpen).toBe(true);
    expect(tagNamesOf(popover)).toEqual(["p"]);
  });
});

describe("options help hover timing", () => {
  beforeEach(() => {
    installFakeDocument();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    removeFakeDocument();
  });

  it("opens on hover only after the open delay", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS - 1);
    expect(popover.popoverOpen).toBe(false);
    vi.advanceTimersByTime(1);
    expect(popover.popoverOpen).toBe(true);
  });

  it("closes after leaving the button only after the close delay", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    button.dispatch("pointerleave");
    vi.advanceTimersByTime(HELP_HOVER_CLOSE_MS - 1);
    expect(popover.popoverOpen).toBe(true);
    vi.advanceTimersByTime(1);
    expect(popover.popoverOpen).toBe(false);
  });

  it("ignores a brief pass over the button", () => {
    const { button, popover } = setup();
    const states = recordStates(popover);
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS - 1);
    button.dispatch("pointerleave");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS * 10);
    expect(popover.popoverOpen).toBe(false);
    expect(states).toEqual([]);
  });

  it("stays open while the pointer moves into the popover", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    button.dispatch("pointerleave");
    popover.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_CLOSE_MS * 10);
    expect(popover.popoverOpen).toBe(true);
    popover.dispatch("pointerleave");
    vi.advanceTimersByTime(HELP_HOVER_CLOSE_MS);
    expect(popover.popoverOpen).toBe(false);
  });

  it("does not close a focus-opened popover when the pointer leaves", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    button.dispatch("focus");
    button.dispatch("pointerleave");
    vi.advanceTimersByTime(HELP_HOVER_CLOSE_MS * 10);
    expect(popover.popoverOpen).toBe(true);
    button.dispatch("blur");
    expect(popover.popoverOpen).toBe(false);
  });

  it("does not open from a pending hover once focus has opened it", () => {
    const { button, popover } = setup();
    const states = recordStates(popover);
    button.dispatch("pointerenter");
    button.dispatch("focus");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    expect(states).toEqual(["open"]);
  });

  it("clears a pending hover close when the popover is dismissed and reopened by focus", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    button.dispatch("pointerleave");
    popover.hidePopover();
    button.dispatch("focus");
    expect(popover.popoverOpen).toBe(true);
    vi.advanceTimersByTime(HELP_HOVER_CLOSE_MS * 10);
    expect(popover.popoverOpen).toBe(true);
  });

  it("reopens on hover after a light dismiss", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    popover.hidePopover();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    expect(popover.popoverOpen).toBe(true);
  });
});

describe("options help focus", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("opens on focus and closes on blur", () => {
    const { button, popover } = setup();
    button.dispatch("focus");
    expect(popover.popoverOpen).toBe(true);
    button.dispatch("blur");
    expect(popover.popoverOpen).toBe(false);
  });
});

describe("options help click", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("pins on click and unpins on the next click", () => {
    const { button, popover } = setup();
    const preventDefault = click(button);
    expect(popover.popoverOpen).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    button.dispatch("pointerenter");
    button.dispatch("pointerleave");
    button.dispatch("blur");
    expect(popover.popoverOpen).toBe(true);

    const second = click(button);
    expect(popover.popoverOpen).toBe(false);
    expect(second).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it("pins a focus-opened popover without showing it twice", () => {
    const { button, popover } = setup();
    const states = recordStates(popover);
    button.dispatch("focus");
    click(button);
    expect(popover.popoverOpen).toBe(true);
    expect(states).toEqual(["open"]);

    button.dispatch("blur");
    expect(popover.popoverOpen).toBe(true);
    click(button);
    expect(popover.popoverOpen).toBe(false);
  });
});

describe("options help dismissal by the browser", () => {
  beforeEach(() => {
    installFakeDocument();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    removeFakeDocument();
  });

  it("forgets a hover-opened popover that was dismissed", () => {
    const { button, popover } = setup();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    popover.hidePopover();
    button.dispatch("pointerenter");
    vi.advanceTimersByTime(HELP_HOVER_OPEN_MS);
    expect(popover.popoverOpen).toBe(true);
  });

  it("forgets a focus-opened popover that was dismissed", () => {
    const { button, popover } = setup();
    button.dispatch("focus");
    popover.hidePopover();
    button.dispatch("blur");
    button.dispatch("focus");
    expect(popover.popoverOpen).toBe(true);
  });

  it("forgets a pinned popover that was dismissed, so the next click opens it", () => {
    const { button, popover } = setup();
    click(button);
    popover.hidePopover();
    click(button);
    expect(popover.popoverOpen).toBe(true);
  });
});

describe("options help with an empty animation list", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("opens with only the paragraph", () => {
    const help = createOptionsHelp("x", []);
    const element = help.element as unknown as FakeElement;
    const [button, popover] = element.children;
    button.dispatch("focus");
    expect(tagNames(popover)).toEqual(["p"]);
  });
});

describe("fake popover", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("flips the open flag only after the show event and before the toggle event", () => {
    const { popover } = setup();
    const seen: Array<{ newState: string; open: boolean }> = [];
    popover.addEventListener("beforetoggle", (event) => {
      seen.push({
        newState: (event as { newState: string }).newState,
        open: popover.popoverOpen,
      });
    });
    popover.showPopover();
    popover.hidePopover();
    expect(seen).toEqual([
      { newState: "open", open: false },
      { newState: "closed", open: true },
    ]);
  });

  it("dispatches nothing when showing an open popover", () => {
    const { popover } = setup();
    const states = recordStates(popover);
    popover.showPopover();
    popover.showPopover();
    expect(states).toEqual(["open"]);
  });
});
