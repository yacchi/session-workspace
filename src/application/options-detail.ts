export interface OptionsDetail {
  readonly element: HTMLDetailsElement;
  setText(summary: string, body: string): void;
}

export const createOptionsDetail = (): OptionsDetail => {
  const element = document.createElement("details");
  element.className = "options-detail";
  const summary = document.createElement("summary");
  const body = document.createElement("p");
  element.append(summary, body);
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
