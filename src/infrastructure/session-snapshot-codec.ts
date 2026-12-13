import { hasExactKeys, type KeyList } from "../domain/exact-keys";
import {
  isIdentitySlotKey,
  validateAwsSessionRecord,
  type AwsSessionRecord,
  type EvidencePatch,
  type IdentitySlotKey,
  type ObservationPatch,
} from "../domain/session";

export const SESSION_SNAPSHOT_SCHEMA_VERSION = 1;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export type SnapshotComponentName =
  | "core"
  | "attribution"
  | "evidence"
  | "tabs";

type ComponentField = Exclude<keyof AwsSessionRecord, "identitySlotKey">;
type EvidenceField = keyof Required<EvidencePatch>;
type ObservationField = keyof Required<ObservationPatch>;

const COMPONENT_OF = {
  originalProvenance: "evidence",
  generation: "core",
  activationEpoch: "core",
  identity: "core",
  sessionId: "core",
  identityObservedAt: "core",
  incarnationAt: "core",
  pendingContinuityBoundary: "core",
  matchedProfileName: "attribution",
  matchConfidence: "attribution",
  credentialSourceProfileName: "evidence",
  credentialSourceSlotKey: "evidence",
  credentialSourceActivationEpoch: "evidence",
  credentialOrigin: "evidence",
  transitionId: "evidence",
  tabIds: "tabs",
  arrivalOrdinal: "core",
  firstObservedAt: "core",
  lastObservedAt: "core",
  lastRefreshedAt: "evidence",
  lastDeactivatedAt: "core",
  confirmedAssumedAt: "evidence",
  expiresAt: "core",
  expirationSource: "core",
  status: "core",
} as const satisfies Record<ComponentField, SnapshotComponentName> &
  Record<EvidenceField, "evidence" | "attribution"> &
  Record<ObservationField, "core" | "tabs">;

type ComponentFields<C extends SnapshotComponentName> = {
  [K in ComponentField as (typeof COMPONENT_OF)[K] extends C
    ? K
    : never]: AwsSessionRecord[K];
};

export interface SessionSnapshotEntry {
  identitySlotKey: IdentitySlotKey;
  core: ComponentFields<"core">;
  attribution: ComponentFields<"attribution">;
  evidence: ComponentFields<"evidence">;
  tabs: ComponentFields<"tabs">;
}

export interface SessionSnapshot {
  snapshotVersion: typeof SESSION_SNAPSHOT_SCHEMA_VERSION;
  checksum: string;
  entries: SessionSnapshotEntry[];
}

const SNAPSHOT_KEYS: KeyList = {
  required: ["snapshotVersion", "checksum", "entries"],
  optional: [],
};
const ENTRY_KEYS: KeyList = {
  required: ["identitySlotKey", "core", "attribution", "evidence", "tabs"],
  optional: [],
};
const componentKeys = (component: SnapshotComponentName): KeyList => ({
  required: Object.entries(COMPONENT_OF)
    .filter(([, name]) => name === component)
    .map(([key]) => key),
  optional: [],
});

