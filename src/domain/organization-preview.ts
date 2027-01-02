import type { WorkflowGraph } from "./configuration";
import {
  buildEffectiveConfiguration,
  type EffectiveContribution,
  type EffectiveProfile,
} from "./effective-configuration";
import {
  organizationProviderEntry,
  type OrganizationDocument,
} from "./organization-document";
import {
  enabledProviderEntries,
  providerEntryTarget,
  type ProviderIntegrationSettings,
} from "./provider-integration";
import { ROLE_STRENGTH_TAG_RULES, withDefaultMatch } from "./default-tag-rules";
import { applyTagRules } from "./tag-rules";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  type TagListing,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

export interface OrganizationPreviewInput {
  ui: UiSettings;
  providers: ProviderIntegrationSettings;
  graph: WorkflowGraph | null;
  contributions: readonly EffectiveContribution[];
}

export interface PreviewChange<T> {
  before: T;
  after: T;
}

export interface PreviewTagChange {
  gained: string[];
  lost: string[];
}

export interface PreviewRole {
  profileName: string;
  displayName: string | null;
  color: PreviewChange<string | null> | null;
  listed: PreviewChange<TagListing> | null;
  priority: PreviewChange<number | null> | null;
  attachedTags: PreviewTagChange | null;
}

export interface OrganizationPreview {
  changed: PreviewRole[];
  unchanged: number;
  unknownProviders: string[];
  renamedProviders: string[];
}

const changeOf = <T>(before: T, after: T): PreviewChange<T> | null =>
  before === after ? null : { before, after };

const draftWithDefaults = (draft: readonly TagRule[]): TagRule[] =>
  [
    ...draft.map(withDefaultMatch),
    ...ROLE_STRENGTH_TAG_RULES.filter(
      (rule) => !draft.some((own) => own.tag === rule.tag),
    ),
  ].slice(0, MAX_TAG_RULES);

const attachedTagsOf = (
  now: EffectiveProfile,
  next: EffectiveProfile,
): PreviewTagChange | null => {
  const gained = next.tags.filter((tag) => !now.tags.includes(tag));
  const lost = now.tags.filter((tag) => !next.tags.includes(tag));
  return gained.length > 0 || lost.length > 0 ? { gained, lost } : null;
};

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
  const { ui, providers, graph, contributions } = input;
  const nextUi: UiSettings = {
    ...ui,
    tagRules: draftWithDefaults(document.tagRules ?? []),
    preferTagColor:
      document.settings?.preferTagColor?.value ??
      DEFAULT_UI_SETTINGS.preferTagColor,
  };
  const rolesWith = (settings: UiSettings): EffectiveProfile[] =>
    buildEffectiveConfiguration({
      graph: graph && applyTagRules(graph, settings),
      contributions,
    }).profiles.filter(
      (profile) => profile.usable && profile.role === "switchable",
    );

  const before = rolesWith(ui);
  const after = new Map(
    rolesWith(nextUi).map((profile) => [profile.profileName, profile]),
  );
  const changed: PreviewRole[] = [];
  for (const now of before) {
    const next = after.get(now.profileName);
    if (next === undefined) continue;
    const role: PreviewRole = {
      profileName: now.profileName,
      displayName: now.displayName,
      color: changeOf(now.color, next.color),
      listed: changeOf(
        listingOf(now, ui.tagRules),
        listingOf(next, nextUi.tagRules),
      ),
      priority: changeOf(now.priority, next.priority),
      attachedTags: attachedTagsOf(now, next),
    };
    if (role.color || role.listed || role.priority || role.attachedTags)
      changed.push(role);
  }

  const readSources = new Set(contributions.map(({ sourceId }) => sourceId));
  const knownNames = new Map(
    enabledProviderEntries(providers)
      .filter(({ id }) => readSources.has(id))
      .map((entry) => [providerEntryTarget(entry), entry.name]),
  );
  const unknownProviders: string[] = [];
  const renamedProviders: string[] = [];
  for (const provider of document.providers ?? []) {
    const known = knownNames.get(
      providerEntryTarget(organizationProviderEntry(provider)),
    );
    if (known === undefined) unknownProviders.push(provider.name);
    else if (known !== provider.name) renamedProviders.push(provider.name);
  }
  return {
    changed,
    unchanged: before.length - changed.length,
    unknownProviders,
    renamedProviders,
  };
};
