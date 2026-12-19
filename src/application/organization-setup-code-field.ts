import type { Locale } from "../domain/locale";
import { parseSetupCode } from "../domain/setup-code";
import { organizationCopy } from "./organization-copy";

export interface OrganizationSetupCodeField {
  readonly element: HTMLDetailsElement;
  setLocale(locale: Locale): void;
}

export const createOrganizationSetupCodeField = (options: {
  locale: Locale;
  onOpenSetup: (payload: string) => void;
}): OrganizationSetupCodeField => {
  let locale = options.locale;
  let failure: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" | null = null;

  const element = document.createElement("details");
  element.id = "organization-setup-code";
  element.className = "options-detail";
  const summary = document.createElement("summary");
  summary.id = "organization-setup-code-summary";
  const row = document.createElement("div");
  row.className = "organization-setup-code-row";
  const input = document.createElement("input");
  input.id = "organization-setup-code-input";
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  const submit = document.createElement("button");
  submit.id = "organization-setup-code-continue";
  submit.type = "button";
  const error = document.createElement("p");
  error.id = "organization-setup-code-error";
  error.className = "field-help";
  error.setAttribute("role", "alert");
  row.append(input, submit);
  element.append(summary, row, error);

  const render = (): void => {
    const copy = organizationCopy(locale);
    summary.textContent = copy.setupCodeSummary;
    input.setAttribute("aria-label", copy.setupCodeLabel);
    submit.textContent = copy.setupCodeContinue;
    error.hidden = failure === null;
    error.textContent =
      failure === null
        ? ""
        : failure === "SETUP_LINK_NEWER"
          ? copy.setup.newer
          : copy.setup.invalid;
  };

  submit.addEventListener("click", () => {
    const parsed = parseSetupCode(input.value);
    failure = parsed.ok ? null : parsed.code;
    render();
    if (!parsed.ok) return;
    input.value = "";
    element.open = false;
    options.onOpenSetup(parsed.payload);
  });

  render();

  return {
    element,
    setLocale: (next) => {
      locale = next;
      render();
    },
  };
};
