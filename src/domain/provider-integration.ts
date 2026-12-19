import { hasExactKeys } from "../domain/exact-keys";
import { validateRolePattern } from "./fetch-identity-pattern";
import {
  validateAwsCredentialDeployment,
  validateProviderFetchIdentity,
  type AwsCredentialDeployment,
  type ProviderFetchIdentity,
} from "./identity-center-authorization";
import {
  LOOPBACK_PROVIDER_ID,
  LOOPBACK_PROVIDER_SCHEMA_VERSION,
  parseExactLoopbackEndpoint,
  type LoopbackProviderSettings,
} from "./loopback-configuration";
import {
  S3_PROVIDER_SCHEMA_VERSION,
  isCommercialAwsRegion,
  isDnsCompatibleS3Bucket,
  isExactS3Key,
  type S3ProviderSettings,
} from "./s3-configuration";
import { SYNCABLE_ITEM_BUDGET_BYTES } from "./sync-storage";
import {
  AUTO_REFRESH_OFF,
  validateAutoRefreshIntervalMinutes,
  type AutoRefreshIntervalMinutes,
} from "./provider-refresh";
import { CONNECTED_ACCOUNTS_URL, PROJECT_PROVIDER_ID } from "./project-entry";
import { isProfileTag, MAX_PROFILE_TAGS } from "./configuration";
import { defaultProviderTags } from "./provider-name-tag";

export const PROVIDER_INTEGRATION_SCHEMA_VERSION = 2 as const;

export const MANUAL_PROVIDER_ID = "manual";

export const MAX_PROVIDER_ENTRIES = 8;
export const MAX_PROVIDER_NAME_LENGTH = 64;

export const PROVIDER_SETTINGS_BUDGET_BYTES =
  SYNCABLE_ITEM_BUDGET_BYTES["configuration.provider.settings"];

export const providerSettingsBytes = (
  settings: ProviderIntegrationSettings,
): number => new TextEncoder().encode(JSON.stringify(settings)).length;

export const providerSettingsFitSyncBudget = (
  settings: ProviderIntegrationSettings,
): boolean => providerSettingsBytes(settings) <= PROVIDER_SETTINGS_BUDGET_BYTES;

export type ProviderEntryKind = "s3" | "loopback" | "project";
export const SELECTABLE_PROVIDER_SOURCE_KINDS = [
  "identity-center",
  "s3",
] as const;
export type SelectableProviderSourceKind =
  (typeof SELECTABLE_PROVIDER_SOURCE_KINDS)[number];
export type ProviderSourceKind =
  | SelectableProviderSourceKind
  | "loopback"
  | "project";

export interface ProviderSourceRef {
  providerId: string;
  providerName: string;
  sourceKind: ProviderSourceKind;
  tags?: string[];
}

interface ProviderEntryBase {
  id: string;
  name: string;
  enabled: boolean;
}

export type ProviderEntry =
  | (ProviderEntryBase & {
      kind: "s3";
      sources: SelectableProviderSourceKind[];
      region: string;
      bucket: string;
      key: string;
      awsDeployment: AwsCredentialDeployment;
      fetchIdentity: ProviderFetchIdentity | null;
      derivedFrom: string | null;
      sessionTags?: string[];
    })
  | (ProviderEntryBase & {
      kind: "loopback";
      endpoint: string;
    })
  | (ProviderEntryBase & { kind: "project" });

export interface ProviderIntegrationSettings {
  schemaVersion: typeof PROVIDER_INTEGRATION_SCHEMA_VERSION;
  providers: ProviderEntry[];
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const printable = (value: string): boolean =>
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });

export const validateProviderEntryId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-z][a-z0-9-]{0,79}$/.test(value) &&
  value !== MANUAL_PROVIDER_ID;

const validateProviderEntryName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim() === value &&
  value.length > 0 &&
  value.length <= MAX_PROVIDER_NAME_LENGTH &&
  printable(value);

