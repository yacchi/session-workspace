import type { Locale } from "../domain/locale";
import type { OrganizationSettingKey } from "../domain/organization-document";
import type { SettingsIniProblem } from "../domain/settings-ini";
import { MAX_TAG_RULES, type UiSettings } from "../domain/ui-settings";
import type { SettingsIniPullOutcome } from "./manual-settings-refresh";
import { providerCopy } from "./provider-ui";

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
}

const PANEL_ITEMS: { readonly [P in SettingsIniPanel]: PanelItems } = {
  appearance: {
    settings: ["theme", "locale", "renewalNoticeSeconds"],
  },
  session: {
    settings: [
      "lifecycleAutomationEnabled",
      "renewBeforeMinutes",
      "sameAccountSwitching",
      "sameAccountEntry",
    ],
  },
  providers: {
    settings: ["autoRefreshIntervalMinutes", "detectOpenPortals"],
  },
  tags: {
    settings: ["preferTagColor"],
  },
  manual: {
    settings: [],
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
  readonly status: HTMLElement;
}

const buildNote = (panel: SettingsIniPanel): Note => {
  const root = document.createElement("div");
  root.id = `settings-ini-${panel}`;
  root.className = "settings-ini-note";
  const status = document.createElement("p");
  status.id = `settings-ini-${panel}-status`;
  status.setAttribute("aria-live", "polite");
  root.append(status);
  return { root, status };
};

const problemWhere = (problem: SettingsIniProblem): string =>
  problem.key === null
    ? `[${problem.section}]`
    : `[${problem.section}] ${problem.key}`;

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
  const sources = new Map<SettingsIniPanel, Source>();

  const notes: { readonly [P in SettingsIniPanel]: Note } = {
    appearance: buildNote("appearance"),
    session: buildNote("session"),
    providers: buildNote("providers"),
    tags: buildNote("tags"),
    manual: buildNote("manual"),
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
    for (const panel of PANELS) renderStatus(panel);
  };

  renderAll();

  return {
    element: (panel) => notes[panel].root,
    setLocale: (next) => {
      locale = next;
      renderAll();
    },
    showPull: (outcome) => {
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
