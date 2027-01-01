import type { WorkflowGraph } from "./configuration";
import {
  buildEffectiveConfiguration,
  type EffectiveContribution,
  type EffectiveProfile,
} from "./effective-configuration";
import { applyOrganizationDocument } from "./organization-apply";
import {
  organizationProviderEntry,
  type OrganizationDocument,
} from "./organization-document";
import { sameValue } from "./organization-merge";
import type { OrganizationLedger } from "./organization-record";
import {
  enabledProviderEntries,
  providerEntryTarget,
  type ProviderIntegrationSettings,
} from "./provider-integration";
import { applyTagRules } from "./tag-rules";
import type { TagListing, TagRule, UiSettings } from "./ui-settings";

export interface OrganizationPreviewInput {
  ui: UiSettings;
  providers: ProviderIntegrationSettings;
  ledger: OrganizationLedger;
  graph: WorkflowGraph | null;
  contributions: readonly EffectiveContribution[];
}

export interface PreviewChange<T> {
  before: T;
  after: T;
}

export interface PreviewRole {
  profileName: string;
  displayName: string | null;
  color: PreviewChange<string | null> | null;
  listed: PreviewChange<TagListing> | null;
  priority: PreviewChange<number | null> | null;
}

export interface OrganizationPreview {
  changed: PreviewRole[];
  unchanged: number;
  removed: number;
  unknownProviders: string[];
  keepsOwnValues: boolean;
  overLimit: number;
}

const changeOf = <T>(before: T, after: T): PreviewChange<T> | null =>
  before === after ? null : { before, after };

const listingOf = (
  profile: EffectiveProfile,
  rules: readonly TagRule[],
): TagListing =>
  rules.some(
    (rule) => rule.listed === "search" && profile.tags.includes(rule.tag),
  )
    ? "search"
    : "always";

export const previewOrganizationDocument = (
  input: OrganizationPreviewInput,
  document: OrganizationDocument,
): OrganizationPreview => {
  const { ui, providers, ledger, graph, contributions } =
    structuredClone(input);
  const applied = applyOrganizationDocument({
    ui,
    providers,
    ledger,
    document,
  });
  const nextUi: UiSettings = { ...ui, ...applied.uiPatch };
  const rolesWith = (settings: UiSettings): EffectiveProfile[] =>
    buildEffectiveConfiguration({
      graph: graph && applyTagRules(graph, settings),
      contributions,
    }).profiles.filter(
      (profile) => profile.usable && profile.role === "switchable",
    );

  const kept = new Set(
    enabledProviderEntries(applied.providers ?? providers).map(({ id }) => id),
  );
  const dropped = new Set(
    enabledProviderEntries(providers)
      .map(({ id }) => id)
      .filter((id) => !kept.has(id)),
  );
  const isDropped = ({ origin }: EffectiveProfile): boolean =>
    origin.sourceIds.length > 0 &&
    origin.sourceIds.every((id) => dropped.has(id));

  const before = rolesWith(ui);
  const after = new Map(
    rolesWith(nextUi).map((profile) => [profile.profileName, profile]),
  );
  const changed: PreviewRole[] = [];
  let removed = 0;
  for (const now of before) {
    const next = after.get(now.profileName);
    if (next === undefined || isDropped(now)) {
      removed += 1;
      continue;
    }
    const role: PreviewRole = {
      profileName: now.profileName,
      displayName: now.displayName,
      color: changeOf(now.color, next.color),
      listed: changeOf(
        listingOf(now, ui.tagRules),
        listingOf(next, nextUi.tagRules),
      ),
      priority: changeOf(now.priority, next.priority),
    };
    if (role.color || role.listed || role.priority) changed.push(role);
  }

  const readSources = new Set(contributions.map(({ sourceId }) => sourceId));
  const knownTargets = new Set(
    enabledProviderEntries(providers)
      .filter(({ id }) => readSources.has(id))
      .map(providerEntryTarget),
  );
  const overLimit = applied.skipped.filter((item) =>
    item.startsWith("tagRule:"),
  );
  const preferTagColor = document.settings?.preferTagColor;
  return {
    changed,
    unchanged: before.length - changed.length - removed,
    removed,
    unknownProviders: (document.providers ?? [])
      .filter(
        (provider) =>
          !knownTargets.has(
            providerEntryTarget(organizationProviderEntry(provider)),
          ),
      )
      .map(({ name }) => name),
    keepsOwnValues:
      (preferTagColor !== undefined &&
        preferTagColor.value !== nextUi.preferTagColor) ||
      (document.tagRules ?? []).some(
        (rule) =>
          !overLimit.includes(`tagRule:${rule.tag}`) &&
          !nextUi.tagRules.some((own) =>
            sameValue({ ...own, strength: rule.strength }, rule),
          ),
      ),
    overLimit: overLimit.length,
  };
};
