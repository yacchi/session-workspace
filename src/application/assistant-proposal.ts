import { MAX_MANUAL_INI_CHARS } from "../domain/configuration";
import { MAX_SCRIPT_SOURCE_BYTES, isBoundedUtf8 } from "../domain/script";
import type {
  EffectiveConfiguration,
  EffectiveProfile,
} from "../domain/effective-configuration";
import {
  MAX_PROVIDER_ENTRIES,
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  generateProviderEntryId,
  providerSettingsFitSyncBudget,
  validateProviderEntry,
  withSessionTags,
  type ProviderEntry,
  type ProviderEntryKind,
} from "../domain/provider-integration";
import { PROJECT_PROVIDER_NAME } from "../domain/project-entry";
import { validateUiSettings, type UiSettings } from "../domain/ui-settings";

export interface AgentProposal {
  manualIni?: string;
  settings?: string;
  providers?: string;
  script?: string;
}

export type ProposalItem = keyof AgentProposal;

export const PROPOSAL_ITEMS: readonly ProposalItem[] = [
  "manualIni",
  "settings",
  "providers",
  "script",
];

export type ProposalItemFailureCode =
  | "MANUAL_INI_OVERSIZED"
  | "SCRIPT_INPUT_OVERSIZED"
  | "SCRIPT_SYNTAX_INVALID"
  | "SETTINGS_INVALID"
  | "PROVIDERS_INVALID";

export type ProposalItemFailures = Partial<
  Record<ProposalItem, { ok: false; code: ProposalItemFailureCode }>
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

const sameJson = (left: unknown, right: unknown): boolean =>
  JSON.stringify(left) === JSON.stringify(right);

const fieldOf = (record: object, key: string): unknown =>
  (record as Record<string, unknown>)[key];

export const parseAgentProposal = (payload: string): AgentProposal | null => {
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const proposal: AgentProposal = {};
  for (const item of PROPOSAL_ITEMS) {
    if (!Object.hasOwn(value, item)) continue;
    const text = value[item];
    if (typeof text !== "string") return null;
    proposal[item] = text;
  }
  return PROPOSAL_ITEMS.some((item) => item in proposal) ? proposal : null;
};

export const proposalItemFailures = (
  proposal: AgentProposal,
): ProposalItemFailures | null => {
  const failures: ProposalItemFailures = {};
  if (
    proposal.manualIni !== undefined &&
    proposal.manualIni.length > MAX_MANUAL_INI_CHARS
  )
    failures.manualIni = { ok: false, code: "MANUAL_INI_OVERSIZED" };
  if (proposal.script !== undefined) {
    if (!isBoundedUtf8(proposal.script, MAX_SCRIPT_SOURCE_BYTES))
      failures.script = {
        ok: false,
        code: "SCRIPT_INPUT_OVERSIZED",
      };
    else if (proposal.script.trim().length === 0)
      failures.script = { ok: false, code: "SCRIPT_SYNTAX_INVALID" };
  }
  if (
    proposal.settings !== undefined &&
    !isRecord(parseJson(proposal.settings))
  )
    failures.settings = { ok: false, code: "SETTINGS_INVALID" };
  if (
    proposal.providers !== undefined &&
    !Array.isArray(parseJson(proposal.providers))
  )
    failures.providers = { ok: false, code: "PROVIDERS_INVALID" };
  return Object.keys(failures).length > 0 ? failures : null;
};

export const SETTINGS_PATCH_KEYS = {
  lifecycleAutomationEnabled: true,
  locale: true,
  theme: true,
  autoRefreshIntervalMinutes: true,
  renewalNoticeSeconds: true,
  profileOrder: true,
  sameAccountSwitching: true,
  sameAccountEntry: true,
  effectiveColumns: true,
  consoleEnhancements: true,
  renewBeforeMinutes: true,
  tagRules: true,
  preferTagColor: true,
  detectOpenPortals: true,
} satisfies Record<Exclude<keyof UiSettings, "schemaVersion">, true>;

export type SettingsPatch = Partial<Omit<UiSettings, "schemaVersion">>;

export interface FieldChange {
  field: string;
  before: unknown;
  after: unknown;
}

export type SettingsPlan =
  | {
      ok: true;
      patch: SettingsPatch;
      next: UiSettings;
      changed: FieldChange[];
    }
  | { ok: false; code: "SETTINGS_INVALID" };

export const planSettings = (
  text: string,
  current: UiSettings,
): SettingsPlan => {
  const value = parseJson(text);
  if (
    !isRecord(value) ||
    !Object.keys(value).every((key) => Object.hasOwn(SETTINGS_PATCH_KEYS, key))
  )
    return { ok: false, code: "SETTINGS_INVALID" };
  const patch = value as SettingsPatch;
  const next = { ...current, ...patch } as UiSettings;
  if (!validateUiSettings(next)) return { ok: false, code: "SETTINGS_INVALID" };
  const changed = Object.keys(patch)
    .filter((key) => !sameJson(fieldOf(current, key), fieldOf(patch, key)))
    .map((key) => ({
      field: key,
      before: fieldOf(current, key),
      after: fieldOf(patch, key),
    }));
  return { ok: true, patch, next, changed };
};

