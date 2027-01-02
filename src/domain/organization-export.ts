import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
} from "./console-enhancements";
import { identityCenterMethodOf } from "./identity-center-authorization";
import {
  ORGANIZATION_DOCUMENT_VERSION,
  ORGANIZATION_PROVIDER_ID_PREFIX,
  ORGANIZATION_SETTING_KEYS,
  validateOrganizationDocument,
  type OrganizationDocument,
  type OrganizationProvider,
  type OrganizationSettings,
  type OrganizationTagRule,
} from "./organization-document";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "./provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

const ORGANIZATION_EXPORT_PARTS = [
  "settings",
  "tagRules",
  "providers",
] as const;
export type OrganizationExportPart = (typeof ORGANIZATION_EXPORT_PARTS)[number];

export interface OrganizationExport {
  content: Required<Pick<OrganizationDocument, OrganizationExportPart>>;
  leftOutProviders: number;
}

const exportedSettings = (ui: UiSettings): OrganizationSettings => {
  const enhancements = CONSOLE_ENHANCEMENTS.filter(
    (name) =>
      ui.consoleEnhancements[name] !== DEFAULT_CONSOLE_ENHANCEMENTS[name],
  ).map((name) => [
    name,
    { strength: "recommended", value: ui.consoleEnhancements[name] },
  ]);
  return {
    ...Object.fromEntries(
      ORGANIZATION_SETTING_KEYS.filter(
        (key) => ui[key] !== DEFAULT_UI_SETTINGS[key],
      ).map((key) => [key, { strength: "recommended", value: ui[key] }]),
    ),
    ...(enhancements.length === 0
      ? {}
      : { consoleEnhancements: Object.fromEntries(enhancements) }),
  };
};

const exportedTagRule = (rule: TagRule): OrganizationTagRule => ({
  tag: rule.tag,
  listed: rule.listed,
  ...(rule.color === undefined ? {} : { color: rule.color }),
  ...(rule.priority === undefined ? {} : { priority: rule.priority }),
  ...(rule.match === undefined ? {} : { match: rule.match }),
  strength: "recommended",
});

const exportedProvider = (
  entry: ProviderEntry,
  id: string,
): OrganizationProvider | null => {
  if (entry.kind !== "s3" || !entry.enabled) return null;
  const { awsDeployment, fetchIdentity } = entry;
  const provider: OrganizationProvider = {
    id,
    strength: "recommended",
    kind: "s3",
    name: entry.name,
    sources: [...entry.sources],
    region: entry.region,
    bucket: entry.bucket,
    key: entry.key,
    awsDeployment: {
      kind: awsDeployment.kind,
      startUrl: awsDeployment.startUrl,
      oidcRegion: awsDeployment.oidcRegion,
      method: identityCenterMethodOf(awsDeployment),
    },
    fetchIdentity:
      fetchIdentity === null
        ? null
        : {
            accountId: fetchIdentity.accountId,
            rolePatterns: [...fetchIdentity.rolePatterns],
          },
  };
  return validateOrganizationDocument({
    version: ORGANIZATION_DOCUMENT_VERSION,
    providers: [provider],
  })
    ? provider
    : null;
};

const exportedProviders = (
  entries: readonly ProviderEntry[],
): OrganizationProvider[] => {
  const providers: OrganizationProvider[] = [];
  for (const [index, entry] of entries.entries()) {
    const own = entry.id.startsWith(ORGANIZATION_PROVIDER_ID_PREFIX)
      ? entry.id.slice(ORGANIZATION_PROVIDER_ID_PREFIX.length)
      : entry.id;
    for (const id of [own, `provider-${index + 1}`]) {
      if (providers.some((provider) => provider.id === id)) continue;
      const provider = exportedProvider(entry, id);
      if (provider === null) continue;
      providers.push(provider);
      break;
    }
  }
  return providers;
};

export const exportOrganizationSettings = (
  ui: UiSettings,
  { providers }: ProviderIntegrationSettings,
): OrganizationExport => {
  const exported = exportedProviders(providers);
  return structuredClone({
    content: {
      settings: exportedSettings(ui),
      tagRules: ui.tagRules.map(exportedTagRule),
      providers: exported,
    },
    leftOutProviders: providers.length - exported.length,
  });
};

export const exportedDocument = (
  { content }: OrganizationExport,
  includes: (part: OrganizationExportPart) => boolean,
): OrganizationDocument => ({
  version: ORGANIZATION_DOCUMENT_VERSION,
  ...Object.fromEntries(
    ORGANIZATION_EXPORT_PARTS.filter(includes).map((part) => [
      part,
      content[part],
    ]),
  ),
});
