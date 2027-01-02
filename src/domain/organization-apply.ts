import { defaultMatchOf } from "./default-tag-rules";
import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
  type ConsoleEnhancements,
} from "./console-enhancements";
import {
  ORGANIZATION_PROVIDER_ID_PREFIX,
  ORGANIZATION_SETTING_KEYS,
  organizationProviderEntry,
  type OrganizationDocument,
  type OrganizationSettingKey,
  type OrganizationValue,
} from "./organization-document";
import {
  mergeOrganizationList,
  mergeOrganizationValue,
  sameValue,
  type AdminItem,
} from "./organization-merge";
import type { OrganizationLedger } from "./organization-record";
import {
  MAX_PROVIDER_ENTRIES,
  providerEntryTarget,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";
import { isEmittableIniName } from "./ini";
import { isAutomaticPortalName } from "./portal-tab-session";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

export interface OrganizationApplyInput {
  ui: UiSettings;
  providers: ProviderIntegrationSettings;
  document: OrganizationDocument;
  ledger: OrganizationLedger;
  setupProviderId?: string | null;
}

export interface OrganizationApplyResult {
  uiPatch: Partial<UiSettings>;
  providers: ProviderIntegrationSettings | null;
  ledger: OrganizationLedger;
  skipped: string[];
}

const applySetting = <K extends OrganizationSettingKey>(
  key: K,
  input: OrganizationApplyInput,
): {
  changed: boolean;
  value: UiSettings[K];
  applied: UiSettings[K] | undefined;
} => {
  const { ui, document, ledger } = input;
  const { value, applied } = mergeOrganizationValue<UiSettings[K]>({
    current: ui[key],
    admin: document.settings?.[key] as
      | OrganizationValue<UiSettings[K]>
      | undefined,
    applied: ledger.settings[key] as UiSettings[K] | undefined,
    initial: DEFAULT_UI_SETTINGS[key],
  });
  return { changed: !sameValue(value, ui[key]), value, applied };
};

const applyConsoleEnhancements = (
  input: OrganizationApplyInput,
): {
  changed: boolean;
  value: ConsoleEnhancements;
  applied: Partial<Record<ConsoleEnhancement, boolean>>;
} => {
  const { ui, document, ledger } = input;
  const value = {} as Record<ConsoleEnhancement, boolean>;
  const applied: Partial<Record<ConsoleEnhancement, boolean>> = {};
  let changed = false;
  for (const name of CONSOLE_ENHANCEMENTS) {
    const merged = mergeOrganizationValue<boolean>({
      current: ui.consoleEnhancements[name],
      admin: document.settings?.consoleEnhancements?.[name],
      applied: ledger.consoleEnhancements[name],
      initial: DEFAULT_CONSOLE_ENHANCEMENTS[name],
    });
    value[name] = merged.value;
    if (merged.value !== ui.consoleEnhancements[name]) changed = true;
    if (merged.applied !== undefined) applied[name] = merged.applied;
  }
  return { changed, value, applied };
};

const providerAdmission = (
  input: OrganizationApplyInput,
): {
  adminItems: AdminItem<ProviderEntry>[];
  duplicateSkipped: string[];
} => {
  const userTargets = new Set(
    input.providers.providers
      .filter((entry) => !entry.id.startsWith(ORGANIZATION_PROVIDER_ID_PREFIX))
      .map(providerEntryTarget),
  );
  const adminItems: AdminItem<ProviderEntry>[] = [];
  const duplicateSkipped: string[] = [];
  for (const provider of input.document.providers ?? []) {
    const entry = organizationProviderEntry(provider);
    if (userTargets.has(providerEntryTarget(entry))) {
      duplicateSkipped.push(`provider:${provider.id}`);
      continue;
    }
    adminItems.push({
      key: entry.id,
      strength: provider.strength,
      item: entry,
    });
  }
  return { adminItems, duplicateSkipped };
};

const withDocumentName = (
  input: OrganizationApplyInput,
): readonly ProviderEntry[] => {
  const { providers } = input.providers;
  const setup = providers.find((entry) => entry.id === input.setupProviderId);
  if (
    setup === undefined ||
    setup.kind !== "s3" ||
    !isAutomaticPortalName(setup.name, setup.awsDeployment.startUrl)
  )
    return providers;
  const target = providerEntryTarget(setup);
  const named = (input.document.providers ?? []).find(
    (provider) =>
      providerEntryTarget(organizationProviderEntry(provider)) === target,
  );
  if (
    named === undefined ||
    !isEmittableIniName(named.name) ||
    providers.some(
      (entry) =>
        entry !== setup &&
        (entry.name === named.name ||
          (entry.kind === "s3" && entry.derivedFrom === named.name)),
    )
  )
    return providers;
  return providers.map((entry) =>
    entry === setup ? { ...setup, name: named.name } : entry,
  );
};

export const applyOrganizationDocument = (
  input: OrganizationApplyInput,
): OrganizationApplyResult => {
  const { ui, providers, document, ledger } = input;
  const uiPatch: Record<string, unknown> = {};
  const settings: Partial<Record<OrganizationSettingKey, unknown>> = {};

  for (const key of ORGANIZATION_SETTING_KEYS) {
    const step = applySetting(key, input);
    if (step.changed) uiPatch[key] = step.value;
    if (step.applied !== undefined) settings[key] = step.applied;
  }

  const enhancements = applyConsoleEnhancements(input);
  if (enhancements.changed) uiPatch.consoleEnhancements = enhancements.value;

  const documentRules = document.tagRules ?? [];
  const ownMatch = (tag: string): string | undefined =>
    ui.tagRules.find((own) => own.tag === tag)?.match;
  const keepingMatch = <T extends TagRule>(rule: T): T => {
    const match = ownMatch(rule.tag);
    return rule.match !== undefined || match === undefined
      ? rule
      : { ...rule, match };
  };
  const dropped = (rule: TagRule): boolean => {
    const before = Object.hasOwn(ledger.tagRules, rule.tag)
      ? ledger.tagRules[rule.tag].match
      : undefined;
    return before !== undefined && before === ownMatch(rule.tag);
  };
  const tagMerge = mergeOrganizationList<TagRule>({
    current: ui.tagRules,
    admin: documentRules.map(({ strength, ...rule }) => ({
      key: rule.tag,
      strength,
      item: dropped(rule) ? rule : keepingMatch(rule),
    })),
    applied: Object.fromEntries(
      Object.entries(ledger.tagRules).map(([tag, rule]) => [
        tag,
        ownMatch(tag) === defaultMatchOf(tag) ? keepingMatch(rule) : rule,
      ]),
    ),
    keyOf: (rule) => rule.tag,
    capacity: MAX_TAG_RULES,
    newBeforeOwn: true,
  });
  if (!sameValue(tagMerge.items, ui.tagRules))
    uiPatch.tagRules = tagMerge.items;

  const admission = providerAdmission(input);
  const providerMerge = mergeOrganizationList<ProviderEntry>({
    current: withDocumentName(input),
    admin: admission.adminItems,
    applied: ledger.providers,
    keyOf: (entry) => entry.id,
    capacity: MAX_PROVIDER_ENTRIES,
  });

  return {
    uiPatch: uiPatch as Partial<UiSettings>,
    providers: sameValue(providerMerge.items, providers.providers)
      ? null
      : {
          schemaVersion: providers.schemaVersion,
          providers: providerMerge.items,
        },
    ledger: {
      settings,
      consoleEnhancements: enhancements.applied,
      tagRules: Object.fromEntries(
        Object.entries(tagMerge.applied).map(([tag, rule]) => {
          const source =
            documentRules.find((own) => own.tag === tag && !dropped(own)) ??
            null;
          if (source === null || source.match !== undefined) return [tag, rule];
          const own = { ...rule };
          delete own.match;
          return [tag, own];
        }),
      ),
      providers: providerMerge.applied,
    },
    skipped: [
      ...tagMerge.skipped.map((key) => `tagRule:${key}`),
      ...admission.duplicateSkipped,
      ...providerMerge.skipped.map(
        (key) =>
          `provider:${key.slice(ORGANIZATION_PROVIDER_ID_PREFIX.length)}`,
      ),
    ],
  };
};
