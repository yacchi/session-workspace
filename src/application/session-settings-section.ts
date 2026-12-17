import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  MAX_RENEW_BEFORE_MINUTES,
  SAME_ACCOUNT_ENTRIES,
  isRenewBeforeMinutes,
  type SameAccountEntry,
} from "../domain/ui-settings";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import type { OrganizationSettingKey } from "../domain/organization-document";
import { markAdministered, organizationCopy } from "./organization-copy";
import { createOptionsDetail } from "./options-detail";
import { createOptionsHelp } from "./options-help";
import type { Locale } from "../domain/locale";
import { providerCopy } from "./provider-ui";

export interface SessionSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setLifecycleAutomation(enabled: boolean): void;
  setSameAccountSwitching(enabled: boolean): void;
  setSameAccountEntry(entry: SameAccountEntry): void;
  setRenewBeforeMinutes(minutes: number): void;
  setAdministered(marks: OrganizationMarks): void;
}

export const createSessionSettingsSection = (options: {
  locale: Locale;
  lifecycleAutomationEnabled: boolean;
  renewBeforeMinutes: number;
  sameAccountSwitching: boolean;
  sameAccountEntry: SameAccountEntry;
  onLifecycleAutomationChange: (enabled: boolean) => void;
  onSameAccountSwitchingChange: (enabled: boolean) => void;
  onSameAccountEntryChange: (entry: SameAccountEntry) => void;
  onRenewBeforeMinutesChange: (minutes: number) => void;
}): SessionSettingsSection => {
  let locale = options.locale;
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;

  const section = document.createElement("section");
  section.id = "options-session";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "options-session-title");

  const title = document.createElement("h2");
  title.id = "options-session-title";
  const sessionOptionsHelp = createOptionsHelp("options-help-session", [
    "sessions-side-by-side",
  ]);
  const titleRow = document.createElement("div");
  titleRow.className = "options-help-row";
  titleRow.append(title, sessionOptionsHelp.element);
  const intro = document.createElement("p");
  intro.className = "options-intro";
  section.append(titleRow, intro);

  const lifecycleField = document.createElement("div");
  lifecycleField.className = "options-field options-check";
  const lifecycleLabel = document.createElement("label");
  lifecycleLabel.htmlFor = "options-lifecycle-automation";
  const lifecycleCaption = document.createElement("span");
  const lifecycleInput = document.createElement("input");
  lifecycleInput.id = "options-lifecycle-automation";
  lifecycleInput.type = "checkbox";
  lifecycleInput.checked = options.lifecycleAutomationEnabled;
  const lifecycleHelp = document.createElement("p");
  lifecycleHelp.id = "options-lifecycle-automation-help";
  lifecycleHelp.className = "field-help";
  lifecycleInput.setAttribute("aria-describedby", lifecycleHelp.id);
  lifecycleLabel.append(lifecycleInput, lifecycleCaption);
  lifecycleField.append(lifecycleLabel, lifecycleHelp);
  section.append(lifecycleField);

  const marginField = document.createElement("div");
  marginField.className = "options-field";
  const marginLabel = document.createElement("label");
  marginLabel.htmlFor = "options-renew-before-minutes";
  const marginCaption = document.createElement("span");
  const marginInput = document.createElement("input");
  marginInput.id = "options-renew-before-minutes";
  marginInput.type = "number";
  marginInput.min = "1";
  marginInput.max = String(MAX_RENEW_BEFORE_MINUTES);
  marginInput.step = "1";
  marginInput.value = String(options.renewBeforeMinutes);
  const marginHelp = document.createElement("p");
  marginHelp.id = "options-renew-before-minutes-help";
  marginHelp.className = "field-help";
  marginInput.setAttribute("aria-describedby", marginHelp.id);
  marginLabel.append(marginCaption, marginInput);
  marginField.append(marginLabel, marginHelp);
  section.append(marginField);
  marginInput.addEventListener("change", () => {
    const minutes = Number.parseInt(marginInput.value, 10);
    const clamped = isRenewBeforeMinutes(minutes)
      ? minutes
      : DEFAULT_RENEW_BEFORE_MINUTES;
    marginInput.value = String(clamped);
    options.onRenewBeforeMinutesChange(clamped);
  });

  const sameAccountField = document.createElement("div");
  sameAccountField.className = "options-field options-check";
  const sameAccountLabel = document.createElement("label");
  sameAccountLabel.htmlFor = "options-same-account-switching";
  const sameAccountCaption = document.createElement("span");
  const sameAccountInput = document.createElement("input");
  sameAccountInput.id = "options-same-account-switching";
  sameAccountInput.type = "checkbox";
  sameAccountInput.checked = options.sameAccountSwitching;
  const sameAccountHelp = document.createElement("p");
  sameAccountHelp.id = "options-same-account-switching-help";
  sameAccountHelp.className = "field-help";
  sameAccountInput.setAttribute("aria-describedby", sameAccountHelp.id);
  const sameAccountDetail = createOptionsDetail();
  sameAccountLabel.append(sameAccountInput, sameAccountCaption);
  sameAccountField.append(
    sameAccountLabel,
    sameAccountHelp,
    sameAccountDetail.element,
  );
  section.append(sameAccountField);

  const sameAccountEntryField = document.createElement("fieldset");
  sameAccountEntryField.className = "options-field options-fieldset";
  const sameAccountEntryLegend = document.createElement("legend");
  const sameAccountEntryCaption = document.createElement("span");
  sameAccountEntryCaption.id = "options-same-account-entry-legend";
  const sameAccountEntryOptionsHelp = createOptionsHelp(
    "options-help-same-account-entry",
    ["same-account-role"],
  );
  sameAccountEntryLegend.append(
    sameAccountEntryCaption,
    sameAccountEntryOptionsHelp.element,
  );
  const sameAccountEntryHelp = document.createElement("p");
  sameAccountEntryHelp.id = "options-same-account-entry-help";
  sameAccountEntryHelp.className = "field-help";
  sameAccountEntryField.setAttribute(
    "aria-labelledby",
    sameAccountEntryCaption.id,
  );
  sameAccountEntryField.setAttribute(
    "aria-describedby",
    sameAccountEntryHelp.id,
  );
  sameAccountEntryField.append(sameAccountEntryLegend, sameAccountEntryHelp);
  const sameAccountCaptions = new Map<SameAccountEntry, HTMLElement>();
  const sameAccountHelps = new Map<SameAccountEntry, HTMLElement>();
  const sameAccountDetails = new Map<
    SameAccountEntry,
    ReturnType<typeof createOptionsDetail>
  >();
  const sameAccountInputs = new Map<SameAccountEntry, HTMLInputElement>();
  for (const entry of SAME_ACCOUNT_ENTRIES) {
    const row = document.createElement("div");
    row.className = "options-check";
    const label = document.createElement("label");
    label.htmlFor = `options-same-account-entry-${entry}`;
    const input = document.createElement("input");
    input.id = `options-same-account-entry-${entry}`;
    input.type = "radio";
    input.name = "options-same-account-entry";
    input.value = entry;
    input.checked = options.sameAccountEntry === entry;
    const optionHelp = document.createElement("p");
    optionHelp.id = `options-same-account-entry-${entry}-help`;
    optionHelp.className = "field-help options-option-help";
    input.setAttribute("aria-describedby", optionHelp.id);
    input.addEventListener("change", () => {
      if (!input.checked) return;
      options.onSameAccountEntryChange(entry);
    });
    const caption = document.createElement("span");
    sameAccountCaptions.set(entry, caption);
    sameAccountHelps.set(entry, optionHelp);
    sameAccountInputs.set(entry, input);
    label.append(input, caption);
    const detail = createOptionsDetail();
    sameAccountDetails.set(entry, detail);
    row.append(label, optionHelp, detail.element);
    sameAccountEntryField.append(row);
  }
  section.append(sameAccountEntryField);

  const applyMarks = (): void => {
    const text = organizationCopy(locale);
    const label = (key: OrganizationSettingKey): string | null =>
      marks.settings.has(key) ? text.administered : null;
    markAdministered(
      lifecycleField,
      [lifecycleInput],
      label("lifecycleAutomationEnabled"),
    );
    markAdministered(marginField, [marginInput], label("renewBeforeMinutes"));
    markAdministered(
      sameAccountField,
      [sameAccountInput],
      label("sameAccountSwitching"),
    );
    markAdministered(
      sameAccountEntryField,
      [...sameAccountInputs.values()],
      label("sameAccountEntry"),
    );
  };

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    title.textContent = text.sectionSession;
    intro.textContent = text.sessionIntro;
    lifecycleCaption.textContent = text.lifecycleAutomationLabel;
    lifecycleHelp.textContent = text.lifecycleAutomationHelp;
    sameAccountCaption.textContent = text.sameAccountSwitchingLabel;
    sameAccountHelp.textContent = text.sameAccountSwitchingHelp;
    sameAccountDetail.setText(
      text.detailsSummary,
      text.sameAccountSwitchingDetail,
    );
    sessionOptionsHelp.setText(
      text.helpButtonLabel(text.sectionSession),
      text.featureHelp.sessionsSideBySide(
        text.consoleEnhancementNames.tabGrouping,
      ),
    );
    sameAccountEntryCaption.textContent = text.sameAccountEntryLegend;
    sameAccountEntryOptionsHelp.setText(
      text.helpButtonLabel(text.sameAccountEntryLegend),
      text.featureHelp.sameAccountRole,
    );
    sameAccountEntryHelp.textContent = text.sameAccountEntryHelp;
    for (const entry of SAME_ACCOUNT_ENTRIES) {
      const caption = sameAccountCaptions.get(entry);
      const help = sameAccountHelps.get(entry);
      if (caption) caption.textContent = text.sameAccountEntryNames[entry];
      if (help) help.textContent = text.sameAccountEntryHelps[entry];
      const detail = sameAccountDetails.get(entry);
      if (detail)
        detail.setText(
          text.detailsSummary,
          text.sameAccountEntryDetail[entry] ?? "",
        );
    }
    marginCaption.textContent = text.renewBeforeMinutesLabel;
    marginHelp.textContent = text.renewBeforeMinutesHelp;
    applyMarks();
  };
  applyLocale();

  lifecycleInput.addEventListener("change", () => {
    options.onLifecycleAutomationChange(lifecycleInput.checked);
  });
  sameAccountInput.addEventListener("change", () => {
    options.onSameAccountSwitchingChange(sameAccountInput.checked);
  });
  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    setLifecycleAutomation: (enabled) => {
      lifecycleInput.checked = enabled;
    },
    setSameAccountSwitching: (enabled) => {
      sameAccountInput.checked = enabled;
    },
    setSameAccountEntry: (entry) => {
      const input = sameAccountInputs.get(entry);
      if (input) input.checked = true;
    },
    setRenewBeforeMinutes: (minutes) => {
      marginInput.value = String(minutes);
    },
    setAdministered: (next) => {
      marks = next;
      applyMarks();
    },
  };
};
