import {
  organizationReportOf,
  type EntryDecisionsReport,
  type StateReport,
} from "../domain/state-report";
import {
  ORGANIZATION_STORAGE_KEY,
  parseOrganizationRecord,
} from "../domain/organization-record";
import { ORGANIZATION_SETTINGS_OPEN } from "../domain/organization-gate";
import type { ProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import {
  sessionRouteLabel,
  sessionRouteOf,
  type RoutableGraph,
} from "../domain/session-route";
import { identifiedProfileName } from "../domain/session";
import {
  resolveSessionProfile,
  type ProfileIdentity,
} from "../domain/session-resolution";
import {
  observedLegacyCleanup,
  observedMigrationDeferral,
  type SessionStoreInspectionPort,
} from "../domain/session-store-report";
import {
  entryDecisionFreshnessOf,
  validateEntryDecisionLog,
} from "../domain/entry-decision-log";

const LOCAL_KEYS = {
  settings: "settings.ui",
  configuration: "configuration.active",
  loadedAt: "extension.loadedAt",
  acts: "session.acts",
  lifecycle: "lifecycle.pending",
  entryDecisions: "session.entryDecisions",
} as const;
const SESSION_KEYS = {
  renewal: "session.renewalRuntime",
  renewalOperations: "renewal.operations",
  recovery: "session.recovery",
  lastConsoleSlot: "session.lastConsoleSlot",
  diagnostics: "configuration.provider.diagnostics",
} as const;

export interface StateReportArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown, fallback = "—"): string =>
  typeof value === "string" ? value : fallback;
const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;
const attentionSlot = (subject: unknown): string | null => {
  if (!plain(subject)) return null;
  if (plain(subject.ref) && typeof subject.ref.identitySlotKey === "string")
    return subject.ref.identitySlotKey;
  return typeof subject.identitySlotKey === "string"
    ? subject.identitySlotKey
    : null;
};