export type ProvidersFailureCode =
  | "PROVIDERS_INVALID"
  | "PROVIDERS_TOO_MANY"
  | "PROVIDERS_OVER_BUDGET"
  | "PROVIDERS_UNAVAILABLE";

export interface ProviderSummary {
  id: string;
  name: string;
}

export interface ProviderChange extends ProviderSummary {
  changes: FieldChange[];
}

export type ProvidersPlan =
  | {
      ok: true;
      providers: ProviderEntry[];
      added: ProviderSummary[];
      removed: ProviderSummary[];
      changed: ProviderChange[];
    }
  | { ok: false; code: ProvidersFailureCode };

const providerSummary = (entry: ProviderEntry): ProviderSummary => ({
  id: entry.id,
  name: entry.name,
});

const fieldChanges = (
  before: ProviderEntry,
  after: ProviderEntry,
): FieldChange[] => {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter((key) => !sameJson(fieldOf(before, key), fieldOf(after, key)))
    .map((key) => ({
      field: key,
      before: fieldOf(before, key),
      after: fieldOf(after, key),
    }));
};

const newProviderId = (
  kind: ProviderEntryKind,
  taken: ReadonlySet<string>,
): string | null => {
  try {
    return generateProviderEntryId(kind, [...taken]);
  } catch (error) {
    if (error instanceof Error && error.message === "PROVIDER_ID_UNAVAILABLE")
      return null;
    throw error;
  }
};

export const planProviders = (
  text: string,
  current: readonly ProviderEntry[] | null,
): ProvidersPlan => {
  if (current === null) return { ok: false, code: "PROVIDERS_UNAVAILABLE" };
  const raw = parseJson(text);
  if (!Array.isArray(raw)) return { ok: false, code: "PROVIDERS_INVALID" };
  if (raw.length > MAX_PROVIDER_ENTRIES)
    return { ok: false, code: "PROVIDERS_TOO_MANY" };
  const existing = new Map<string, ProviderEntry>(
    current.map((entry) => [entry.id, entry]),
  );
  const requested = new Set<string>();
  for (const item of raw) {
    if (
      !isRecord(item) ||
      (item.kind !== "s3" &&
        item.kind !== "loopback" &&
        item.kind !== "project") ||
      (item.id !== undefined &&
        (typeof item.id !== "string" ||
          !existing.has(item.id) ||
          requested.has(item.id)))
    )
      return { ok: false, code: "PROVIDERS_INVALID" };
    if (typeof item.id === "string") requested.add(item.id);
  }
  const taken = new Set(existing.keys());
  const providers: ProviderEntry[] = [];
  for (const item of raw as Array<Record<string, unknown>>) {
    const kind = item.kind as ProviderEntryKind;
    const id =
      typeof item.id === "string" ? item.id : newProviderId(kind, taken);
    if (id === null) return { ok: false, code: "PROVIDERS_INVALID" };
    const before = existing.get(id);
    const candidate = {
      ...item,
      id,
      ...(kind === "project" ? { name: PROJECT_PROVIDER_NAME } : {}),
      ...(kind === "s3"
        ? { derivedFrom: before?.kind === "s3" ? before.derivedFrom : null }
        : {}),
    };
    const entry: ProviderEntry =
      kind === "s3"
        ? withSessionTags(
            candidate as Extract<ProviderEntry, { kind: "s3" }>,
            before?.kind === "s3" && before.sessionTags !== undefined
              ? before.sessionTags
              : null,
          )
        : (candidate as ProviderEntry);
    if (!validateProviderEntry(entry))
      return { ok: false, code: "PROVIDERS_INVALID" };
    taken.add(id);
    providers.push(entry);
  }
  if (
    !providerSettingsFitSyncBudget({
      schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
      providers,
    })
  )
    return { ok: false, code: "PROVIDERS_OVER_BUDGET" };
  const kept = new Set(providers.map((entry) => entry.id));
  return {
    ok: true,
    providers,
    added: providers
      .filter((entry) => !existing.has(entry.id))
      .map(providerSummary),
    removed: current
      .filter((entry) => !kept.has(entry.id))
      .map(providerSummary),
    changed: providers.flatMap((entry) => {
      const before = existing.get(entry.id);
      if (before === undefined) return [];
      const changes = fieldChanges(before, entry);
      return changes.length > 0 ? [{ ...providerSummary(entry), changes }] : [];
    }),
  };
};

export const PROVIDER_SOURCE_FIELDS: readonly string[] = [
  "kind",
  "sources",
  "region",
  "bucket",
  "key",
  "awsDeployment",
  "endpoint",
];

