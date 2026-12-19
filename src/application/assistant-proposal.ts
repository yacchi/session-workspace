import { MAX_MANUAL_INI_CHARS } from "../domain/configuration";
import { MAX_SCRIPT_SOURCE_BYTES, isBoundedUtf8 } from "../domain/script";
import type {
  EffectiveConfiguration,
  EffectiveProfile,
} from "../domain/effective-configuration";

export interface AgentProposal {
  manualIni?: string;
  script?: string;
}

export type ProposalItem = keyof AgentProposal;

export const PROPOSAL_ITEMS: readonly ProposalItem[] = ["manualIni", "script"];

export type ProposalItemFailureCode =
  | "MANUAL_INI_OVERSIZED"
  | "SCRIPT_INPUT_OVERSIZED"
  | "SCRIPT_SYNTAX_INVALID";

export type ProposalItemFailures = Partial<
  Record<ProposalItem, { ok: false; code: ProposalItemFailureCode }>
>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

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
  return Object.keys(failures).length > 0 ? failures : null;
};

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

export type AdoptionOutcome =
  | { status: "adopted" }
  | { status: "failed"; reason: string }
  | { status: "skipped" };

export type AdoptionOutcomes = Partial<Record<ProposalItem, AdoptionOutcome>>;

export const adoptProposal = async (
  items: AgentProposal,
  adopters: ProposalAdopters,
): Promise<AdoptionOutcomes> => {
  const outcomes: AdoptionOutcomes = {};
  let blocked = false;
  const attempt = async (
    item: ProposalItem,
    text: string,
  ): Promise<AdoptResult> => adopters[item](text);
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