export const collectStateReport = async (input: {
  local: StateReportArea;
  session: StateReportArea;
  product: StateReport["product"];
  now: () => number;
  tabs?: () => Promise<StateReport["tabs"]>;
  providers?: () => Promise<StateReport["providers"]>;
  iniLinks?: () => Promise<StateReport["iniLinks"]>;
  inspectStore: SessionStoreInspectionPort;
}): Promise<StateReport> => {
  const empty: Record<string, unknown> = {};
  const [localRead, session, store] = await Promise.all([
    input.local
      .get([
        ...Object.values(LOCAL_KEYS),
        ...(ORGANIZATION_SETTINGS_OPEN ? [ORGANIZATION_STORAGE_KEY] : []),
      ])
      .catch(() => null),
    input.session.get(Object.values(SESSION_KEYS)).catch(() => empty),
    input.inspectStore.inspect(input.now()),
  ]);
  const local = localRead ?? empty;
  const tabs = await (input.tabs?.() ??
    Promise.resolve({ open: 0, here: null, console: [] }));
  const providers = await (input.providers?.() ?? Promise.resolve(null)).catch(
    () => null,
  );
  const readIniLinks = input.iniLinks;
  const iniLinks = readIniLinks
    ? await Promise.resolve()
        .then(() => readIniLinks())
        .catch(() => null)
    : undefined;
  const rawSettings = local[LOCAL_KEYS.settings];
  const active = local[LOCAL_KEYS.configuration] as
    | {
        revision: number;
        graph: {
          profilesByName: Record<
            string,
            {
              usable?: boolean;
              sourceProfileName?: string | null;
              identityCenterBase?: unknown;
              accountRef?: string;
              roleName?: string;
            }
          >;
          diagnostics: ReadonlyArray<{ code: string }>;
        };
      }
    | undefined;
  const records = store.records;
  const profiles = active?.graph?.profilesByName ?? {};
  const identities: ProfileIdentity[] = Object.entries(profiles).map(
    ([profileName, profile]) => ({
      profileName,
      accountRef: profile.accountRef ?? null,
      roleName: profile.roleName ?? null,
    }),
  );

  const tally = new Map<string, number>();
  for (const item of active?.graph?.diagnostics ?? [])
    tally.set(item.code, (tally.get(item.code) ?? 0) + 1);

  const named = [
    ...new Set(
      records
        .map(identifiedProfileName)
        .filter((name): name is string => name !== null),
    ),
  ];

  const rawDecisions = local[LOCAL_KEYS.entryDecisions];
  const heldInstances = records.map((record) => ({
    identitySlotKey: record.identitySlotKey,
    activationEpoch: record.activationEpoch,
  }));
  const entry: EntryDecisionsReport = validateEntryDecisionLog(rawDecisions)
    ? {
        kind: "evaluated",
        decisions: rawDecisions.decisions.map((decision) => ({
          slot: String(decision.target.identitySlotKey),
          route: decision.route,
          declineReason: decision.declineReason,
          source: decision.source?.identitySlotKey ?? null,
          depth: decision.depth,
          sourceCandidates: decision.sourceCandidates.map((candidate) =>
            String(candidate.identitySlotKey),
          ),
          observedAt: decision.observedAt,
          configurationRevision: decision.configurationRevision,
          issuer: decision.issuer,
          freshness: entryDecisionFreshnessOf(decision, {
            heldInstances,
            configurationRevision: active ? count(active.revision) : null,
            now: input.now(),
          }),
        })),
      }
    : rawDecisions === undefined
      ? { kind: "never-evaluated" }
      : { kind: "unreadable" };

  const renewal = session[SESSION_KEYS.renewal];
  const attention = list(
    plain(session[SESSION_KEYS.renewalOperations])
      ? (session[SESSION_KEYS.renewalOperations] as Record<string, unknown>)
          .attention
      : null,
  );
  const recovery = session[SESSION_KEYS.recovery];
  const lifecycle = local[LOCAL_KEYS.lifecycle];
  const diagnostics = list(
    session[SESSION_KEYS.diagnostics],
  ) as ProviderDiagnosticEvent[];

  return {
    generatedAt: input.now(),
    store: {
      mode: store.mode,
      unreadable: store.unreadable,
      ...store.surfaces,
      migration: observedMigrationDeferral(diagnostics),
      cleanup: observedLegacyCleanup(diagnostics),
    },
    loadedAt:
      typeof local[LOCAL_KEYS.loadedAt] === "number"
        ? (local[LOCAL_KEYS.loadedAt] as number)
        : null,
    product: input.product,
    settings: plain(rawSettings)
      ? {
          locale: text(rawSettings.locale, "system"),
          theme: text(rawSettings.theme, "system"),
          lifecycleAutomationEnabled:
            rawSettings.lifecycleAutomationEnabled !== false,
          renewBeforeMinutes: count(rawSettings.renewBeforeMinutes),
          autoRefreshIntervalMinutes: count(
            rawSettings.autoRefreshIntervalMinutes,
          ),
          consoleEnhancements: plain(rawSettings.consoleEnhancements)
            ? Object.keys(rawSettings.consoleEnhancements).filter(
                (name) =>
                  (rawSettings.consoleEnhancements as Record<string, unknown>)[
                    name
                  ] === true,
              )
            : [],
        }
      : null,
    configuration: active
      ? {
          revision: count(active.revision),
          profiles: Object.keys(profiles).length,
          usable: Object.values(profiles).filter((profile) => profile.usable)
            .length,
          diagnostics: [...tally].map(([code, times]) => ({
            code,
            count: times,
          })),
        }
      : null,
    providers,
    ...(input.iniLinks ? { iniLinks } : {}),
    ...(ORGANIZATION_SETTINGS_OPEN
      ? {
          organization: organizationReportOf(
            parseOrganizationRecord(local[ORGANIZATION_STORAGE_KEY]),
            input.now(),
          ),
        }
      : {}),
    tabs,
    profilesOfInterest: named.map((name) => {
      const profile = profiles[name];
      const route = sessionRouteOf(
        (active?.graph ?? { profilesByName: {} }) as RoutableGraph,
        name,
      );
      return {
        name,
        usable: Boolean(profile?.usable),
        hasSource: Boolean(profile?.sourceProfileName),
        route: sessionRouteLabel(route),
        lengthIsConfigurable: route.lengthIsConfigurable,
      };
    }),
    sessions: records.map((record) => {
      const resolution = resolveSessionProfile(
        record.identity,
        record,
        identities,
      );
      return {
        slot: String(record.identitySlotKey),
        evidenceProfile: record.matchedProfileName,
        evidenceConfidence: record.matchConfidence,
        entryProfile: resolution.entryProfileName,
        resolution: resolution.basis,
        identityCandidates: resolution.candidateCount,
        status: record.status,
        credentialOrigin: record.credentialOrigin,
        originalProvenance: record.originalProvenance,
        credentialSourceSlot: record.credentialSourceSlotKey ?? null,
        accountId: record.identity?.accountId ?? null,
        principal: record.identity?.principal ?? null,
        expiresAt: record.expiresAt,
        expirationSource: record.expirationSource,
        tabs: record.tabIds?.length ?? 0,
        generation: record.generation,
        activationEpoch: record.activationEpoch,
      };
    }),
    entry,
    renewal: plain(renewal)
      ? {
          paused: renewal.paused === true,
          armed: list(renewal.entries).length,
          refusals: list(renewal.refusals).length,
          unscheduled: list(renewal.unscheduled).map((item) => ({
            profile: text(plain(item) ? item.profileName : null),
            reason: text(plain(item) ? item.reason : null),
          })),
          attention: attention.map((item) => ({
            slot: text(plain(item) ? attentionSlot(item.subject) : null),
            profile: text(plain(item) ? item.profileName : null),
            reason: text(plain(item) ? item.reason : null),
            at: count(plain(item) ? item.recordedAt : null),
          })),
        }
      : null,
    lifecycle: list(plain(lifecycle) ? lifecycle.items : null).map((item) => ({
      kind: text(plain(item) ? item.kind : null),
      state: text(plain(item) ? item.state : null),
      profile: text(plain(item) ? item.targetProfileName : null),
    })),
    recoveries: list(plain(recovery) ? recovery.recoveries : null).map(
      (item) => ({
        state: text(plain(item) ? item.state : null),
        profile: text(plain(item) ? item.targetProfileName : null),
        slot: text(plain(item) ? item.targetIdentitySlotKey : null),
      }),
    ),
    diagnostics,
    acts: list(local[LOCAL_KEYS.acts]) as ProviderDiagnosticEvent[],
  };
};
