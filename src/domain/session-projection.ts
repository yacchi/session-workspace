import {
  identifiedProfileName,
  normalizedPrincipal,
  roleSessionNameOf,
  isUserPrincipal,
  sessionInstanceRef,
  sourceInstanceOf,
  sourceSlotKeyOf,
  type AwsSessionRecord,
  type IdentitySlotKey,
  type SessionInstanceRef,
  type SessionSourceRef,
} from "./session";
import {
  resolveSessionProfile,
  type ProfileIdentity,
  type SessionResolution,
} from "./session-resolution";

export type Attribution =
  | { resolution: "unconfirmed"; profileName: null }
  | { resolution: "resolved"; profileName: string }
  | { resolution: "outside-configuration"; profileName: string };

export interface SessionAttributionView {
  of(
    record: Pick<AwsSessionRecord, "matchConfidence" | "matchedProfileName">,
  ): Attribution;
}
export const attributionAgainst = (
  configuredProfileNames: ReadonlySet<string>,
): SessionAttributionView => ({
  of: (record) => {
    const confirmed = identifiedProfileName(record);
    if (confirmed === null)
      return { profileName: null, resolution: "unconfirmed" };
    return {
      profileName: confirmed,
      resolution: configuredProfileNames.has(confirmed)
        ? "resolved"
        : "outside-configuration",
    };
  },
});

export interface TransitionEvidence {
  transitionId: string | null;
  confirmedAssumedAt: number | null;
  method: AwsSessionRecord["credentialOrigin"];
  source: SessionSourceRef | null;
  sourceProfileName: string | null;
  provenance: AwsSessionRecord["originalProvenance"];
}
export const transitionEvidenceOf = (
  record: Pick<
    AwsSessionRecord,
    | "transitionId"
    | "confirmedAssumedAt"
    | "credentialOrigin"
    | "credentialSourceSlotKey"
    | "credentialSourceActivationEpoch"
    | "credentialSourceProfileName"
    | "originalProvenance"
  >,
): TransitionEvidence => ({
  transitionId: record.transitionId,
  confirmedAssumedAt: record.confirmedAssumedAt,
  method: record.credentialOrigin,
  source: sourceInstanceOf({
    credentialSourceSlotKey: record.credentialSourceSlotKey ?? null,
    credentialSourceActivationEpoch:
      record.credentialSourceActivationEpoch ?? null,
  }),
  sourceProfileName: record.credentialSourceProfileName,
  provenance: record.originalProvenance,
});
export type EntryRouteKind = "from-session" | "reissue" | "detached";
export type EntryDeclineReason =
  | "identity-unresolved"
  | "configuration-unreachable"
  | "profile-unusable"
  | "profile-ambiguous"
  | "no-source-recorded"
  | "source-not-held"
  | "ambiguous-candidates"
  | "issuer-unknown";

export type IssuerCapability = "available" | "unavailable" | "unknown";
export interface IssuerCapabilityObservation {
  capability: IssuerCapability;
  observedAt: number | null;
  expiresAt: number | null;
}

export const ISSUER_OBSERVATION_TTL_MS = 5 * 60 * 1000;

export interface EntryPlanDecision {
  observedAt: number;
  configurationRevision: number;
  target: SessionInstanceRef;
  sourceCandidates: SessionInstanceRef[];
  route: EntryRouteKind;
  declineReason: EntryDeclineReason | null;
  issuer: IssuerCapabilityObservation;
}

export interface EntryPlan {
  target: SessionInstanceRef;
  route: EntryRouteKind;
  resolution: SessionResolution;
  source: SessionInstanceRef | null;
  depth: number;
  declineReason: EntryDeclineReason | null;
  decision: EntryPlanDecision;
}

export interface EntryPlanInput {
  observedAt: number;
  configurationRevision: number;
  profileIdentities: ReadonlyArray<ProfileIdentity>;
  usableProfileNames: ReadonlySet<string>;
  issuerCapabilitiesByProfile: ReadonlyMap<string, IssuerCapabilityObservation>;
}

const NEVER_ASKED: IssuerCapabilityObservation = {
  capability: "unknown",
  observedAt: null,
  expiresAt: null,
};

const held = (record: AwsSessionRecord): boolean =>
  record.status === "active" || record.status === "expired";

