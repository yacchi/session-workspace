import { membersOf } from "./exact-keys";
import { CONSOLE_ENHANCEMENTS } from "./console-enhancements";
import { DIAGNOSTIC_CODES } from "./diagnostics";
import {
  LIFECYCLE_KINDS,
  LIFECYCLE_STATES,
  RECOVERY_STATES,
} from "./lifecycle";
import { SUPPORTED_LOCALES } from "./locale";
import {
  MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH,
  MAX_PROVIDER_DIAGNOSTIC_DETAIL_VALUE_LENGTH,
  PROVIDER_DIAGNOSTIC_DETAIL_KEYS,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticEvent,
} from "./provider-diagnostics";
import type { ProviderEntryKind } from "./provider-integration";
import type { ProviderRefreshOutcome } from "./provider-refresh";
import type { ProviderAuthState } from "./configuration-provider";
import type {
  EntryDeclineReason,
  EntryRouteKind,
  IssuerCapability,
} from "./session-projection";
import type { SessionEntryKind } from "./session-route";
import type { SessionResolutionBasis } from "./session-resolution";
import {
  CONSOLE_ENHANCEMENT_INI_KEYS,
  SETTINGS_INI_KEYS,
} from "./settings-ini";
import {
  differentiatorOf,
  type AwsSessionRecord,
  type SessionMatchConfidence,
} from "./session";
import { SWITCH_ROLE_LOOKUP_FIELDS } from "./switch-role-form";
import { THEME_PREFERENCES } from "./theme";
import type {
  ProviderAuthMethod,
  ProviderAuthPhase,
} from "../shared/provider-integration-messages";
import type {
  EntryDecisionLine,
  ProviderReportLine,
  StateReport,
} from "./state-report";

type Pseudonym =
  | "profile"
  | "provider"
  | "account"
  | "role"
  | "user"
  | "slot"
  | "tag"
  | "group"
  | "host"
  | "other";

type Treatment =
  | { readonly kind: "number" }
  | { readonly kind: "code" }
  | { readonly kind: "vocabulary"; readonly words: readonly string[] }
  | { readonly kind: "name"; readonly as: Pseudonym };

const NUMBER: Treatment = { kind: "number" };
const CODE: Treatment = { kind: "code" };
const VOCABULARY = (words: readonly string[]): Treatment => ({
  kind: "vocabulary",
  words,
});
const NAME = (as: Pseudonym): Treatment => ({ kind: "name", as });

const DETAIL_TREATMENT: Record<ProviderDiagnosticDetailKey, Treatment> = {
  attempt: NUMBER,
  branch: CODE,
  bytes: NUMBER,
  code: CODE,
  count: NUMBER,
  decision: CODE,
  elapsedMs: NUMBER,
  endpoint: CODE,
  field: VOCABULARY(SWITCH_ROLE_LOOKUP_FIELDS),
  host: NAME("host"),
  intervalMs: NUMBER,
  key: NAME("other"),
  loadedMs: NUMBER,
  observedAfter: NUMBER,
  observedBefore: NUMBER,
  oidcError: CODE,
  operation: CODE,
  order: CODE,
  phase: CODE,
  profile: NAME("profile"),
  slot: NAME("slot"),
  route: CODE,
  source: CODE,
  startedMs: NUMBER,
  status: CODE,
  tabId: NUMBER,
  tokenSource: CODE,
  version: CODE,
  via: CODE,
};

const FIXED_PROVIDER_IDS: readonly string[] = [
  "lifecycle",
  "manual",
  "popup",
  "provider-runtime",
  "session-listing",
  "session-observation",
  "session-registry",
  "storage-provider-auth",
  "switch-role",
  "transitions",
];
const AREAS: ReadonlySet<string> = new Set([
  "session",
  "auth",
  "fetch",
  "permission",
  "storage",
  "switch",
  "script",
  "popup",
]);
const LEVELS: ReadonlySet<string> = new Set(["info", "warn", "error"]);
const LOCALE_NAMES: readonly string[] = [...SUPPORTED_LOCALES, "system"];
const SETTINGS_INI_NAMES: readonly string[] = [
  ...Object.values(SETTINGS_INI_KEYS),
  ...Object.values(CONSOLE_ENHANCEMENT_INI_KEYS),
];
const MIGRATION_REASONS: readonly string[] = [
  "quota",
  "legacy-changed",
  "write-failed",
  "unstated",
];