export const providersPlanNeedsConfirmation = (
  plan: Extract<ProvidersPlan, { ok: true }>,
): boolean =>
  plan.added.length > 0 ||
  plan.removed.length > 0 ||
  plan.changed.some((entry) =>
    entry.changes.some((change) =>
      PROVIDER_SOURCE_FIELDS.includes(change.field),
    ),
  );

export const providerAccessTargets = (
  providers: readonly ProviderEntry[],
): Array<{ bucket: string; region: string }> =>
  providers.flatMap((entry) =>
    entry.kind === "s3" && entry.sources.includes("s3")
      ? [{ bucket: entry.bucket, region: entry.region }]
      : [],
  );

export const EFFECTIVE_DIFF_FIELDS = [
  "accountRef",
  "roleName",
  "displayName",
  "region",
  "color",
  "sourceProfileName",
  "usable",
  "arwAutoRenew",
  "accountName",
  "tags",
] as const satisfies readonly (keyof EffectiveProfile)[];

export type EffectiveDiffField = (typeof EFFECTIVE_DIFF_FIELDS)[number];

export interface EffectiveCounts {
  profileCount: number;
  usableCount: number;
}

export interface EffectiveDelta {
  before: EffectiveCounts;
  after: EffectiveCounts;
  added: string[];
  removed: string[];
  changed: Array<{ profileName: string; keys: EffectiveDiffField[] }>;
}

const countsOf = (configuration: EffectiveConfiguration): EffectiveCounts => ({
  profileCount: configuration.profiles.length,
  usableCount: configuration.usableCount,
});

export const diffEffectiveConfiguration = (
  before: EffectiveConfiguration,
  after: EffectiveConfiguration,
): EffectiveDelta => {
  const earlier = new Map(
    before.profiles.map((profile) => [profile.profileName, profile]),
  );
  const later = new Map(
    after.profiles.map((profile) => [profile.profileName, profile]),
  );
  const byName = (left: string, right: string): number =>
    left.localeCompare(right);
  const changed: EffectiveDelta["changed"] = [];
  for (const [profileName, next] of later) {
    const previous = earlier.get(profileName);
    if (!previous) continue;
    const keys = EFFECTIVE_DIFF_FIELDS.filter((field) =>
      field === "tags"
        ? previous.tags.join(",") !== next.tags.join(",")
        : previous[field] !== next[field],
    );
    if (keys.length > 0) changed.push({ profileName, keys });
  }
  return {
    before: countsOf(before),
    after: countsOf(after),
    added: [...later.keys()].filter((name) => !earlier.has(name)).sort(byName),
    removed: [...earlier.keys()]
      .filter((name) => !later.has(name))
      .sort(byName),
    changed: changed.sort((left, right) =>
      byName(left.profileName, right.profileName),
    ),
  };
};

export const effectiveDeltaReply = (
  delta: EffectiveDelta,
  includeValues: boolean,
) =>
  includeValues
    ? {
        before: delta.before,
        after: delta.after,
        added: [...delta.added],
        removed: [...delta.removed],
        changed: delta.changed.map((entry) => ({
          profileName: entry.profileName,
          keys: [...entry.keys],
        })),
      }
    : {
        before: delta.before,
        after: delta.after,
        added: delta.added.length,
        removed: delta.removed.length,
        changed: delta.changed.length,
      };

export type AdoptResult = { ok: true } | { ok: false; reason: string };

export type ProposalAdopters = Record<
  ProposalItem,
  (text: string) => Promise<AdoptResult>
>;

export type ProposalGates = Partial<Record<ProposalItem, Promise<AdoptResult>>>;

export type AdoptionOutcome =
  | { status: "adopted" }
  | { status: "failed"; reason: string }
  | { status: "skipped" };

export type AdoptionOutcomes = Partial<Record<ProposalItem, AdoptionOutcome>>;

export const adoptProposal = async (
  items: AgentProposal,
  adopters: ProposalAdopters,
  gates: ProposalGates = {},
): Promise<AdoptionOutcomes> => {
  const outcomes: AdoptionOutcomes = {};
  let blocked = false;
  const attempt = async (
    item: ProposalItem,
    text: string,
  ): Promise<AdoptResult> => {
    const gate = gates[item];
    if (gate !== undefined) {
      const admitted = await gate;
      if (!admitted.ok) return admitted;
    }
    return adopters[item](text);
  };
  for (const item of PROPOSAL_ITEMS) {
    const text = items[item];
    if (text === undefined) continue;
    if (blocked) {
      outcomes[item] = { status: "skipped" };
      continue;
    }
    const result = await attempt(item, text).catch(
      (): AdoptResult => ({ ok: false, reason: "ADOPTION_FAILED" }),
    );
    outcomes[item] = result.ok
      ? { status: "adopted" }
      : { status: "failed", reason: result.reason };
    if (!result.ok && item === "manualIni") blocked = true;
  }
  return outcomes;
};
