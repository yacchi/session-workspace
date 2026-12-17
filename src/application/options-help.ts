export const HELP_ANIMATIONS = [
  "tag-listing",
  "tag-color",
  "tab-grouping",
  "auto-fetch",
  "same-account-role",
  "resume",
  "sessions-side-by-side",
  "tag-filter",
] as const;
export type HelpAnimation = (typeof HELP_ANIMATIONS)[number];

export const HELP_HOVER_OPEN_MS = 300;
export const HELP_HOVER_CLOSE_MS = 200;

export interface OptionsHelp {
  readonly element: HTMLSpanElement;
  setText(label: string, body: string): void;
}

type OpenedBy = "hover" | "focus" | "click";

const helpAnimation = (name: HelpAnimation) => {
  const picture = document.createElement("picture");
  picture.className = "options-help-animation";
  const source = document.createElement("source");
  source.setAttribute("media", "(prefers-reduced-motion: reduce)");
  source.setAttribute("srcset", `/help/${name}-still.svg`);
  const image = document.createElement("img");
  image.setAttribute("src", `/help/${name}.svg`);
  image.setAttribute("alt", "");
  image.setAttribute("width", "320");
  image.setAttribute("height", "160");
  picture.append(source, image);
  return picture;
};

export const createOptionsHelp = (
  id: string,
  animations: readonly HelpAnimation[],
): OptionsHelp => {
  const element = document.createElement("span");
  element.className = "options-help";
  const button = document.createElement("button");
  button.type = "button";
  button.id = id;
  button.className = "options-help-button";
  button.textContent = "?";
  button.setAttribute("aria-describedby", `${id}-text`);
  button.style.setProperty("anchor-name", `--${id}`);
  const popover = document.createElement("div");
  popover.id = `${id}-popover`;
  popover.className = "options-help-popover";
  popover.setAttribute("popover", "auto");
  popover.style.setProperty("position-anchor", `--${id}`);
  const text = document.createElement("p");
  text.id = `${id}-text`;
  text.className = "options-help-text";
  popover.append(text);
  button.popoverTargetElement = popover;
  element.append(button, popover);

  let openedBy: OpenedBy | null = null;
  let openTimer: ReturnType<typeof setTimeout> | undefined;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  let loaded = false;

  const show = (by: OpenedBy): void => {
    popover.showPopover();
    openedBy = by;
  };

  const hide = (): void => {
    popover.hidePopover();
  };

  popover.addEventListener("beforetoggle", (event: ToggleEvent) => {
    if (event.newState === "open") {
      if (loaded) return;
      loaded = true;
      popover.prepend(...animations.map(helpAnimation));
      return;
    }
    openedBy = null;
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
  });

  button.addEventListener("pointerenter", () => {
    clearTimeout(closeTimer);
    if (openedBy !== null) return;
    clearTimeout(openTimer);
    openTimer = setTimeout(() => {
      if (openedBy === null) show("hover");
    }, HELP_HOVER_OPEN_MS);
  });

  const leave = (): void => {
    clearTimeout(openTimer);
    if (openedBy !== "hover") return;
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (openedBy === "hover") hide();
    }, HELP_HOVER_CLOSE_MS);
  };
  button.addEventListener("pointerleave", leave);
  popover.addEventListener("pointerleave", leave);

  popover.addEventListener("pointerenter", () => {
    clearTimeout(closeTimer);
  });

  button.addEventListener("focus", () => {
    if (openedBy === null) show("focus");
    else if (openedBy === "hover") openedBy = "focus";
  });

  button.addEventListener("blur", () => {
    if (openedBy === "focus" || openedBy === "hover") hide();
  });

  button.addEventListener("click", (event: MouseEvent) => {
    event.preventDefault();
    if (openedBy === "click") hide();
    else if (openedBy !== null) openedBy = "click";
    else show("click");
  });

  return {
    element,
    setText: (label, body) => {
      button.setAttribute("aria-label", label);
      text.textContent = body;
    },
  };
};