const SESSION_STATUSES = membersOf<AwsSessionRecord["status"]>({
  active: true,
  ended: true,
  expired: true,
  inactive: true,
  stale: true,
});
const CREDENTIAL_ORIGINS = membersOf<AwsSessionRecord["credentialOrigin"]>({
  switch: true,
  issue: true,
});
const PROVENANCES = membersOf<AwsSessionRecord["originalProvenance"]>({
  original: true,
  managed_role: true,
  unknown: true,
});
const EXPIRATION_SOURCES = membersOf<AwsSessionRecord["expirationSource"]>({
  exact: true,
  "chained-timer": true,
  "visible-expired": true,
  issued: true,
  unknown: true,
});
const MATCH_CONFIDENCES = membersOf<SessionMatchConfidence>({
  confirmed: true,
  "unique-inferred": true,
  ambiguous: true,
  unknown: true,
});
const RESOLUTION_BASES = membersOf<SessionResolutionBasis>({
  "confirmed-current": true,
  "unique-identity-match": true,
  ambiguous: true,
  none: true,
});
const ENTRY_ROUTES = membersOf<EntryRouteKind>({
  "from-session": true,
  reissue: true,
  detached: true,
});
const DECLINE_REASONS = membersOf<EntryDeclineReason>({
  "identity-unresolved": true,
  "configuration-unreachable": true,
  "profile-unusable": true,
  "profile-ambiguous": true,
  "no-source-recorded": true,
  "source-not-held": true,
  "ambiguous-candidates": true,
  "issuer-unknown": true,
});
const ISSUER_CAPABILITIES = membersOf<IssuerCapability>({
  available: true,
  unavailable: true,
  unknown: true,
});
const SESSION_ENTRY_KINDS = membersOf<SessionEntryKind>({
  assignment: true,
  "assumed-from-assignment": true,
  chain: true,
  project: true,
  unreachable: true,
  unknown: true,
});
const PROVIDER_KINDS = membersOf<ProviderEntryKind>({
  s3: true,
  loopback: true,
  project: true,
});
const AUTH_METHODS = membersOf<ProviderAuthMethod>({
  "identity-center": true,
});
const AUTH_STATES = membersOf<ProviderAuthState>({
  "not-connected": true,
  connected: true,
  expired: true,
});
const AUTH_PHASES = membersOf<ProviderAuthPhase>({
  idle: true,
  preparing: true,
  "awaiting-approval": true,
  success: true,
  failure: true,
  cancelled: true,
});
const REFRESH_OUTCOMES = membersOf<ProviderRefreshOutcome>({
  ok: true,
  failed: true,
});

const CODE_SHAPE = /^[A-Za-z0-9][A-Za-z0-9_.:+/-]{0,63}$/;
const IDENTIFYING = /^arn:|\d{12}/;
const isCode = (value: string): boolean =>
  CODE_SHAPE.test(value) && !IDENTIFYING.test(value);
const isCodeList = (value: string): boolean => value.split(",").every(isCode);
const NUMBER_SHAPE = /^-?\d+$/;
const ROUTE_SHAPE = /^([a-z-]+)(?:\+\d+)?$/;
const ARN_RESOURCE = /^arn:[^:]*:[^:]*:[^:]*:[^:]*:(.+)$/;
const NOTHING = "—";