export const canonicalSnapshotJson = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map(canonicalSnapshotJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries
    .map(
      ([key, item]) => `${JSON.stringify(key)}:${canonicalSnapshotJson(item)}`,
    )
    .join(",")}}`;
};

type SessionFieldDurability = "semantic" | "freshness";

const DURABILITY_OF = {
  identitySlotKey: "semantic",
  originalProvenance: "semantic",
  generation: "semantic",
  activationEpoch: "semantic",
  identity: "semantic",
  sessionId: "semantic",
  identityObservedAt: "freshness",
  incarnationAt: "semantic",
  pendingContinuityBoundary: "semantic",
  matchedProfileName: "semantic",
  matchConfidence: "semantic",
  credentialSourceProfileName: "semantic",
  credentialSourceSlotKey: "semantic",
  credentialSourceActivationEpoch: "semantic",
  credentialOrigin: "semantic",
  transitionId: "semantic",
  tabIds: "semantic",
  arrivalOrdinal: "semantic",
  firstObservedAt: "semantic",
  lastObservedAt: "freshness",
  lastRefreshedAt: "semantic",
  lastDeactivatedAt: "semantic",
  confirmedAssumedAt: "semantic",
  expiresAt: "semantic",
  expirationSource: "semantic",
  status: "semantic",
} as const satisfies Record<keyof AwsSessionRecord, SessionFieldDurability>;

type SessionFreshnessField = {
  [K in keyof AwsSessionRecord]: (typeof DURABILITY_OF)[K] extends "freshness"
    ? K
    : never;
}[keyof AwsSessionRecord];

type SessionSemanticState = Omit<AwsSessionRecord, SessionFreshnessField>;

const SEMANTIC_FIELDS = (
  Object.keys(DURABILITY_OF) as ReadonlyArray<keyof AwsSessionRecord>
).filter((key) => DURABILITY_OF[key] === "semantic");

export const semanticSnapshotJson = (
  records: ReadonlyArray<AwsSessionRecord>,
): string =>
  canonicalSnapshotJson(
    records.map(
      (record) =>
        Object.fromEntries(
          SEMANTIC_FIELDS.map((key) => [
            key,
            key === "tabIds"
              ? [...record.tabIds].sort((left, right) => left - right)
              : record[key],
          ]),
        ) as SessionSemanticState,
    ),
  );

const fnv1a = (text: string, basis: number, reverse: boolean): number => {
  let hash = basis;
  for (let step = 0; step < text.length; step += 1) {
    const index = reverse ? text.length - 1 - step : step;
    hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193);
  }
  return hash >>> 0;
};
const hex = (value: number): string => value.toString(16).padStart(8, "0");

export type ChecksumInput = null | boolean | number | string | object;

export const SNAPSHOT_CHECKSUM_UNCANONICAL = "SNAPSHOT_CHECKSUM_UNCANONICAL";

const canonicalValue = (value: unknown, open: Set<object>): boolean => {
  if (value === null) return true;
  if (typeof value === "boolean" || typeof value === "string") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object") return false;
  if (open.has(value)) return false;
  open.add(value);
  const prototype: unknown = Object.getPrototypeOf(value);
  const canonical = Array.isArray(value)
    ? value.every((item) => canonicalValue(item, open))
    : prototype === Object.prototype || prototype === null
      ? Object.values(value).every(
          (item) => item === undefined || canonicalValue(item, open),
        )
      : false;
  open.delete(value);
  return canonical;
};

export const isCanonicalJson = (value: unknown): value is ChecksumInput =>
  canonicalValue(value, new Set());

export const snapshotChecksum = (value: ChecksumInput): string => {
  if (!isCanonicalJson(value)) throw new Error(SNAPSHOT_CHECKSUM_UNCANONICAL);
  const text = canonicalSnapshotJson(value);
  return `${hex(fnv1a(text, 0x811c9dc5, false))}${hex(
    fnv1a(text, 0x9dc5811c, true),
  )}${hex(text.length)}`;
};

export const sessionSnapshotChecksum = (
  surface: Omit<SessionSnapshot, "checksum">,
): string => snapshotChecksum(surface);

const componentValues = <C extends SnapshotComponentName>(
  record: AwsSessionRecord,
  component: C,
): ComponentFields<C> => {
  const values: Record<string, unknown> = {};
  for (const key of componentKeys(component).required)
    values[key] = record[key as ComponentField];
  return values as ComponentFields<C>;
};

export const encodeSessionSnapshot = (
  records: ReadonlyArray<AwsSessionRecord>,
): SessionSnapshot => {
  const entries = records.map((record) => ({
    identitySlotKey: record.identitySlotKey,
    core: componentValues(record, "core"),
    attribution: componentValues(record, "attribution"),
    evidence: componentValues(record, "evidence"),
    tabs: componentValues(record, "tabs"),
  }));
  return {
    snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
    checksum: sessionSnapshotChecksum({
      snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
      entries,
    }),
    entries,
  };
};

export type SessionSnapshotDropReason =
  | "not-an-entry"
  | "duplicate-slot"
  | "entry-unreadable"
  | "component-unreadable"
  | CredentialSourceLoss
  | "ambiguous-repair";

type CredentialSourceLoss =
  | "dangling-credential-source"
  | "stale-credential-source-epoch"
  | "credential-source-provenance-weakened";

interface SessionSnapshotLoss {
  slot: string | null;
  component: SnapshotComponentName | null;
}

export type SessionSnapshotDropped =
  | (SessionSnapshotLoss & {
      reason: Exclude<SessionSnapshotDropReason, "ambiguous-repair">;
    })
  | (SessionSnapshotLoss & {
      reason: "ambiguous-repair";
      candidates: ReadonlyArray<ReadonlyArray<SalvageableComponent>>;
    });

export type SessionSnapshotUnreadableReason =
  | "not-a-snapshot"
  | "unknown-version"
  | "checksum-mismatch";

export type SessionSnapshotReadResult =
  | {
      readable: true;
      records: AwsSessionRecord[];
      dropped: SessionSnapshotDropped[];
    }
  | { readable: false; reason: SessionSnapshotUnreadableReason };

const FORGOTTEN: {
  attribution: ComponentFields<"attribution">;
  evidence: ComponentFields<"evidence">;
  tabs: ComponentFields<"tabs">;
} = {
  attribution: { matchedProfileName: null, matchConfidence: "unknown" },
  evidence: {
    originalProvenance: "unknown",
    credentialOrigin: "switch",
    credentialSourceProfileName: null,
    credentialSourceSlotKey: null,
    credentialSourceActivationEpoch: null,
    transitionId: null,
    confirmedAssumedAt: null,
    lastRefreshedAt: null,
  },
  tabs: { tabIds: [] },
};
const SALVAGEABLE = ["evidence", "attribution", "tabs"] as const;
export type SalvageableComponent = (typeof SALVAGEABLE)[number];

export interface SalvageSearch<T> {
  slot: string;
  order: ReadonlyArray<SalvageableComponent>;
  assemble: (retained: ReadonlySet<SalvageableComponent>) => unknown;
  admits: (candidate: unknown) => candidate is T;
}

export interface Salvage<T> {
  salvaged: T | null;
  losses: SessionSnapshotDropped[];
}

export const salvageEntry = <T>({
  slot,
  order,
  assemble,
  admits,
}: SalvageSearch<T>): Salvage<T> => {
  const admitted: { retained: SalvageableComponent[]; value: T }[] = [];
  for (let mask = 0; mask < 1 << order.length; mask += 1) {
    const retained = order.filter((_, index) => (mask >> index) % 2 === 1);
    const value = assemble(new Set(retained));
    if (admits(value)) admitted.push({ retained, value });
  }
  if (admitted.length === 0)
    return {
      salvaged: null,
      losses: [{ slot, component: null, reason: "entry-unreadable" }],
    };

  const lost = (
    kept: ReadonlyArray<SalvageableComponent>,
  ): SalvageableComponent[] =>
    order.filter((component) => !kept.includes(component)).sort();

  const most = Math.max(...admitted.map(({ retained }) => retained.length));
  const tied = admitted.filter(({ retained }) => retained.length === most);
  const shapes = new Set(tied.map(({ value }) => canonicalSnapshotJson(value)));
  if (shapes.size === 1) {
    const standing = order.filter((component) =>
      tied.some(({ retained }) => retained.includes(component)),
    );
    return {
      salvaged: tied[0].value,
      losses: lost(standing).map((component) => ({
        slot,
        component,
        reason: "component-unreadable" as const,
      })),
    };
  }

  const candidates = tied
    .map(({ retained }) => [...retained].sort())
    .sort((left, right) => (left.join() < right.join() ? -1 : 1));
  const common = order.filter((component) =>
    tied.every(({ retained }) => retained.includes(component)),
  );
  const retreat = assemble(new Set(common));
  if (!admits(retreat))
    return {
      salvaged: null,
      losses: [
        { slot, component: null, reason: "ambiguous-repair", candidates },
      ],
    };
  return {
    salvaged: retreat,
    losses: lost(common).map((component) => ({
      slot,
      component,
      reason: "ambiguous-repair" as const,
      candidates,
    })),
  };
};

interface CredentialSourceLink {
  originalProvenance?: unknown;
  credentialSourceSlotKey?: unknown;
  credentialSourceActivationEpoch?: unknown;
}

const withoutCredentialSource = <T extends CredentialSourceLink>(
  fields: T,
  activations: ReadonlyMap<string, number>,
): { fields: T; reasons: CredentialSourceLoss[] } => {
  const source = fields.credentialSourceSlotKey;
  if (typeof source !== "string") return { fields, reasons: [] };
  const activation = activations.get(source);
  const epoch = fields.credentialSourceActivationEpoch;
  const fault: CredentialSourceLoss | null =
    activation === undefined
      ? "dangling-credential-source"
      : epoch !== null && epoch !== activation
        ? "stale-credential-source-epoch"
        : null;
  if (fault === null) return { fields, reasons: [] };
  const weakened = fields.originalProvenance === "managed_role";
  return {
    fields: {
      ...fields,
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      ...(weakened ? { originalProvenance: "unknown" } : {}),
    } as T,
    reasons: weakened
      ? [fault, "credential-source-provenance-weakened"]
      : [fault],
  };
};

export interface CredentialSourceRepair {
  records: AwsSessionRecord[];
  broken: SessionSnapshotDropped[];
}

export const repairCredentialSources = (
  records: ReadonlyArray<AwsSessionRecord>,
): CredentialSourceRepair => {
  const activations = new Map<string, number>(
    records.map((record) => [record.identitySlotKey, record.activationEpoch]),
  );
  const broken: SessionSnapshotDropped[] = [];
  const repaired = records.map((record) => {
    const repair = withoutCredentialSource(record, activations);
    for (const reason of repair.reasons)
      broken.push({
        slot: record.identitySlotKey,
        component: "evidence",
        reason,
      });
    return repair.fields;
  });
  return { records: repaired, broken };
};

const readComponent = (
  raw: Record<string, unknown>,
  component: SnapshotComponentName,
): Record<string, unknown> | null => {
  const value = raw[component];
  return plain(value) && hasExactKeys(value, componentKeys(component))
    ? value
    : null;
};

interface ParsedEntry {
  slot: IdentitySlotKey;
  core: Record<string, unknown>;
  parts: Map<SalvageableComponent, Record<string, unknown>>;
}

interface EntryPass {
  parsed: ParsedEntry | null;
  losses: SessionSnapshotDropped[];
}

const parseEntry = (raw: unknown): EntryPass => {
  const slot =
    plain(raw) && typeof raw.identitySlotKey === "string"
      ? raw.identitySlotKey
      : null;
  const gone = (
    reason: Exclude<SessionSnapshotDropReason, "ambiguous-repair">,
    component: SnapshotComponentName | null = null,
  ): SessionSnapshotDropped => ({ slot, component, reason });
  if (!plain(raw) || !hasExactKeys(raw, ENTRY_KEYS) || !isIdentitySlotKey(slot))
    return { parsed: null, losses: [gone("not-an-entry")] };
  const core = readComponent(raw, "core");
  if (!core) return { parsed: null, losses: [gone("entry-unreadable")] };

  const losses: SessionSnapshotDropped[] = [];
  const parts = new Map<SalvageableComponent, Record<string, unknown>>();
  for (const component of SALVAGEABLE) {
    const part = readComponent(raw, component);
    if (part) parts.set(component, part);
    else losses.push(gone("component-unreadable", component));
  }
  return { parsed: { slot, core, parts }, losses };
};

const assembleRecord = (
  { slot, core, parts }: ParsedEntry,
  retained: ReadonlySet<SalvageableComponent>,
): unknown => ({
  identitySlotKey: slot,
  ...core,
  ...Object.fromEntries(
    SALVAGEABLE.flatMap((component) =>
      Object.entries(
        (retained.has(component) ? parts.get(component) : undefined) ??
          FORGOTTEN[component],
      ),
    ),
  ),
});

export const decodeSessionSnapshot = (
  value: unknown,
): SessionSnapshotReadResult => {
  if (!plain(value) || typeof value.snapshotVersion !== "number")
    return { readable: false, reason: "not-a-snapshot" };
  if (value.snapshotVersion !== SESSION_SNAPSHOT_SCHEMA_VERSION)
    return { readable: false, reason: "unknown-version" };
  if (
    !hasExactKeys(value, SNAPSHOT_KEYS) ||
    typeof value.checksum !== "string" ||
    !Array.isArray(value.entries)
  )
    return { readable: false, reason: "not-a-snapshot" };
  if (!isCanonicalJson(value.entries))
    return { readable: false, reason: "not-a-snapshot" };
  if (
    value.checksum !==
    sessionSnapshotChecksum({
      snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
      entries: value.entries as SessionSnapshotEntry[],
    })
  )
    return { readable: false, reason: "checksum-mismatch" };

  const claims = new Map<string, number>();
  for (const raw of value.entries)
    if (plain(raw) && typeof raw.identitySlotKey === "string")
      claims.set(
        raw.identitySlotKey,
        (claims.get(raw.identitySlotKey) ?? 0) + 1,
      );

  const passes = value.entries.map((raw): EntryPass => {
    const claimed =
      plain(raw) && typeof raw.identitySlotKey === "string"
        ? raw.identitySlotKey
        : null;
    return claimed !== null && (claims.get(claimed) ?? 0) > 1
      ? {
          parsed: null,
          losses: [
            { slot: claimed, component: null, reason: "duplicate-slot" },
          ],
        }
      : parseEntry(raw);
  });

  const activations = new Map<string, number>();
  for (const { parsed } of passes) {
    if (!parsed) continue;
    const epoch = parsed.core.activationEpoch;
    if (
      typeof epoch === "number" &&
      validateAwsSessionRecord(assembleRecord(parsed, new Set()))
    )
      activations.set(parsed.slot, epoch);
  }

  const records: AwsSessionRecord[] = [];
  for (const { parsed, losses } of passes) {
    if (!parsed) continue;
    const evidence = parsed.parts.get("evidence");
    if (evidence) {
      const repair = withoutCredentialSource(evidence, activations);
      parsed.parts.set("evidence", repair.fields);
      for (const reason of repair.reasons)
        losses.push({ slot: parsed.slot, component: "evidence", reason });
    }
    const salvage = salvageEntry({
      slot: parsed.slot,
      order: [...parsed.parts.keys()],
      assemble: (retained) => assembleRecord(parsed, retained),
      admits: validateAwsSessionRecord,
    });
    losses.push(...salvage.losses);
    if (salvage.salvaged) records.push(salvage.salvaged);
  }

  return {
    readable: true,
    records,
    dropped: passes.flatMap(({ losses }) => losses),
  };
};
