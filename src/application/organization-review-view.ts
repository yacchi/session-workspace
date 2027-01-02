import { CONSOLE_ENHANCEMENTS } from "../domain/console-enhancements";
import { providerEntryTarget } from "../domain/provider-integration";
import {
  ORGANIZATION_SETTING_KEYS,
  organizationProviderEntry,
  type OrganizationDocument,
  type OrganizationProvider,
  type OrganizationSettings,
  type OrganizationStrength,
  type OrganizationTagRule,
} from "../domain/organization-document";
import type { Locale } from "../domain/locale";
import { organizationCopy } from "./organization-copy";
import { providerCopy } from "./provider-ui";
import {
  consoleEnhancementLabel,
  onOffText,
  settingLabel,
  settingValueText,
} from "./setting-item-text";

export interface OrganizationReviewView {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  show(input: {
    document: OrganizationDocument;
    installedScriptSha256: string | null;
    scriptSha256: string | null;
  }): void;
  clear(): void;
}

interface ReviewShowInput {
  document: OrganizationDocument;
  installedScriptSha256: string | null;
  scriptSha256: string | null;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className !== undefined) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const strengthNode = (
  locale: Locale,
  strength: OrganizationStrength,
): HTMLElement => {
  const node = element(
    "span",
    "organization-review-strength",
    organizationCopy(locale)[strength],
  );
  node.dataset.strength = strength;
  return node;
};

const reviewRow = (
  locale: Locale,
  label: string,
  value: string,
  strength: OrganizationStrength,
  extras: HTMLElement[] = [],
): HTMLElement => {
  const row = element("li", "organization-review-row");
  row.append(
    element("span", "organization-review-label", label),
    element("span", "organization-review-value", value),
    ...extras,
    strengthNode(locale, strength),
  );
  return row;
};

const settingRows = (
  locale: Locale,
  settings: OrganizationSettings,
): HTMLElement[] => {
  const rows: HTMLElement[] = [];
  for (const key of ORGANIZATION_SETTING_KEYS) {
    const entry = settings[key];
    if (entry)
      rows.push(
        reviewRow(
          locale,
          settingLabel(locale, key),
          settingValueText(locale, key, entry.value),
          entry.strength,
        ),
      );
  }
  for (const name of CONSOLE_ENHANCEMENTS) {
    const enhancement = settings.consoleEnhancements?.[name];
    if (enhancement)
      rows.push(
        reviewRow(
          locale,
          consoleEnhancementLabel(locale, name),
          onOffText(locale, enhancement.value),
          enhancement.strength,
        ),
      );
  }
  return rows;
};

const tagRuleRows = (
  locale: Locale,
  rules: readonly OrganizationTagRule[],
): HTMLElement[] => {
  const copy = providerCopy(locale);
  return rules.map((rule) => {
    const extras: HTMLElement[] = [];
    if (rule.color !== undefined) {
      const swatch = element("span", "organization-review-swatch");
      swatch.style.setProperty("background-color", rule.color);
      extras.push(swatch);
    }
    if (rule.priority !== undefined)
      extras.push(
        element(
          "span",
          "organization-review-priority",
          `${copy.tagRulePriority}: ${rule.priority}`,
        ),
      );
    if (rule.match !== undefined)
      extras.push(
        element(
          "span",
          "organization-review-match",
          `${copy.tagMatch}: ${rule.match}`,
        ),
      );
    return reviewRow(
      locale,
      rule.tag,
      copy.tagListingNames[rule.listed],
      rule.strength,
      extras,
    );
  });
};

const providerRows = (
  locale: Locale,
  providers: readonly OrganizationProvider[],
): HTMLElement[] =>
  providers.map((provider) =>
    reviewRow(
      locale,
      provider.name,
      providerEntryTarget(organizationProviderEntry(provider)),
      provider.strength,
    ),
  );

const group = (
  name: "settings" | "tagRules" | "providers" | "script",
  heading: string,
): HTMLElement => {
  const section = element("section", "organization-review-group");
  section.dataset.group = name;
  section.append(element("h3", undefined, heading));
  return section;
};

const list = (rows: HTMLElement[]): HTMLElement => {
  const ul = element("ul", "organization-review-list");
  ul.append(...rows);
  return ul;
};

const scriptGroup = (
  locale: Locale,
  input: ReviewShowInput,
): HTMLElement | null => {
  const script = input.document.script;
  if (!script) return null;
  const copy = organizationCopy(locale);
  const adopted =
    input.scriptSha256 !== null &&
    input.installedScriptSha256 === input.scriptSha256;
  const section = group("script", copy.scriptHeading);
  section.append(
    element(
      "p",
      "organization-review-script-status",
      adopted ? copy.scriptAdopted : copy.scriptOffered,
    ),
  );
  const pre = element("pre", "organization-review-script");
  const code = element("code");
  code.textContent = script.source;
  pre.append(code);
  section.append(pre);
  return section;
};

export const createOrganizationReviewView = (options: {
  locale: Locale;
  intro?: boolean;
}): OrganizationReviewView => {
  const root = element("div", "organization-review");
  let locale = options.locale;
  let lastInput: ReviewShowInput | null = null;

  const render = (): void => {
    if (lastInput === null) {
      root.replaceChildren();
      return;
    }
    const input = lastInput;
    const doc = input.document;
    const copy = organizationCopy(locale);
    const sections: HTMLElement[] = [];

    const settings = doc.settings ? settingRows(locale, doc.settings) : [];
    if (settings.length > 0) {
      const section = group("settings", copy.settingsHeading);
      section.append(list(settings));
      sections.push(section);
    }

    const tagRules = doc.tagRules ?? [];
    if (tagRules.length > 0) {
      const section = group("tagRules", copy.tagRulesHeading);
      section.append(list(tagRuleRows(locale, tagRules)));
      sections.push(section);
    }

    const providers = doc.providers ?? [];
    if (providers.length > 0) {
      const section = group("providers", copy.providersHeading);
      section.append(list(providerRows(locale, providers)));
      sections.push(section);
    }

    const script = scriptGroup(locale, input);
    if (script) sections.push(script);

    if (sections.length === 0) {
      root.replaceChildren();
      return;
    }
    root.replaceChildren(
      ...(options.intro === false
        ? []
        : [element("p", "organization-review-intro", copy.reviewIntro)]),
      ...sections,
    );
  };

  return {
    element: root,
    setLocale(next: Locale): void {
      locale = next;
      if (lastInput !== null) render();
    },
    show(input): void {
      lastInput = input;
      render();
    },
    clear(): void {
      lastInput = null;
      root.replaceChildren();
    },
  };
};