const detailForm = (value: string): string =>
  [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .replace(/\s+/g, "_");

interface Numbering {
  readonly numbers: Map<string, number>;
  readonly forms: Map<string, number>;
  count: number;
}

const createNames = () => {
  const tables = new Map<Pseudonym, Numbering>();
  const table = (as: Pseudonym): Numbering => {
    const found = tables.get(as);
    if (found !== undefined) return found;
    const created: Numbering = {
      numbers: new Map(),
      forms: new Map(),
      count: 0,
    };
    tables.set(as, created);
    return created;
  };
  const numberOf = (as: Pseudonym, value: string): number => {
    const t = table(as);
    const known = t.numbers.get(value);
    if (known !== undefined) return known;
    t.count += 1;
    t.numbers.set(value, t.count);
    const form = detailForm(value);
    if (!t.forms.has(form)) t.forms.set(form, t.count);
    return t.count;
  };
  const label = (as: Pseudonym, value: string): string =>
    `${as}-${numberOf(as, value)}`;
  const alias = (as: Pseudonym, value: string, original: string): void => {
    const t = table(as);
    const number = numberOf(as, original);
    if (!t.numbers.has(value)) t.numbers.set(value, number);
    const form = detailForm(value);
    if (!t.forms.has(form)) t.forms.set(form, number);
  };
  const existing = (as: Pseudonym, value: string): string | null => {
    const number = table(as).numbers.get(value);
    return number === undefined ? null : `${as}-${number}`;
  };
  const named = (as: Pseudonym, value: string, truncated: boolean): string => {
    if (value.length === 0) return label("other", value);
    const t = table(as);
    if (!truncated) {
      const exact = t.forms.get(value);
      return exact === undefined ? label(as, value) : `${as}-${exact}`;
    }
    const found = new Set<number>();
    for (const [form, number] of t.forms)
      if (form.startsWith(value)) found.add(number);
    const [only] = [...found];
    return found.size === 1 && only !== undefined
      ? `${as}-${only}`
      : label("other", value);
  };
  const slot = (value: string): string => {
    const differentiator = differentiatorOf(value);
    if (differentiator !== null && differentiator !== value)
      alias("slot", differentiator, value);
    return label("slot", value);
  };
  const code = (value: string): string =>
    value === NOTHING || isCode(value) ? value : label("other", value);
  const vocabulary =
    (words: readonly string[]) =>
    (value: string): string =>
      words.includes(value) ? value : label("other", value);
  const route = (value: string): string => {
    const match = ROUTE_SHAPE.exec(value);
    return match !== null &&
      (SESSION_ENTRY_KINDS as readonly string[]).includes(match[1] ?? "")
      ? value
      : label("other", value);
  };
  const keepDash =
    (fn: (value: string) => string) =>
    (value: string): string =>
      value === NOTHING ? value : fn(value);
  const nullable =
    (fn: (value: string) => string) =>
    (value: string | null): string | null =>
      value === null ? null : fn(value);
  const principal = (value: string): string => {
    if (value === NOTHING) return value;
    const resource = value.startsWith("arn:")
      ? (ARN_RESOURCE.exec(value)?.[1] ?? null)
      : value;
    if (resource === null) return label("other", value);
    const assumed = /^assumed-role\/([^/]+)\/(.+)$/.exec(resource);
    if (assumed)
      return `assumed-role/${label("role", assumed[1] ?? "")}/${label("user", assumed[2] ?? "")}`;
    const role = /^role\/(.+)$/.exec(resource);
    if (role) return `role/${label("role", role[1] ?? "")}`;
    const user = /^user\/(.+)$/.exec(resource);
    if (user) return `user/${label("user", user[1] ?? "")}`;
    const federated = /^federated-user\/(.+)$/.exec(resource);
    if (federated) return `federated-user/${label("user", federated[1] ?? "")}`;
    if (resource === "root") return "root";
    return label("other", value);
  };
  return {
    label,
    alias,
    existing,
    named,
    slot,
    code,
    vocabulary,
    route,
    keepDash,
    nullable,
    principal,
  };
};

const detailOf = (
  names: ReturnType<typeof createNames>,
  value: unknown,
): string | undefined => {
  if (typeof value !== "string") return undefined;
  const tokens = value.split(" ");
  const parts: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? "";
    const at = token.indexOf("=");
    if (at <= 0) return undefined;
    const key = token.slice(0, at);
    if (!(PROVIDER_DIAGNOSTIC_DETAIL_KEYS as readonly string[]).includes(key))
      return undefined;
    const detailKey = key as ProviderDiagnosticDetailKey;
    const raw = token.slice(at + 1);
    const truncated =
      raw.length >= MAX_PROVIDER_DIAGNOSTIC_DETAIL_VALUE_LENGTH ||
      (index === tokens.length - 1 &&
        value.length >= MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH);
    const treatment = DETAIL_TREATMENT[detailKey];
    const shown =
      treatment.kind === "number"
        ? NUMBER_SHAPE.test(raw)
          ? raw
          : names.label("other", raw)
        : treatment.kind === "code"
          ? isCodeList(raw)
            ? raw
            : names.label("other", raw)
          : treatment.kind === "vocabulary"
            ? treatment.words.includes(raw)
              ? raw
              : names.label("other", raw)
            : names.named(treatment.as, raw, truncated);
    parts.push(`${detailKey}=${shown}`);
  }
  return parts.join(" ");
};

const knownAreaAndLevel = (event: ProviderDiagnosticEvent): boolean =>
  AREAS.has(event.area) && LEVELS.has(event.level);

