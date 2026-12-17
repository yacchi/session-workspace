export const HELP_ANIMATIONS = [
  "tag-listing",
  "tag-color",
  "tab-grouping",
  "auto-fetch",
] as const;
export type HelpAnimation = (typeof HELP_ANIMATIONS)[number];

export interface OptionsDetail {
  readonly element: HTMLDetailsElement;
  setText(summary: string, body: string): void;
}

const helpAnimation = (name: HelpAnimation) => {
  const picture = document.createElement("picture");
  picture.className = "options-detail-animation";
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

export const createOptionsDetail = (
  animations: readonly HelpAnimation[] = [],
): OptionsDetail => {
  const element = document.createElement("details");
  element.className = "options-detail";
  const summary = document.createElement("summary");
  const body = document.createElement("p");
  element.append(summary, body);
  if (animations.length > 0) {
    let loaded = false;
    element.addEventListener("toggle", () => {
      if (!element.open || loaded) return;
      loaded = true;
      element.append(...animations.map(helpAnimation));
    });
  }
  return {
    element,
    setText: (summaryText, bodyText) => {
      summary.textContent = summaryText;
      body.textContent = bodyText;
      element.hidden = bodyText === "";
      if (element.hidden) element.open = false;
    },
  };
};
