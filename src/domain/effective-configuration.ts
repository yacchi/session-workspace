import { type WorkflowGraph } from "./configuration";
import type { Diagnostic } from "./diagnostics";
import { parseIni } from "./ini";
import {
  EMPTY_PROFILE_USAGE,
  MAX_PROFILE_USE_COUNT,
  profileUseCount,
  type ProfileUsage,
} from "./profile-usage";

export type EffectiveOriginKind =
  | "manual"
  | "provider"
  | "multiple"
  | "derived";

export interface EffectiveOrigin {
  kind: EffectiveOriginKind;
  sourceIds: string[];
}

export interface EffectiveContribution {
  sourceId: string;
  kind: "manual" | "provider";
  profileNames: readonly string[];
}

export type EffectiveProfileRole = "switchable" | "base";

export type EffectiveValueOrigin =
  | { kind: "own" }
  | { kind: "tag"; tag: string }
  | { kind: "none" };

const valueOriginOf = (
  value: unknown,
  tag: string | null,
): EffectiveValueOrigin =>
  tag !== null
    ? { kind: "tag", tag }
    : value === null
      ? { kind: "none" }
      : { kind: "own" };

export interface EffectiveProfile {
  profileName: string;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  region: string | null;
  color: string | null;
  colorOrigin: EffectiveValueOrigin;
  priority: number | null;
  priorityOrigin: EffectiveValueOrigin;
  sourceProfileName: string | null;
  role: EffectiveProfileRole;
  usable: boolean;
  uses: number;
  accountName: string | null;
  tags: string[];
  origin: EffectiveOrigin;
  reasons: Diagnostic[];
}

export interface EffectiveConfiguration {
  revision: number | null;
  profiles: EffectiveProfile[];
  usableCount: number;
  unusableCount: number;
  switchable: boolean;
  diagnostics: Diagnostic[];
}

export const EMPTY_EFFECTIVE_CONFIGURATION: EffectiveConfiguration = {
  revision: null,
  profiles: [],
  usableCount: 0,
  unusableCount: 0,
  switchable: false,
  diagnostics: [],
};

export const profileNamesOfIni = (text: string): string[] => {
  if (typeof text !== "string" || text.length === 0) return [];
  try {
    return parseIni(text, "tolerant").profiles.map((profile) => profile.name);
  } catch {
    return [];
  }
};

export const profileNamesOfSource = (
  graph: WorkflowGraph | null,
  sourceId: string,
): string[] =>
  Object.values(graph?.profilesByName ?? {})
    .filter((profile) => profile.arwSource === sourceId)
    .map((profile) => profile.profileName);

const diagnosticKey = (item: Diagnostic): string =>
  [item.severity, item.code, item.profile ?? "", item.key ?? "", item.message]
    .map((part) => JSON.stringify(part))
    .join(":");

const dedupe = (items: readonly Diagnostic[]): Diagnostic[] => {
  const seen = new Set<string>();
  const out: Diagnostic[] = [];
  for (const item of items) {
    const key = diagnosticKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...item });
  }
  return out;
};

export const EFFECTIVE_COLUMNS = [
  "profile",
  "display",
  "target",
  "account",
  "color",
  "tags",
  "origin",
  "uses",
  "usable",
] as const;
export const RETIRED_EFFECTIVE_COLUMNS: readonly string[] = ["renew"];
export type EffectiveColumn = (typeof EFFECTIVE_COLUMNS)[number];
export type SortDirection = "asc" | "desc";

export const isEffectiveColumn = (value: unknown): value is EffectiveColumn =>
  typeof value === "string" &&
  (EFFECTIVE_COLUMNS as readonly string[]).includes(value);

const sortKeyOf = (
  profile: EffectiveProfile,
  column: EffectiveColumn,
): string => {
  if (column === "target")
    return [profile.accountRef, profile.roleName].filter(Boolean).join(" / ");
  if (column === "display") return profile.displayName ?? "";
  if (column === "color") return profile.color ?? "";
  if (column === "account") return profile.accountName ?? "\uffff";
  if (column === "tags") return profile.tags.join(",") || "\uffff";
  if (column === "origin")
    return (
      [...profile.origin.sourceIds].sort().join(",") || profile.origin.kind
    );
  if (column === "uses")
    return String(profile.uses).padStart(
      String(MAX_PROFILE_USE_COUNT).length,
      "0",
    );
  if (column === "usable")
    return profile.usable ? "0" : profile.role === "base" ? "1" : "2";
  return "";
};

