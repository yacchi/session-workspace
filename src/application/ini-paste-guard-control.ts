import type { IniLine } from "../domain/ini-lines";
import { keepLinkedSections } from "../domain/ini-paste-guard";

export interface IniPasteGuardText {
  kept: (count: number) => string;
  undo: string;
}

export interface IniPasteGuardPorts {
  isLinked: (section: NonNullable<IniLine["section"]>) => boolean;
  text: () => IniPasteGuardText;
}

export interface IniPasteGuard {
  readonly element: HTMLElement;
  withdraw(): void;
}

export const attachIniPasteGuard = (
  textarea: HTMLTextAreaElement,
  ports: IniPasteGuardPorts,
): IniPasteGuard => {
  const element = document.createElement("p");
  element.className = "ini-paste-notice";
  element.setAttribute("role", "status");
  element.setAttribute("aria-live", "polite");
  element.hidden = true;

  let offer: { after: string; caret: number } | null = null;

  const withdraw = (): void => {
    offer = null;
    element.replaceChildren();
    element.hidden = true;
  };

  textarea.addEventListener("input", withdraw);

  textarea.addEventListener("paste", (event: ClipboardEvent) => {
    if (textarea.disabled || textarea.readOnly) return;
    if (event.clipboardData === null) return;
    const raw = event.clipboardData.getData("text/plain");
    if (raw === "") return;

    const pasted = raw.replace(/\r\n?/g, "\n");
    const before = textarea.value;
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const after = before.slice(0, start) + pasted + before.slice(end);
    const result = keepLinkedSections(before, after, ports.isLinked);
    if (result.kept === 0) return;

    event.preventDefault();
    textarea.value = result.text;
    const caret = start + pasted.length;
    textarea.setSelectionRange(caret, caret);
    textarea.dispatchEvent(new Event("input", { bubbles: true }));

    const armed = { after, caret };
    offer = armed;
    const copy = ports.text();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ini-paste-undo";
    button.textContent = copy.undo;
    button.addEventListener("click", () => {
      if (offer !== armed) return;
      textarea.value = armed.after;
      textarea.setSelectionRange(armed.caret, armed.caret);
      textarea.focus();
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    element.replaceChildren(
      document.createTextNode(copy.kept(result.kept)),
      document.createTextNode(" "),
      button,
    );
    element.hidden = false;
  });

  return { element, withdraw };
};