export const canonicalProviderSourceKinds = (
  values: readonly unknown[],
): SelectableProviderSourceKind[] =>
  SELECTABLE_PROVIDER_SOURCE_KINDS.filter((kind) => values.includes(kind));

export const validateProviderSourceKinds = (
  value: unknown,
): value is SelectableProviderSourceKind[] => {
  if (!Array.isArray(value) || value.length === 0) return false;
  const canonical = canonicalProviderSourceKinds(value);
  return (
    canonical.length === value.length &&
    canonical.every((kind, index) => kind === value[index])
  );
};

const validS3Address = (value: Record<string, unknown>): boolean =>
  isCommercialAwsRegion(value.region) &&
  isDnsCompatibleS3Bucket(value.bucket) &&
  isExactS3Key(value.key);

const emptyS3Address = (value: Record<string, unknown>): boolean =>
  value.region === "" && value.bucket === "" && value.key === "";

const validSessionTags = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MAX_PROFILE_TAGS &&
  value.every((tag) => isProfileTag(tag)) &&
  new Set(value).size === value.length;

export const validateProviderEntry = (
  value: unknown,
): value is ProviderEntry => {
  if (
    !plain(value) ||
    !validateProviderEntryId(value.id) ||
    !validateProviderEntryName(value.name) ||
    typeof value.enabled !== "boolean"
  )
    return false;
  if (value.kind === "project")
    return (
      hasExactKeys(value, {
        required: ["id", "name", "kind", "enabled"],
        optional: [],
      }) && value.id === PROJECT_PROVIDER_ID
    );
  if (value.kind === "s3")
    return (
      hasExactKeys(value, {
        required: [
          "id",
          "name",
          "kind",
          "enabled",
          "sources",
          "region",
          "bucket",
          "key",
          "awsDeployment",
          "fetchIdentity",
          "derivedFrom",
        ],
        optional: ["sessionTags"],
      }) &&
      (!("sessionTags" in value) || validSessionTags(value.sessionTags)) &&
      validateProviderSourceKinds(value.sources) &&
      (value.sources.includes("s3")
        ? validS3Address(value)
        : validS3Address(value) || emptyS3Address(value)) &&
      validateAwsCredentialDeployment(value.awsDeployment) &&
      (value.fetchIdentity === null ||
        validateProviderFetchIdentity(value.fetchIdentity)) &&
      (value.derivedFrom === null ||
        (typeof value.derivedFrom === "string" &&
          value.derivedFrom.length > 0 &&
          value.derivedFrom.length <= MAX_PROVIDER_NAME_LENGTH &&
          printable(value.derivedFrom)))
    );
  return (
    value.kind === "loopback" &&
    hasExactKeys(value, {
      required: ["id", "name", "kind", "enabled", "endpoint"],
      optional: [],
    }) &&
    parseExactLoopbackEndpoint(value.endpoint) !== null
  );
};

export const defaultProviderIntegrationSettings =
  (): ProviderIntegrationSettings => ({
    schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
    providers: [],
  });

export const validateProviderIntegrationSettings = (
  value: unknown,
): value is ProviderIntegrationSettings => {
  if (
    !plain(value) ||
    !hasExactKeys(value, {
      required: ["schemaVersion", "providers"],
      optional: [],
    }) ||
    value.schemaVersion !== PROVIDER_INTEGRATION_SCHEMA_VERSION ||
    !Array.isArray(value.providers) ||
    value.providers.length > MAX_PROVIDER_ENTRIES ||
    !value.providers.every((entry) => validateProviderEntry(entry))
  )
    return false;
  const ids = (value.providers as ProviderEntry[]).map((entry) => entry.id);
  return new Set(ids).size === ids.length;
};

export const generateProviderEntryId = (
  kind: ProviderEntryKind,
  existingIds: readonly string[],
  random: () => number = Math.random,
): string => {
  if (kind === "project") {
    if (existingIds.includes(PROJECT_PROVIDER_ID))
      throw new Error("PROVIDER_ID_UNAVAILABLE");
    return PROJECT_PROVIDER_ID;
  }
  const taken = new Set(existingIds);
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const tail = Array.from({ length: 8 }, () =>
      Math.floor(Math.max(0, Math.min(0.999_999, random())) * 36).toString(36),
    ).join("");
    const id = `${kind}-${tail}`;
    if (!taken.has(id) && validateProviderEntryId(id)) return id;
  }
  throw new Error("PROVIDER_ID_UNAVAILABLE");
};

