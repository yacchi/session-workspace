import { popupCopy } from "./popup-localization";
import type { LifecycleLocale } from "./lifecycle-view-controller";

export interface SameAccountDialog {
  readonly element: HTMLElement;
  setLocale(locale: LifecycleLocale): void;
  ask(): Promise<{ move: boolean; remember: boolean } | null>;
}

export const createSameAccountDialog = (options: {
  document: Document;
  locale: () => LifecycleLocale;
}): SameAccountDialog => {
  const { document } = options;
  const copy = () => popupCopy(options.locale());

  const dialog = document.createElement("dialog");
  dialog.id = "same-account-dialog";
  dialog.className = "same-account-dialog";
  dialog.setAttribute("aria-labelledby", "same-account-title");

  const title = document.createElement("h2");
  title.id = "same-account-title";
  const message = document.createElement("p");

  const rememberLabel = document.createElement("label");
  rememberLabel.className = "options-check";
  rememberLabel.htmlFor = "same-account-remember";
  const remember = document.createElement("input");
  remember.id = "same-account-remember";
  remember.type = "checkbox";
  const rememberCaption = document.createElement("span");
  rememberLabel.append(remember, rememberCaption);
  const rememberHelp = document.createElement("p");
  rememberHelp.className = "field-help";

  const actions = document.createElement("div");
  actions.className = "same-account-actions";
  const add = document.createElement("button");
  add.type = "button";
  add.id = "same-account-add";
  const move = document.createElement("button");
  move.type = "button";
  move.id = "same-account-move";
  move.className = "danger";
  actions.append(add, move);

  dialog.append(title, message, rememberLabel, rememberHelp, actions);

  const applyText = (): void => {
    const text = copy();
    title.textContent = text.sameAccountDialogTitle;
    message.textContent = text.sameAccountDialogMessage;
    rememberCaption.textContent = text.sameAccountDialogRemember;
    rememberHelp.textContent = text.sameAccountDialogRememberHelp;
    add.textContent = text.sameAccountDialogAdd;
    move.textContent = text.sameAccountDialogMove;
  };
  applyText();

  let settle:
    | ((value: { move: boolean; remember: boolean } | null) => void)
    | null = null;
  const answer = (value: { move: boolean; remember: boolean } | null): void => {
    const done = settle;
    settle = null;
    dialog.close();
    done?.(value);
  };
  add.addEventListener("click", () =>
    answer({ move: false, remember: remember.checked }),
  );
  move.addEventListener("click", () =>
    answer({ move: true, remember: remember.checked }),
  );
  dialog.addEventListener("close", () => answer(null));

  return {
    element: dialog,
    setLocale: () => applyText(),
    ask: () =>
      new Promise((resolve) => {
        settle = resolve;
        remember.checked = false;
        dialog.showModal();
        add.focus();
      }),
  };
};