export const sortEffectiveProfiles = (
  profiles: readonly EffectiveProfile[],
  column: EffectiveColumn,
  direction: SortDirection,
): EffectiveProfile[] => {
  const sign = direction === "asc" ? 1 : -1;
  return [...profiles].sort((left, right) => {
    const compared =
      column === "profile"
        ? 0
        : sortKeyOf(left, column).localeCompare(sortKeyOf(right, column));
    return (
      sign * (compared || left.profileName.localeCompare(right.profileName))
    );
  });
};

const originOf = (
  profileName: string,
  contributions: readonly EffectiveContribution[],
): EffectiveOrigin => {
  const matched = contributions.filter((contribution) =>
    contribution.profileNames.includes(profileName),
  );
  if (matched.length === 0) return { kind: "derived", sourceIds: [] };
  const sourceIds = [...new Set(matched.map((c) => c.sourceId))];
  if (sourceIds.length > 1) return { kind: "multiple", sourceIds };
  return { kind: matched[0].kind, sourceIds };
};

export const buildEffectiveConfiguration = (input: {
  graph: WorkflowGraph | null;
  revision?: number | null;
  contributions?: readonly EffectiveContribution[];
  rejections?: readonly Diagnostic[];
  usage?: ProfileUsage;
}): EffectiveConfiguration => {
  const graph = input.graph;
  if (!graph)
    return {
      ...EMPTY_EFFECTIVE_CONFIGURATION,
      revision: input.revision ?? null,
      diagnostics: dedupe(input.rejections ?? []),
    };
  const contributions = input.contributions ?? [];
  const rejections = input.rejections ?? [];
  const usage = input.usage ?? EMPTY_PROFILE_USAGE;
  const resolved = Object.values(graph.profilesByName);
  const baseNames = new Set(
    resolved.flatMap((profile) =>
      profile.sourceProfileName ? [profile.sourceProfileName] : [],
    ),
  );
  const profiles: EffectiveProfile[] = resolved
    .map((profile) => ({
      profileName: profile.profileName,
      accountRef: profile.accountRef,
      roleName: profile.roleName,
      displayName: profile.displayName,
      region: profile.region,
      color: profile.color,
      colorOrigin: valueOriginOf(profile.color, profile.colorTag),
      priority: profile.arwPriority,
      priorityOrigin: valueOriginOf(profile.arwPriority, profile.priorityTag),
      sourceProfileName: profile.sourceProfileName,
      role: (baseNames.has(profile.profileName)
        ? "base"
        : "switchable") as EffectiveProfileRole,
      usable: profile.usable,
      uses: profileUseCount(usage, profile.profileName),
      accountName: profile.accountName,
      tags: [...profile.tags],
      origin: originOf(profile.profileName, contributions),
      reasons: dedupe([
        ...profile.diagnostics,
        ...rejections.filter((item) => item.profile === profile.profileName),
      ]),
    }))
    .sort((left, right) => left.profileName.localeCompare(right.profileName));
  const named = new Set(profiles.map((profile) => profile.profileName));
  return {
    revision: input.revision ?? null,
    profiles,
    usableCount: profiles.filter((profile) => profile.usable).length,
    unusableCount: profiles.filter(
      (profile) => !profile.usable && profile.role !== "base",
    ).length,
    switchable: profiles.some(
      (profile) => profile.usable && profile.role !== "base",
    ),
    diagnostics: dedupe([
      ...graph.diagnostics.filter(
        (item) => item.profile === undefined || !named.has(item.profile),
      ),
      ...rejections.filter(
        (item) => item.profile === undefined || !named.has(item.profile),
      ),
    ]),
  };
};

export const filterEffectiveProfiles = (
  profiles: readonly EffectiveProfile[],
  query: string,
  requiredTags: readonly string[] = [],
): EffectiveProfile[] => {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0 && requiredTags.length === 0) return [...profiles];
  return profiles.filter((profile) => {
    if (!requiredTags.every((tag) => profile.tags.includes(tag))) return false;
    const haystack = [
      profile.profileName,
      profile.accountRef,
      profile.roleName,
      profile.displayName ?? "",
      profile.region ?? "",
      profile.sourceProfileName ?? "",
      ...profile.origin.sourceIds,
      ...profile.tags,
      profile.usable ? "" : "unusable",
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
};