export const providerEntryOf = (
  settings: ProviderIntegrationSettings | null | undefined,
  providerId: string | null | undefined,
): ProviderEntry | null =>
  settings?.providers.find((entry) => entry.id === providerId) ?? null;

export const enabledProviderEntries = (
  settings: ProviderIntegrationSettings | null | undefined,
): ProviderEntry[] =>
  (settings?.providers ?? []).filter((entry) => entry.enabled);

export const providerEntrySourceKinds = (
  entry: ProviderEntry,
): ProviderSourceKind[] => {
  if (entry.kind === "loopback") return ["loopback"];
  if (entry.kind === "project") return ["project"];
  return [...entry.sources];
};

export const providerEntryTags = (entry: ProviderEntry): string[] =>
  entry.kind === "s3" &&
  entry.derivedFrom !== null &&
  entry.sessionTags !== undefined
    ? [...entry.sessionTags]
    : defaultProviderTags(entry.name);

const sourcesOfEntries = (
  entries: readonly ProviderEntry[],
): ProviderSourceRef[] =>
  entries.flatMap((entry) => {
    const tags = providerEntryTags(entry);
    return providerEntrySourceKinds(entry).map((sourceKind) => ({
      providerId: entry.id,
      providerName: entry.name,
      sourceKind,
      ...(tags.length > 0 ? { tags: [...tags] } : {}),
    }));
  });

export const enabledProviderSources = (
  settings: ProviderIntegrationSettings | null | undefined,
): ProviderSourceRef[] => sourcesOfEntries(enabledProviderEntries(settings));

export const definedProviderSources = (
  settings: ProviderIntegrationSettings | null | undefined,
): ProviderSourceRef[] => sourcesOfEntries(settings?.providers ?? []);

export const providerSourceRefKey = (ref: ProviderSourceRef): string =>
  `${ref.providerId}:${ref.sourceKind}`;

export const providerSourcesSignature = (
  settings: ProviderIntegrationSettings | null | undefined,
): string =>
  JSON.stringify(
    enabledProviderSources(settings).map((ref) => [
      providerSourceRefKey(ref),
      ref.tags ?? [],
    ]),
  );

export const withSessionTags = <
  E extends Extract<ProviderEntry, { kind: "s3" }>,
>(
  entry: E,
  tags: readonly string[] | null,
): E =>
  tags === null
    ? (Object.fromEntries(
        Object.entries(entry).filter(([key]) => key !== "sessionTags"),
      ) as E)
    : { ...entry, sessionTags: [...tags] };

export const providerEntryTargets = (entry: ProviderEntry): string[] => {
  if (entry.kind === "project") return [CONNECTED_ACCOUNTS_URL];
  if (entry.kind === "loopback") return [entry.endpoint];
  const targets: string[] = [];
  if (entry.sources.includes("identity-center"))
    targets.push(entry.awsDeployment.startUrl);
  if (entry.sources.includes("s3"))
    targets.push(`s3://${entry.bucket}/${entry.key}`);
  return targets;
};

export const providerEntryTarget = (entry: ProviderEntry): string =>
  providerEntryTargets(entry).join(" · ");

export const s3SettingsOf = (
  entry: Extract<ProviderEntry, { kind: "s3" }>,
): S3ProviderSettings => {
  const readsS3 = entry.sources.includes("s3");
  return {
    schemaVersion: S3_PROVIDER_SCHEMA_VERSION,
    providerId: entry.id,
    region: readsS3 ? entry.region : "",
    bucket: readsS3 ? entry.bucket : "",
    key: readsS3 ? entry.key : "",
    expectedETag: null,
    expectedVersionId: null,
    expectedSchema: null,
  };
};

