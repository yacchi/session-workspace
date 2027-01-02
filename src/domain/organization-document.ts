import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "./console-enhancements";
import { hasExactKeys, keysOf, type KeyList } from "./exact-keys";
import {
  MAX_PROVIDER_ENTRIES,
  s3KeyMatchesPatterns,
  validateProviderEntry,
  type ProviderEntry,
  type SelectableProviderSourceKind,
} from "./provider-integration";
import {
  defaultIdentityCenterMethod,
  withIdentityCenterMethod,
  type AwsCredentialDeployment,
  type IdentityCenterMethod,
  type ProviderFetchIdentity,
} from "./identity-center-authorization";
import { s3ObjectKeyOf, type S3ObjectKey } from "./s3-configuration";
import { isBoundedUtf8, MAX_SCRIPT_SOURCE_BYTES, utf8Size } from "./script";
import { isTagMatch } from "./tag-match";
import {
  DEFAULT_UI_SETTINGS,
  validateTagRules,
  validateUiSettings,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

export const ORGANIZATION_DOCUMENT_VERSION = 1;
export const MAX_ORGANIZATION_DOCUMENT_BYTES = 320 * 1024;
export type OrganizationStrength = "fixed" | "recommended";
export interface OrganizationValue<T> {
  strength: OrganizationStrength;
  value: T;
}

export const ORGANIZATION_SETTING_KEYS = [
  "lifecycleAutomationEnabled",
  "locale",
  "theme",
  "sameAccountSwitching",
  "sameAccountEntry",
  "preferTagColor",
  "detectOpenPortals",
  "providerCacheMaxAgeMinutes",
] as const;
export type OrganizationSettingKey = (typeof ORGANIZATION_SETTING_KEYS)[number];
export type OrganizationSettings = {
  [K in OrganizationSettingKey]?: OrganizationValue<UiSettings[K]>;
} & {
  consoleEnhancements?: {
    [N in ConsoleEnhancement]?: OrganizationValue<boolean>;
  };
};

export type OrganizationTagRule = TagRule & { strength: OrganizationStrength };

export const ORGANIZATION_PROVIDER_ID_PREFIX = "s3-org-";
export type OrganizationAwsDeployment = Omit<
  AwsCredentialDeployment,
  "method"
> & { method?: IdentityCenterMethod };
export interface OrganizationProvider {
  id: string;
  strength: OrganizationStrength;
  kind: "s3";
  name: string;
  sources: SelectableProviderSourceKind[];
  region: string;
  bucket: string;
  key: S3ObjectKey;
  awsDeployment: OrganizationAwsDeployment;
  fetchIdentity: ProviderFetchIdentity | null;
}
export interface OrganizationDocument {
  version: 1;
  settings?: OrganizationSettings;
  tagRules?: OrganizationTagRule[];
  providers?: OrganizationProvider[];
  script?: { source: string };
}
export type OrganizationDocumentParse =
  | { ok: true; document: OrganizationDocument }
  | {
      ok: false;
      code: "DOCUMENT_TOO_LARGE" | "DOCUMENT_MALFORMED" | "DOCUMENT_NEWER";
    };

const DOCUMENT_KEYS = keysOf<OrganizationDocument>({
  version: "required",
  settings: "optional",
  tagRules: "optional",
  providers: "optional",
  script: "optional",
});
const SETTINGS_KEYS: KeyList = {
  required: [],
  optional: [...ORGANIZATION_SETTING_KEYS, "consoleEnhancements"],
};
const CONSOLE_ENHANCEMENT_KEYS: KeyList = {
  required: [],
  optional: [...CONSOLE_ENHANCEMENTS],
};
const VALUE_KEYS = keysOf<OrganizationValue<unknown>>({
  strength: "required",
  value: "required",
});
const PROVIDER_KEYS = keysOf<OrganizationProvider>({
  id: "required",
  strength: "required",
  kind: "required",
  name: "required",
  sources: "required",
  region: "required",
  bucket: "required",
  key: "required",
  awsDeployment: "required",
  fetchIdentity: "required",
});
const DEPLOYMENT_KEYS = keysOf<OrganizationAwsDeployment>({
  kind: "required",
  startUrl: "required",
  oidcRegion: "required",
  method: "optional",
});
const SCRIPT_KEYS = keysOf<{ source: string }>({ source: "required" });
export const ORGANIZATION_POLICY_KEYS: readonly string[] = [];
const TAG_RULE_ITEM_KEYS = keysOf<OrganizationTagRule>({
  tag: "required",
  listed: "required",
  color: "optional",
  priority: "optional",
  match: "optional",
  strength: "required",
});
const PROVIDER_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isStrength = (value: unknown): value is OrganizationStrength =>
  value === "fixed" || value === "recommended";

const isOrganizationValue = (
  value: unknown,
): value is OrganizationValue<unknown> =>
  plain(value) && hasExactKeys(value, VALUE_KEYS) && isStrength(value.strength);

const validateSettingItem = (key: string, item: unknown): boolean =>
  isOrganizationValue(item) &&
  validateUiSettings({ ...DEFAULT_UI_SETTINGS, [key]: item.value });

const validateConsoleEnhancementItems = (value: unknown): boolean =>
  plain(value) &&
  hasExactKeys(value, CONSOLE_ENHANCEMENT_KEYS) &&
  Object.values(value).every(
    (item) => isOrganizationValue(item) && typeof item.value === "boolean",
  );

const validateSettings = (value: unknown): value is OrganizationSettings =>
  plain(value) &&
  hasExactKeys(value, SETTINGS_KEYS) &&
  Object.entries(value).every(([key, item]) =>
    key === "consoleEnhancements"
      ? validateConsoleEnhancementItems(item)
      : validateSettingItem(key, item),
  );

const validateTagRuleItems = (value: unknown): value is OrganizationTagRule[] =>
  Array.isArray(value) &&
  value.every((element) => plain(element) && isStrength(element.strength)) &&
  validateTagRules(
    value.map((element: Record<string, unknown>) => {
      const rule: Record<string, unknown> = { ...element };
      delete rule.strength;
      return rule;
    }),
  );

const validateOrganizationDeployment = (
  value: unknown,
): value is OrganizationAwsDeployment =>
  plain(value) &&
  hasExactKeys(value, DEPLOYMENT_KEYS) &&
  (!("method" in value) ||
    value.method === "portal-session" ||
    value.method === "oidc");

const credentialDeployment = (
  deployment: OrganizationAwsDeployment,
): AwsCredentialDeployment => {
  const { method, ...base } = deployment;
  if (method === "oidc") return base;
  if (method === "portal-session") return { ...base, method };
  return withIdentityCenterMethod(
    base,
    defaultIdentityCenterMethod(base.startUrl),
  );
};

export const organizationProviderEntry = (
  provider: OrganizationProvider,
): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: ORGANIZATION_PROVIDER_ID_PREFIX + provider.id,
  name: provider.name,
  kind: "s3",
  enabled: true,
  sources: provider.sources,
  region: provider.region,
  bucket: provider.bucket,
  key: Array.isArray(provider.key) ? s3ObjectKeyOf(provider.key) : provider.key,
  awsDeployment: credentialDeployment(provider.awsDeployment),
  fetchIdentity: provider.fetchIdentity,
  derivedFrom: null,
});

