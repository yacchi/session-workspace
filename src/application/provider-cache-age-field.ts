import type { Locale } from "../domain/locale";
import {
  DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES,
  MAX_PROVIDER_CACHE_MAX_AGE_MINUTES,
  MIN_PROVIDER_CACHE_MAX_AGE_MINUTES,
  isProviderCacheMaxAgeMinutes,
  type ProviderCacheMaxAge,
} from "../domain/ui-settings";
import { markAdministered } from "./organization-copy";
import { createOptionsHelp } from "./options-help";
import { providerCopy } from "./provider-ui";

export interface ProviderCacheAgeField {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setValue(value: ProviderCacheMaxAge): void;
  setAdministered(label: string | null): void;
}

export const createProviderCacheAgeField = (options: {
  value: ProviderCacheMaxAge;
  onChange: (value: ProviderCacheMaxAge) => void;
}): ProviderCacheAgeField => {
  let value = options.value;
  let minutes =
    value === "manual" ? DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES : value;
  let administered: string | null = null;

  const field = document.createElement("div");
  field.className = "options-field";
  const label = document.createElement("label");
  label.htmlFor = "options-provider-cache-max-age";
  const caption = document.createElement("span");
  const input = document.createElement("input");
  input.id = label.htmlFor;
  input.type = "number";
  input.min = String(MIN_PROVIDER_CACHE_MAX_AGE_MINUTES);
  input.max = String(MAX_PROVIDER_CACHE_MAX_AGE_MINUTES);
  input.step = "5";
  label.append(caption, input);

  const manualRow = document.createElement("div");
  manualRow.className = "options-check";
  const manualLabel = document.createElement("label");
  manualLabel.htmlFor = "options-provider-cache-manual";
  const manualInput = document.createElement("input");
  manualInput.id = manualLabel.htmlFor;
  manualInput.type = "checkbox";
  const manualCaption = document.createElement("span");
  manualLabel.append(manualInput, manualCaption);
  manualRow.append(manualLabel);
  const help = createOptionsHelp("options-help-provider-cache-max-age", []);
  input.setAttribute(
    "aria-describedby",
    "options-help-provider-cache-max-age-text",
  );
  const row = document.createElement("div");
  row.className = "options-inline-row";
  row.append(label, help.element, manualRow);
  field.append(row);

  const render = (): void => {
    input.value = String(minutes);
    manualInput.checked = value === "manual";
    markAdministered(field, [input, manualInput], administered);
    input.disabled = administered !== null || value === "manual";
  };

  const change = (next: ProviderCacheMaxAge): void => {
    value = next;
    if (next !== "manual") minutes = next;
    render();
    options.onChange(next);
  };

  input.addEventListener("change", () => {
    const typed = Number.parseInt(input.value, 10);
    change(isProviderCacheMaxAgeMinutes(typed) ? typed : minutes);
  });
  manualInput.addEventListener("change", () => {
    change(manualInput.checked ? "manual" : minutes);
  });

  render();

  return {
    element: field,
    setLocale: (locale) => {
      const text = providerCopy(locale);
      caption.textContent = text.providerCacheMaxAgeLabel;
      manualCaption.textContent = text.providerCacheManual;
      help.setText(
        text.helpButtonLabel(text.providerCacheMaxAgeLabel),
        text.providerCacheMaxAgeHelp,
      );
    },
    setValue: (next) => {
      value = next;
      if (next !== "manual") minutes = next;
      render();
    },
    setAdministered: (next) => {
      administered = next;
      render();
    },
  };
};