export const loopbackSettingsOf = (
  entry: Extract<ProviderEntry, { kind: "loopback" }>,
): LoopbackProviderSettings => ({
  schemaVersion: LOOPBACK_PROVIDER_SCHEMA_VERSION,
  providerId: entry.id,
  enabled: true,
  endpoint: entry.endpoint,
});

interface LegacyProviderIntegrationSettings {
  schemaVersion: 1;
  selectedProviderId: "manual" | "s3-config" | "loopback-config";
  awsDeployment: AwsCredentialDeployment | null;
  s3: S3ProviderSettings | null;
  loopback: LoopbackProviderSettings | null;
}

const current = (value: unknown): value is { providers: unknown[] } =>
  plain(value) &&
  value.schemaVersion === PROVIDER_INTEGRATION_SCHEMA_VERSION &&
  Array.isArray(value.providers);

const LEGACY_REFRESH_INTERVAL_KEY = "refreshIntervalMinutes";

const RETIRED_ARTIFACT_MODE_KEY = "artifactMode";

const RETIRED_PROVIDER_TAGS_KEY = "tags";

const withoutRetiredKeys = (entry: unknown): unknown => {
  const retired = [
    LEGACY_REFRESH_INTERVAL_KEY,
    RETIRED_ARTIFACT_MODE_KEY,
    RETIRED_PROVIDER_TAGS_KEY,
  ];
  return plain(entry) && retired.some((key) => key in entry)
    ? Object.fromEntries(
        Object.entries(entry).filter(([key]) => !retired.includes(key)),
      )
    : entry;
};

const withMigratedSources = (entry: unknown): unknown =>
  plain(entry) && entry.kind === "s3" && !("sources" in entry)
    ? { ...entry, sources: ["s3"] }
    : entry;

const withDefaultDerivedFrom = (entry: unknown): unknown =>
  plain(entry) && entry.kind === "s3" && !("derivedFrom" in entry)
    ? { ...entry, derivedFrom: null }
    : entry;

const connectionOf = (deployment: Record<string, unknown>): unknown => {
  const connection = { ...deployment };
  delete connection.accountId;
  delete connection.roleName;
  return connection;
};

const fetchIdentityOf = (deployment: Record<string, unknown>): unknown => ({
  accountId: deployment.accountId,
  rolePatterns: [deployment.roleName],
});

const withSplitFetchIdentity = (entry: unknown): unknown => {
  if (!plain(entry) || entry.kind !== "s3" || "fetchIdentity" in entry) {
    return entry;
  }
  const deployment = entry.awsDeployment;
  if (!plain(deployment)) {
    return { ...entry, fetchIdentity: null };
  }
  const readsS3 = Array.isArray(entry.sources) && entry.sources.includes("s3");
  const identity = fetchIdentityOf(deployment);
  return {
    ...entry,
    awsDeployment: connectionOf(deployment),
    fetchIdentity:
      readsS3 && validateProviderFetchIdentity(identity) ? identity : null,
  };
};

const withPatternFetchIdentity = (entry: unknown): unknown => {
  if (!plain(entry) || entry.kind !== "s3" || !plain(entry.fetchIdentity)) {
    return entry;
  }
  const identity = entry.fetchIdentity;
  if (identity.kind === "assignment") {
    if (!validateRolePattern(identity.roleName)) {
      return { ...entry, fetchIdentity: null };
    }
    return {
      ...entry,
      fetchIdentity: {
        accountId: identity.accountId,
        rolePatterns: [identity.roleName],
      },
    };
  }
  if (identity.kind === "pattern") {
    return {
      ...entry,
      fetchIdentity: {
        accountId: identity.accountId,
        rolePatterns: identity.rolePatterns,
      },
    };
  }
  return "kind" in identity ? { ...entry, fetchIdentity: null } : entry;
};

const normalizeStoredProviderEntry = (entry: unknown): unknown =>
  withPatternFetchIdentity(
    withSplitFetchIdentity(
      withDefaultDerivedFrom(withMigratedSources(withoutRetiredKeys(entry))),
    ),
  );