const validateProviderItems = (
  value: unknown,
): value is OrganizationProvider[] => {
  if (!Array.isArray(value) || value.length > MAX_PROVIDER_ENTRIES)
    return false;
  const valid = value.every(
    (element) =>
      plain(element) &&
      hasExactKeys(element, PROVIDER_KEYS) &&
      typeof element.id === "string" &&
      PROVIDER_ID_PATTERN.test(element.id) &&
      isStrength(element.strength) &&
      element.kind === "s3" &&
      validateOrganizationDeployment(element.awsDeployment) &&
      s3KeyMatchesPatterns(element.key, element.fetchIdentity) &&
      validateProviderEntry(
        organizationProviderEntry(element as unknown as OrganizationProvider),
      ),
  );
  return (
    valid &&
    new Set((value as OrganizationProvider[]).map((provider) => provider.id))
      .size === value.length
  );
};

const validateScript = (value: unknown): value is { source: string } =>
  plain(value) &&
  hasExactKeys(value, SCRIPT_KEYS) &&
  isBoundedUtf8(value.source, MAX_SCRIPT_SOURCE_BYTES) &&
  value.source.length > 0;

export const validateOrganizationDocument = (
  value: unknown,
): value is OrganizationDocument =>
  plain(value) &&
  hasExactKeys(value, DOCUMENT_KEYS) &&
  value.version === ORGANIZATION_DOCUMENT_VERSION &&
  (!("settings" in value) || validateSettings(value.settings)) &&
  (!("tagRules" in value) || validateTagRuleItems(value.tagRules)) &&
  (!("providers" in value) || validateProviderItems(value.providers)) &&
  (!("script" in value) || validateScript(value.script));