export const entryPlansOf = (
  records: ReadonlyArray<AwsSessionRecord>,
  input: EntryPlanInput,
): Map<IdentitySlotKey, EntryPlan> => {
  const routed = new Map<IdentitySlotKey, EntryPlan>();
  const decide = (
    record: AwsSessionRecord,
  ): Omit<EntryPlan, "depth" | "decision"> & {
    sourceCandidates: SessionInstanceRef[];
    issuer: IssuerCapabilityObservation;
  } => {
    const target = sessionInstanceRef(record);
    const resolution = resolveSessionProfile(
      record.identity,
      record,
      input.profileIdentities,
    );
    const evidence = transitionEvidenceOf(record);
    const sourceCandidates = records
      .filter(
        (candidate) =>
          evidence.source !== null &&
          candidate.identitySlotKey === sourceSlotKeyOf(evidence.source) &&
          held(candidate),
      )
      .map(sessionInstanceRef);
    const issuer =
      resolution.entryProfileName === null
        ? NEVER_ASKED
        : (input.issuerCapabilitiesByProfile.get(resolution.entryProfileName) ??
          NEVER_ASKED);
    const detached = (
      declineReason: EntryDeclineReason,
    ): Omit<EntryPlan, "depth" | "decision"> & {
      sourceCandidates: SessionInstanceRef[];
      issuer: IssuerCapabilityObservation;
    } => ({
      target,
      route: "detached",
      resolution,
      source: null,
      declineReason,
      sourceCandidates,
      issuer,
    });
    const noWayThroughTheSource = (
      declineReason: EntryDeclineReason,
    ): ReturnType<typeof detached> =>
      detached(
        issuer.capability === "unavailable" ? declineReason : "issuer-unknown",
      );
    if (resolution.basis === "ambiguous") return detached("profile-ambiguous");
    if (resolution.entryProfileName === null)
      return detached(
        resolution.historicalProfileName === null
          ? "identity-unresolved"
          : "configuration-unreachable",
      );
    if (!input.usableProfileNames.has(resolution.entryProfileName))
      return detached("profile-unusable");
    if (issuer.capability === "available" || evidence.method === "issue")
      return {
        target,
        route: "reissue",
        resolution,
        source: null,
        declineReason: null,
        sourceCandidates,
        issuer,
      };
    if (evidence.source === null)
      return noWayThroughTheSource("no-source-recorded");
    if (sourceCandidates.length === 0)
      return noWayThroughTheSource("source-not-held");
    if (sourceCandidates.length > 1)
      return noWayThroughTheSource("ambiguous-candidates");
    return {
      target,
      route: "from-session",
      resolution,
      source: sourceCandidates[0],
      declineReason: null,
      sourceCandidates,
      issuer,
    };
  };
  const decided = new Map(
    records.map((record) => [record.identitySlotKey, decide(record)]),
  );
  const depthOf = (key: IdentitySlotKey): number => {
    const seen = new Set<IdentitySlotKey>([key]);
    let at = key;
    let depth = 0;
    for (;;) {
      const source = decided.get(at)?.source ?? null;
      if (source === null || seen.has(source.identitySlotKey)) return depth;
      seen.add(source.identitySlotKey);
      at = source.identitySlotKey;
      depth += 1;
    }
  };
  for (const key of sessionTreeOf(records).keys()) {
    const plan = decided.get(key);
    if (!plan) continue;
    const { sourceCandidates, issuer, ...rest } = plan;
    routed.set(key, {
      ...rest,
      depth: depthOf(key),
      decision: {
        observedAt: input.observedAt,
        configurationRevision: input.configurationRevision,
        target: rest.target,
        sourceCandidates,
        route: rest.route,
        declineReason: rest.declineReason,
        issuer,
      },
    });
  }
  return routed;
};

