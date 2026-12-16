import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "../domain/console-enhancements";
import type { Locale } from "../domain/locale";
import type { OrganizationSettingKey } from "../domain/organization-document";
import type {
  SettingsIniLinks,
  SettingsIniProblem,
} from "../domain/settings-ini";
import { MAX_TAG_RULES, type UiSettings } from "../domain/ui-settings";
import type { SettingsIniPullOutcome } from "./manual-settings-refresh";
import { providerCopy } from "./provider-ui";
import { consoleEnhancementLabel, settingLabel } from "./setting-item-text";

export type SettingsIniPanel =
  | "appearance"
  | "session"
  | "providers"
  | "tags"
  | "manual";

export interface SettingsIniChangeFailure {
  kind: "refused" | "ini-failed";
  section: string;
}

export interface SettingsIniNotes {
  element(panel: SettingsIniPanel): HTMLElement;
  setLocale(locale: Locale): void;
  showPull(outcome: SettingsIniPullOutcome): void;
  showChange(
    patch: Partial<UiSettings>,
    failure: SettingsIniChangeFailure | null,
  ): void;
}

interface PanelItems {
  readonly settings: readonly OrganizationSettingKey[];
  readonly consoleEnhancements: readonly ConsoleEnhancement[];
  readonly tagRules: boolean;
}

const PANEL_ITEMS: { readonly [P in SettingsIniPanel]: PanelItems } = {
  appearance: {
    settings: ["theme", "locale", "renewalNoticeSeconds"],
    consoleEnhancements: CONSOLE_ENHANCEMENTS,
    tagRules: false,
  },
  session: {
    settings: [
      "lifecycleAutomationEnabled",
      "renewBeforeMinutes",
      "sameAccountSwitching",
      "sameAccountEntry",
    ],
    consoleEnhancements: [],
    tagRules: false,
  },
  providers: {
    settings: ["autoRefreshIntervalMinutes"],
    consoleEnhancements: [],
    tagRules: false,
  },
  tags: {
    settings: [],
    consoleEnhancements: [],
    tagRules: true,
  },
  manual: {
    settings: [],
    consoleEnhancements: [],
    tagRules: false,
  },
};

const PANELS: readonly SettingsIniPanel[] = [
  "appearance",
  "session",
  "providers",
  "tags",
  "manual",
];

const PANEL_OF_PATCH_KEY: ReadonlyMap<string, SettingsIniPanel> = new Map<
  string,
  SettingsIniPanel
>([
  ...PANELS.flatMap((panel) =>
    PANEL_ITEMS[panel].settings.map((key): [string, SettingsIniPanel] => [
      key,
      panel,
    ]),
  ),
  ["consoleEnhancements", "appearance"],
  ["tagRules", "tags"],
]);

type Source =
  | { readonly kind: "pull"; readonly outcome: SettingsIniPullOutcome }
  | { readonly kind: "change"; readonly failure: SettingsIniChangeFailure };

interface Note {
  readonly root: HTMLElement;
  readonly linked: HTMLElement;
  readonly status: HTMLElement;
}

const buildNote = (panel: SettingsIniPanel): Note => {
  const root = document.createElement("div");
  root.id = `settings-ini-${panel}`;
  root.className = "settings-ini-note";
  const linked = document.createElement("p");
  linked.id = `settings-ini-${panel}-linked`;
  linked.className = "field-help";
  const status = document.createElement("p");
  status.id = `settings-ini-${panel}-status`;
  status.setAttribute("aria-live", "polite");
  root.append(linked, status);
  return { root, linked, status };
};

const listOf = (locale: Locale, items: readonly string[]): string =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format([...items]);

const problemWhere = (problem: SettingsIniProblem): string =>
  problem.key === null
    ? `[${problem.section}]`
    : `[${problem.section}] ${problem.key}`;