export const legacyAutoRefreshIntervalMinutes = (
  value: unknown,
): AutoRefreshIntervalMinutes | null => {
  if (!current(value)) return null;
  let shortest: AutoRefreshIntervalMinutes | null = null;
  for (const entry of value.providers) {
    if (!plain(entry)) continue;
    const minutes = entry[LEGACY_REFRESH_INTERVAL_KEY];
    if (
      !validateAutoRefreshIntervalMinutes(minutes) ||
      minutes === AUTO_REFRESH_OFF
    )
      continue;
    if (shortest === null || minutes < shortest) shortest = minutes;
  }
  return shortest;
};

const legacy = (value: unknown): value is LegacyProviderIntegrationSettings =>
  plain(value) &&
  value.schemaVersion === 1 &&
  (value.selectedProviderId === "manual" ||
    value.selectedProviderId === "s3-config" ||
    value.selectedProviderId === "loopback-config");

export const migrateProviderIntegrationSettings = (
  value: unknown,
): ProviderIntegrationSettings => {
  if (validateProviderIntegrationSettings(value))
    return JSON.parse(JSON.stringify(value)) as ProviderIntegrationSettings;
  if (current(value)) {
    const providers: ProviderEntry[] = [];
    const taken = new Set<string>();
    for (const stored of value.providers) {
      if (providers.length >= MAX_PROVIDER_ENTRIES) break;
      const entry = normalizeStoredProviderEntry(stored);
      if (!validateProviderEntry(entry) || taken.has(entry.id)) continue;
      taken.add(entry.id);
      providers.push(JSON.parse(JSON.stringify(entry)) as ProviderEntry);
    }
    return { schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION, providers };
  }
  if (!legacy(value)) return defaultProviderIntegrationSettings();
  const providers: ProviderEntry[] = [];
  const s3 = value.s3;
  if (
    s3 &&
    validateProviderEntryId(s3.providerId) &&
    isCommercialAwsRegion(s3.region) &&
    isDnsCompatibleS3Bucket(s3.bucket) &&
    isExactS3Key(s3.key) &&
    plain(value.awsDeployment) &&
    validateAwsCredentialDeployment(connectionOf(value.awsDeployment)) &&
    validateProviderFetchIdentity(fetchIdentityOf(value.awsDeployment))
  )
    providers.push({
      id: s3.providerId,
      name: `${s3.bucket}/${s3.key}`.slice(0, MAX_PROVIDER_NAME_LENGTH),
      kind: "s3",
      enabled: value.selectedProviderId === "s3-config",
      sources: ["s3"],
      derivedFrom: null,
      region: s3.region,
      bucket: s3.bucket,
      key: s3.key,
      awsDeployment: connectionOf(
        value.awsDeployment,
      ) as AwsCredentialDeployment,
      fetchIdentity: fetchIdentityOf(
        value.awsDeployment,
      ) as ProviderFetchIdentity,
    });
  const loopback = value.loopback;
  const endpoint = loopback
    ? parseExactLoopbackEndpoint(loopback.endpoint)
    : null;
  if (loopback && endpoint)
    providers.push({
      id: validateProviderEntryId(loopback.providerId)
        ? loopback.providerId
        : LOOPBACK_PROVIDER_ID,
      name: endpoint.endpoint.slice(0, MAX_PROVIDER_NAME_LENGTH),
      kind: "loopback",
      enabled: value.selectedProviderId === "loopback-config",
      endpoint: endpoint.endpoint,
    });
  return {
    schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
    providers: providers.slice(0, MAX_PROVIDER_ENTRIES),
  };
};

export const readPeerProviderIntegrationSettings = (
  value: unknown,
): ProviderIntegrationSettings | null => {
  if (!current(value)) {
    return null;
  }
  const settings = migrateProviderIntegrationSettings(value);
  if (value.providers.length > 0 && settings.providers.length === 0) {
    return null;
  }
  return settings;
};