export const provenanceHintsOf = (
  records: ReadonlyArray<AwsSessionRecord>,
): Map<IdentitySlotKey, IdentitySlotKey | null> => {
  const open = records.filter((record) => record.status === "active");
  const usersByName = new Map<string, IdentitySlotKey[]>();
  for (const record of open) {
    if (!isUserPrincipal(record.identity.principal)) continue;
    const name = normalizedPrincipal(record.identity.principal);
    if (name)
      usersByName.set(name, [
        ...(usersByName.get(name) ?? []),
        record.identitySlotKey,
      ]);
  }
  return new Map(
    records.map((record) => {
      const taken = roleSessionNameOf(record.identity.principal);
      const candidates = taken ? (usersByName.get(taken) ?? []) : [];
      return [
        record.identitySlotKey,
        candidates.length === 1 && candidates[0] !== record.identitySlotKey
          ? candidates[0]
          : null,
      ];
    }),
  );
};

const ROOT_BUCKET = "";

const byArrivalThenSlot = (
  left: Pick<AwsSessionRecord, "arrivalOrdinal" | "identitySlotKey">,
  right: Pick<AwsSessionRecord, "arrivalOrdinal" | "identitySlotKey">,
): number =>
  left.arrivalOrdinal - right.arrivalOrdinal ||
  left.identitySlotKey.localeCompare(right.identitySlotKey);
const byArrival = (
  records: ReadonlyArray<AwsSessionRecord>,
): AwsSessionRecord[] => [...records].sort(byArrivalThenSlot);

export interface SessionTreePlace {
  parentSlotKey: IdentitySlotKey | null;
  depth: number;
  firstSeenOrder: number;
  siblingOrder: number;
}

export const sessionTreeOf = (
  records: ReadonlyArray<AwsSessionRecord>,
): Map<IdentitySlotKey, SessionTreePlace> => {
  const hints = provenanceHintsOf(records);
  const bySlot = new Map(
    records.map((record) => [record.identitySlotKey, record]),
  );
  const parentOf = (key: IdentitySlotKey): IdentitySlotKey | null => {
    const record = bySlot.get(key);
    if (!record) return null;
    const source = transitionEvidenceOf(record).source;
    const recorded = source === null ? null : sourceSlotKeyOf(source);
    if (recorded !== null && bySlot.has(recorded)) return recorded;
    const hinted = hints.get(key) ?? null;
    return hinted !== null && bySlot.has(hinted) ? hinted : null;
  };
  const depthOf = (key: IdentitySlotKey): number => {
    const seen = new Set<IdentitySlotKey>([key]);
    let at = key;
    let depth = 0;
    for (;;) {
      const parent = parentOf(at);
      if (parent === null || seen.has(parent)) return depth;
      seen.add(parent);
      at = parent;
      depth += 1;
    }
  };
  const ordered = byArrival(records);
  const firstSeenOrder = new Map(
    ordered.map((record, index) => [record.identitySlotKey, index]),
  );
  const siblingCounts = new Map<string, number>();
  const children = new Map<string, IdentitySlotKey[]>();
  const placeOf = new Map<IdentitySlotKey, SessionTreePlace>();
  for (const record of ordered) {
    const parentSlotKey = parentOf(record.identitySlotKey);
    const bucket = parentSlotKey ?? ROOT_BUCKET;
    const siblingOrder = siblingCounts.get(bucket) ?? 0;
    siblingCounts.set(bucket, siblingOrder + 1);
    children.set(bucket, [
      ...(children.get(bucket) ?? []),
      record.identitySlotKey,
    ]);
    placeOf.set(record.identitySlotKey, {
      parentSlotKey,
      depth: depthOf(record.identitySlotKey),
      firstSeenOrder: firstSeenOrder.get(record.identitySlotKey) as number,
      siblingOrder,
    });
  }
  const places = new Map<IdentitySlotKey, SessionTreePlace>();
  const arrivalOf = new Map(
    records.map((record) => [record.identitySlotKey, record]),
  );
  const inOrder = (keys: ReadonlyArray<IdentitySlotKey>): IdentitySlotKey[] =>
    [...keys]
      .map((key) => arrivalOf.get(key) as AwsSessionRecord)
      .sort(byArrivalThenSlot)
      .map((record) => record.identitySlotKey);
  const walk = (key: IdentitySlotKey): void => {
    if (places.has(key)) return;
    places.set(key, placeOf.get(key) as SessionTreePlace);
    for (const child of inOrder(children.get(key) ?? [])) walk(child);
  };
  for (const key of inOrder(children.get(ROOT_BUCKET) ?? [])) walk(key);
  for (const record of ordered) walk(record.identitySlotKey);
  return places;
};