const linkedLine = (
  panel: SettingsIniPanel,
  locale: Locale,
  links: SettingsIniLinks | null,
): string => {
  if (links === null) return "";
  const copy = providerCopy(locale);
  const items = PANEL_ITEMS[panel];
  if (items.tagRules) {
    if (links.tags.length === 0) return "";
    return copy.iniTagRulesLinked(listOf(locale, links.tags));
  }
  const labels = [
    ...items.settings
      .filter((key) => links.settings.includes(key))
      .map((key) => settingLabel(locale, key)),
    ...items.consoleEnhancements
      .filter((name) => links.consoleEnhancements.includes(name))
      .map((name) => consoleEnhancementLabel(locale, name)),
  ];
  if (labels.length === 0) return "";
  return copy.iniSettingsLinked(listOf(locale, labels));
};

const pullStatus = (
  locale: Locale,
  outcome: SettingsIniPullOutcome,
): { text: string; alert: boolean } => {
  const copy = providerCopy(locale);
  const parts: string[] = [];
  if (outcome.failed) parts.push(copy.failure);
  if (outcome.updated > 0) parts.push(copy.iniSettingsUpdated(outcome.updated));
  if (outcome.full > 0)
    parts.push(copy.iniTagRulesFull(outcome.full, MAX_TAG_RULES));
  for (const problem of outcome.problems)
    parts.push(copy.iniSettingsProblem(problemWhere(problem)));
  return {
    text: parts.join(" "),
    alert: outcome.failed || outcome.full > 0 || outcome.problems.length > 0,
  };
};

const changeStatus = (
  locale: Locale,
  failure: SettingsIniChangeFailure,
): { text: string; alert: boolean } => {
  const copy = providerCopy(locale);
  return failure.kind === "refused"
    ? { text: copy.iniSettingsWriteBackRefused(failure.section), alert: true }
    : { text: copy.iniSettingsWriteBackFailed(failure.section), alert: true };
};

export const createSettingsIniNotes = (options: {
  locale: Locale;
}): SettingsIniNotes => {
  let locale = options.locale;
  let links: SettingsIniLinks | null = null;
  const sources = new Map<SettingsIniPanel, Source>();

  const notes: { readonly [P in SettingsIniPanel]: Note } = {
    appearance: buildNote("appearance"),
    session: buildNote("session"),
    providers: buildNote("providers"),
    tags: buildNote("tags"),
    manual: buildNote("manual"),
  };

  const renderLinked = (panel: SettingsIniPanel): void => {
    const text = linkedLine(panel, locale, links);
    notes[panel].linked.textContent = text;
    notes[panel].linked.hidden = text === "";
  };

  const renderStatus = (panel: SettingsIniPanel): void => {
    const { status } = notes[panel];
    const source = sources.get(panel);
    const view =
      source === undefined
        ? { text: "", alert: false }
        : source.kind === "pull"
          ? pullStatus(locale, source.outcome)
          : changeStatus(locale, source.failure);
    status.textContent = view.text;
    if (view.text === "") status.removeAttribute("role");
    else status.setAttribute("role", view.alert ? "alert" : "status");
  };

  const renderAll = (): void => {
    for (const panel of PANELS) {
      renderLinked(panel);
      renderStatus(panel);
    }
  };

  renderAll();

  return {
    element: (panel) => notes[panel].root,
    setLocale: (next) => {
      locale = next;
      renderAll();
    },
    showPull: (outcome) => {
      links = outcome.links;
      for (const panel of PANELS) renderLinked(panel);
      sources.set("manual", { kind: "pull", outcome });
      renderStatus("manual");
    },
    showChange: (patch, failure) => {
      const panels = new Set<SettingsIniPanel>();
      for (const key of Object.keys(patch)) {
        const panel = PANEL_OF_PATCH_KEY.get(key);
        if (panel !== undefined) panels.add(panel);
      }
      for (const panel of panels) {
        if (failure === null) sources.delete(panel);
        else sources.set(panel, { kind: "change", failure });
        renderStatus(panel);
      }
    },
  };
};