export const anonymizeStateReport = (report: StateReport): StateReport => {
  const names = createNames();

  const providerNumbers = new Map<string, string>();
  for (const line of report.providers ?? []) {
    names.label("provider", line.id);
    if (line.name !== line.id) names.alias("provider", line.name, line.id);
    if (!providerNumbers.has(line.name))
      providerNumbers.set(line.name, names.label("provider", line.name));
  }
  const providerIdOf = (id: string): string => {
    const known = names.existing("provider", id);
    if (known !== null) return known;
    return FIXED_PROVIDER_IDS.includes(id) ? id : names.label("other", id);
  };
  const profile = names.keepDash((value: string) =>
    names.label("profile", value),
  );
  const slot = names.keepDash(names.slot);
  const account = names.keepDash((value: string) =>
    names.label("account", value),
  );
  const tag = (value: string): string => names.label("tag", value);
  const group = names.keepDash((value: string) => names.label("group", value));

  const iniLinks =
    report.iniLinks === undefined
      ? undefined
      : report.iniLinks === null
        ? null
        : {
            tags: report.iniLinks.tags.map(tag),
            settings: report.iniLinks.settings.map(
              names.vocabulary(SETTINGS_INI_NAMES),
            ),
          };

  const providers =
    report.providers === null
      ? null
      : report.providers.map(
          (line: ProviderReportLine): ProviderReportLine => ({
            id: names.label("provider", line.id),
            name: names.label("provider", line.name),
            kind: names.vocabulary(PROVIDER_KINDS)(line.kind),
            enabled: line.enabled,
            method: names.nullable(names.vocabulary(AUTH_METHODS))(line.method),
            authState: names.nullable(names.vocabulary(AUTH_STATES))(
              line.authState,
            ),
            originsGranted: line.originsGranted,
            expiresAt: line.expiresAt,
            phase: names.nullable(names.vocabulary(AUTH_PHASES))(line.phase),
            failureCode: names.nullable(names.code)(line.failureCode),
            fetch:
              line.fetch === null
                ? null
                : {
                    lastAttemptAt: line.fetch.lastAttemptAt,
                    lastOutcome: names.nullable(
                      names.vocabulary(REFRESH_OUTCOMES),
                    )(line.fetch.lastOutcome),
                    lastSuccessAt: line.fetch.lastSuccessAt,
                    lastFailureCode: names.nullable(names.code)(
                      line.fetch.lastFailureCode,
                    ),
                  },
            derivedFrom: names.nullable(
              (value: string): string =>
                providerNumbers.get(value) ?? names.label("other", value),
            )(line.derivedFrom),
            tags: line.tags.map(tag),
          }),
        );

  const settings =
    report.settings === null
      ? null
      : {
          locale: names.vocabulary(LOCALE_NAMES)(report.settings.locale),
          theme: names.vocabulary(THEME_PREFERENCES)(report.settings.theme),
          lifecycleAutomationEnabled:
            report.settings.lifecycleAutomationEnabled,
          consoleEnhancements: report.settings.consoleEnhancements.map(
            names.vocabulary(CONSOLE_ENHANCEMENTS),
          ),
        };

  const configuration =
    report.configuration === null
      ? null
      : {
          revision: report.configuration.revision,
          profiles: report.configuration.profiles,
          usable: report.configuration.usable,
          diagnostics: report.configuration.diagnostics.map((item) => ({
            code: names.vocabulary(DIAGNOSTIC_CODES)(item.code),
            count: item.count,
          })),
        };

  const organization = report.organization;

  const store: StateReport["store"] = {
    mode: report.store.mode,
    unreadable: report.store.unreadable,
    head: report.store.head,
    a: report.store.a,
    b: report.store.b,
    legacy: report.store.legacy,
    migration:
      report.store.migration.kind === "observed"
        ? {
            kind: "observed",
            reason: names.vocabulary(MIGRATION_REASONS)(
              report.store.migration.reason,
            ),
            at: report.store.migration.at,
          }
        : report.store.migration,
    cleanup:
      report.store.cleanup.kind === "retained-from-version"
        ? {
            kind: "retained-from-version",
            version: names.nullable(names.code)(report.store.cleanup.version),
          }
        : report.store.cleanup,
  };

  const sessions = report.sessions.map(
    (session): StateReport["sessions"][number] => ({
      slot: slot(session.slot),
      evidenceProfile: names.nullable(profile)(session.evidenceProfile),
      evidenceConfidence: names.vocabulary(MATCH_CONFIDENCES)(
        session.evidenceConfidence,
      ),
      entryProfile: names.nullable(profile)(session.entryProfile),
      resolution: names.vocabulary(RESOLUTION_BASES)(session.resolution),
      identityCandidates: session.identityCandidates,
      status: names.vocabulary(SESSION_STATUSES)(session.status),
      credentialOrigin: names.vocabulary(CREDENTIAL_ORIGINS)(
        session.credentialOrigin,
      ),
      originalProvenance: names.vocabulary(PROVENANCES)(
        session.originalProvenance,
      ),
      credentialSourceSlot: names.nullable(slot)(session.credentialSourceSlot),
      accountId: names.nullable(account)(session.accountId),
      principal: names.nullable(names.principal)(session.principal),
      expiresAt: session.expiresAt,
      expirationSource: names.vocabulary(EXPIRATION_SOURCES)(
        session.expirationSource,
      ),
      tabs: session.tabs,
      generation: session.generation,
      activationEpoch: session.activationEpoch,
    }),
  );

  const entry: StateReport["entry"] =
    report.entry.kind === "evaluated"
      ? {
          kind: "evaluated",
          decisions: report.entry.decisions.map(
            (line): EntryDecisionLine => ({
              slot: slot(line.slot),
              route: names.vocabulary(ENTRY_ROUTES)(line.route),
              declineReason: names.nullable(names.vocabulary(DECLINE_REASONS))(
                line.declineReason,
              ),
              source: names.nullable(slot)(line.source),
              depth: line.depth,
              sourceCandidates: line.sourceCandidates.map((value) =>
                slot(value),
              ),
              observedAt: line.observedAt,
              configurationRevision: line.configurationRevision,
              issuer: names.vocabulary(ISSUER_CAPABILITIES)(line.issuer),
              freshness: line.freshness,
            }),
          ),
        }
      : report.entry;

  const tabs: StateReport["tabs"] = {
    open: report.tabs.open,
    here: names.nullable(slot)(report.tabs.here),
    console: report.tabs.console.map((tab) => ({
      id: tab.id,
      slot: slot(tab.slot),
      group: names.nullable(group)(tab.group),
    })),
  };

  const profilesOfInterest = report.profilesOfInterest.map(
    (item): StateReport["profilesOfInterest"][number] => ({
      name: profile(item.name),
      usable: item.usable,
      hasSource: item.hasSource,
      route: names.route(item.route),
      lengthIsConfigurable: item.lengthIsConfigurable,
    }),
  );

  const lifecycle = report.lifecycle.map((item) => ({
    kind: names.vocabulary(LIFECYCLE_KINDS)(item.kind),
    state: names.vocabulary(LIFECYCLE_STATES)(item.state),
    profile: profile(item.profile),
  }));

  const recoveries = report.recoveries.map((item) => ({
    state: names.vocabulary(RECOVERY_STATES)(item.state),
    profile: profile(item.profile),
    slot: slot(item.slot),
  }));

  const eventOf = (
    event: ProviderDiagnosticEvent,
  ): ProviderDiagnosticEvent | null => {
    if (!knownAreaAndLevel(event)) return null;
    const detail = detailOf(names, event.detail);
    return {
      at: event.at,
      ...(event.firstAt === undefined ? {} : { firstAt: event.firstAt }),
      providerId: providerIdOf(event.providerId),
      area: event.area,
      level: event.level,
      code: names.code(event.code),
      ...(detail === undefined ? {} : { detail }),
      ...(event.count === undefined ? {} : { count: event.count }),
    };
  };
  const acts = report.acts.flatMap((event) => {
    const kept = eventOf(event);
    return kept === null ? [] : [kept];
  });
  const diagnostics = report.diagnostics.flatMap((event) => {
    const kept = eventOf(event);
    return kept === null ? [] : [kept];
  });

  const anonymized = {
    generatedAt: report.generatedAt,
    loadedAt: report.loadedAt,
    product: report.product,
    worker: report.worker,
    serviceWorker: report.serviceWorker,
    settings,
    configuration,
    providers,
    organization,
    iniLinks,
    tabs,
    profilesOfInterest,
    store,
    sessions,
    entry,
    lifecycle,
    recoveries,
    diagnostics,
    acts,
  } satisfies { [K in keyof StateReport]-?: unknown };
  return anonymized;
};
