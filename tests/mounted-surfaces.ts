import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { createAppearanceSettingsSection } from "../src/application/appearance-settings-section";
import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { createEffectiveConfigurationSection } from "../src/application/effective-configuration-section";
import { createSessionSettingsSection } from "../src/application/session-settings-section";
import { createTagsSettingsSection } from "../src/application/tags-settings-section";
import {
  createOptionsSectionShell,
  type OptionsSectionLabels,
} from "../src/application/options-section-shell";
import { createPopupStatusLine } from "../src/application/popup-status-line";
import { createProviderListSection } from "../src/application/provider-list-section";
import {
  createProviderDiagnosticsSection,
  createProviderStatusPanel,
} from "../src/application/provider-status-panel";
import { createStorageModePanel } from "../src/application/storage-mode-panel";
import { createScriptPreviewPanel } from "../src/application/script-preview-panel";
import { providerCopy } from "../src/application/provider-ui";
import { organizationCopy } from "../src/application/organization-copy";
import type { Locale } from "../src/domain/locale";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  DEFAULT_UI_SETTINGS,
} from "../src/domain/ui-settings";
import { EMPTY_SCRIPT_CACHE_STATUS } from "../src/application/cached-source-script";
import type { FakeElement } from "./fake-dom";

// Every component the two pages mount, built for real.
//
// Invariants that span the whole page — no two controls sharing an id, no
// vocabulary rendered untranslated — used to be checked by running regular
// expressions over the TypeScript. That reads the SHAPE of the implementation
// rather than its result: it passes on code that never runs, misses every id
// built from a template, and breaks the moment a variable is renamed. Six such
// assertions failed on a refactor that changed no behaviour at all, which is
// what this file exists to stop.
//
// Building the components is not a perfect stand-in for the page — the two
// entry scripts also create elements of their own — but it is a real tree,
// produced by the code that will produce the real one, and every id in it is
// there for the same reason it will be there in the browser.

export interface MountedSurface {
  name: string;
  element: FakeElement;
}

// The labels the options page hands its shell. Shared so that adding a section
// is one edit here rather than one per test that mounts a shell — several of
// them were spelling the whole record out, and every one of those had to be
// found by the compiler when "General" became three sections.
export const optionsSectionLabels = (
  locale: Locale = "en",
): OptionsSectionLabels => {
  const text = providerCopy(locale);
  return {
    menu: text.optionsMenu,
    proposalMark: text.optionsProposalMark,
    sections: {
      appearance: text.sectionAppearance,
      session: text.sectionSession,
      providers: text.sectionProvider,
      manual: text.sectionManual,
      script: text.sectionScript,
      assistant: text.sectionAssistant,
      effective: text.sectionEffective,
      tags: text.sectionTags,
      storage: text.sectionStorage,
      organization: organizationCopy(locale).title,
      diagnostics: text.diagnosticsTitle,
    },
  };
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

// The components the OPTIONS page mounts, in the order it mounts them.
export const mountOptionsSurfaces = (
  locale: Locale = "en",
): MountedSurface[] => {
  const noop = (): void => undefined;
  return [
    {
      name: "options section shell",
      element: asFake(
        createOptionsSectionShell({
          // The shell is handed its labels by the page that mounts it, so the
          // harness hands it the same ones the page does — otherwise this
          // component would look as though it does not localize when in fact
          // only the harness did not.
          labels: optionsSectionLabels(locale),
          onSelect: noop,
        }).element,
      ),
    },
    {
      name: "appearance settings",
      element: asFake(
        createAppearanceSettingsSection({
          locale,
          theme: DEFAULT_UI_SETTINGS.theme,
          onThemeChange: noop,
          onLocaleChange: noop,
        }).element,
      ),
    },
    {
      name: "session settings",
      element: asFake(
        createSessionSettingsSection({
          locale,
          renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
          lifecycleAutomationEnabled: true,
          sameAccountSwitching: true,
          sameAccountEntry: "ask",
          onLifecycleAutomationChange: noop,
          onSameAccountSwitchingChange: noop,
          onSameAccountEntryChange: noop,
          onRenewBeforeMinutesChange: () => undefined,
        }).element,
      ),
    },
    {
      name: "console settings",
      element: asFake(
        createConsoleSettingsSection({
          locale,
          consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
          renewalNoticeSeconds: 8,
          onConsoleEnhancementsChange: noop,
          onRenewalNoticeSecondsChange: noop,
        }).element,
      ),
    },
    {
      name: "tags settings",
      element: asFake(
        createTagsSettingsSection({
          locale,
          rules: DEFAULT_UI_SETTINGS.tagRules,
          preferTagColor: DEFAULT_UI_SETTINGS.preferTagColor,
          loadTags: async () => [],
          onRulesChange: noop,
          onPreferTagColorChange: noop,
        }).element,
      ),
    },
    {
      name: "provider list",
      element: asFake(
        createProviderListSection({ locale, onSave: async () => null }).element,
      ),
    },
    {
      name: "provider status panel",
      element: asFake(createProviderStatusPanel({ locale }).element),
    },
    {
      name: "script preview",
      element: asFake(
        createScriptPreviewPanel({
          locale,
          sourceLabel: (id) => id,
          run: async () => ({ result: { ok: false, code: "TEST" } }) as never,
        }).element,
      ),
    },
    {
      name: "effective configuration",
      element: asFake(
        createEffectiveConfigurationSection({
          locale,
          sourceLabel: (id) => id,
          load: async () => null,
        }).element,
      ),
    },
    {
      name: "storage mode",
      element: asFake(
        createStorageModePanel({
          locale,
          loadBudget: async () => null as never,
          onSwitch: async () => null as never,
          loadScriptCache: async () => EMPTY_SCRIPT_CACHE_STATUS,
        }).element,
      ),
    },
    {
      name: "provider diagnostics",
      element: asFake(createProviderDiagnosticsSection({ locale }).element),
    },
  ];
};

// The one component the POPUP mounts. Its own script creates the rest, and the
// ids it must not collide with are the ones above.
export const mountPopupSurfaces = (locale: Locale = "en"): MountedSurface[] => [
  {
    name: "popup status line",
    element: asFake(
      createPopupStatusLine({
        document,
        locale: () => locale,
      }).element,
    ),
  },
];

// Every id in a rendered tree, with the element that carries it, so a collision
// can be reported as "these two" rather than as a bare count mismatch.
export const idsOf = (
  element: FakeElement,
  into: Map<string, string[]> = new Map(),
  surface = "",
): Map<string, string[]> => {
  if (element.id)
    into.set(element.id, [...(into.get(element.id) ?? []), surface]);
  for (const child of element.children) idsOf(child, into, surface);
  return into;
};

export const idsOfSurfaces = (
  surfaces: readonly MountedSurface[],
): Map<string, string[]> => {
  const into = new Map<string, string[]>();
  for (const surface of surfaces) idsOf(surface.element, into, surface.name);
  return into;
};