const MALFORMED: OrganizationDocumentParse = {
  ok: false,
  code: "DOCUMENT_MALFORMED",
};

const pickKnown = (value: unknown, keys: KeyList): unknown => {
  if (!plain(value)) return value;
  const out: Record<string, unknown> = {};
  for (const key of [...keys.required, ...keys.optional])
    if (Object.hasOwn(value, key)) out[key] = value[key];
  return out;
};

const compatibleConsoleEnhancements = (value: unknown): unknown => {
  if (!plain(value)) return value;
  const enhancements = pickKnown(value, CONSOLE_ENHANCEMENT_KEYS) as Record<
    string,
    unknown
  >;
  for (const key of Object.keys(enhancements))
    enhancements[key] = pickKnown(enhancements[key], VALUE_KEYS);
  return enhancements;
};

const compatibleSettings = (value: unknown): unknown => {
  if (!plain(value)) return value;
  const settings = pickKnown(value, SETTINGS_KEYS) as Record<string, unknown>;
  for (const key of Object.keys(settings))
    settings[key] =
      key === "consoleEnhancements"
        ? compatibleConsoleEnhancements(settings[key])
        : pickKnown(settings[key], VALUE_KEYS);
  return settings;
};

const compatibleTagRule = (element: unknown): unknown => {
  const rule = pickKnown(element, TAG_RULE_ITEM_KEYS);
  if (!plain(rule) || rule.match === undefined) return rule;
  const match = typeof rule.match === "string" ? rule.match.trim() : null;
  if (isTagMatch(match)) rule.match = match;
  else delete rule.match;
  return rule;
};

const compatibleDocument = (parsed: Record<string, unknown>): unknown => {
  const document = pickKnown(parsed, DOCUMENT_KEYS) as Record<string, unknown>;
  if (Object.hasOwn(document, "settings"))
    document.settings = compatibleSettings(document.settings);
  if (Array.isArray(document.tagRules))
    document.tagRules = document.tagRules.map(compatibleTagRule);
  if (Array.isArray(document.providers))
    document.providers = document.providers.map((element) =>
      pickKnown(element, PROVIDER_KEYS),
    );
  if (Object.hasOwn(document, "script"))
    document.script = pickKnown(document.script, SCRIPT_KEYS);
  return document;
};

export const parseOrganizationDocument = (
  text: string,
): OrganizationDocumentParse => {
  if (utf8Size(text) > MAX_ORGANIZATION_DOCUMENT_BYTES)
    return { ok: false, code: "DOCUMENT_TOO_LARGE" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return MALFORMED;
  }
  if (!plain(parsed) || !("version" in parsed)) return MALFORMED;
  if (Number.isInteger(parsed.version) && (parsed.version as number) > 1)
    return { ok: false, code: "DOCUMENT_NEWER" };
  if (parsed.version !== ORGANIZATION_DOCUMENT_VERSION) return MALFORMED;
  if (Object.hasOwn(parsed, "policy")) {
    if (!plain(parsed.policy)) return MALFORMED;
    if (
      Object.keys(parsed.policy).some(
        (key) => !ORGANIZATION_POLICY_KEYS.includes(key),
      )
    )
      return { ok: false, code: "DOCUMENT_NEWER" };
  }
  const document = compatibleDocument(parsed);
  return validateOrganizationDocument(document)
    ? { ok: true, document }
    : MALFORMED;
};
