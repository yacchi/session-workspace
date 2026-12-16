import {
  organizationDisplayStatus,
  type OrganizationRecord,
  type OrganizationStatus,
} from "./organization-record";
import type { OrganizationStrength } from "./organization-document";
import { ORGANIZATION_SETTINGS_OPEN } from "./organization-gate";
import type { ProviderDiagnosticEvent } from "./provider-diagnostics";
import type { EntryDecisionFreshness } from "./entry-decision-log";
import type {
  ObservedLegacyCleanup,
  ObservedMigrationDeferral,
  SessionStoreMode,
  SessionStoreSurfaces,
  SessionStoreUnreadableReason,
} from "./session-store-report";

export interface EntryDecisionLine {
  slot: string;
  route: string;
  declineReason: string | null;
  source: string | null;
  depth: number;
  sourceCandidates: readonly string[];
  observedAt: number;
  configurationRevision: number;
  issuer: string;
  freshness: EntryDecisionFreshness;
}

export type EntryDecisionsReport =
  | { kind: "never-evaluated" }
  | { kind: "unreadable" }
  | { kind: "evaluated"; decisions: ReadonlyArray<EntryDecisionLine> };

export interface OrganizationStrengthCount {
  fixed: number;
  recommended: number;
}

export interface OrganizationReport {
  source: "setup" | "managed" | null;
  status: OrganizationStatus | null;
  approved: boolean | null;
  certificateExpiresAt: number | null;
  checkedAt: number | null;
  document: {
    settings: OrganizationStrengthCount;
    tagRules: OrganizationStrengthCount;
    providers: OrganizationStrengthCount;
    script: boolean;
  } | null;
  skipped: number;
}

export interface StateReport {
  generatedAt: number;
  loadedAt: number | null;
  product: {
    version: string;
    revision: string;
    commit: string | null;
    modified: boolean | null;
  };
  settings: {
    locale: string;
    theme: string;
    lifecycleAutomationEnabled: boolean;
    renewBeforeMinutes: number;
    autoRefreshIntervalMinutes: number;
    consoleEnhancements: readonly string[];
  } | null;
  configuration: {
    revision: number;
    profiles: number;
    usable: number;
    diagnostics: ReadonlyArray<{ code: string; count: number }>;
  } | null;
  providers: ReadonlyArray<ProviderReportLine> | null;
  organization?: OrganizationReport | null;
  iniLinks?: { tags: readonly string[]; settings: readonly string[] } | null;
  tabs: {
    open: number;
    here: string | null;
    console: ReadonlyArray<{
      id: number;
      slot: string;
      group: string | null;
    }>;
  };
  profilesOfInterest: ReadonlyArray<{
    name: string;
    usable: boolean;
    hasSource: boolean;
    route: string;
    lengthIsConfigurable: boolean;
  }>;
  store: SessionStoreSurfaces & {
    mode: SessionStoreMode;
    unreadable: SessionStoreUnreadableReason | null;
    migration: ObservedMigrationDeferral;
    cleanup: ObservedLegacyCleanup;
  };
  sessions: ReadonlyArray<{
    slot: string;
    evidenceProfile: string | null;
    evidenceConfidence: string;
    entryProfile: string | null;
    resolution: string;
    identityCandidates: number;
    status: string;
    credentialOrigin: string;
    originalProvenance: string;
    credentialSourceSlot: string | null;
    accountId: string | null;
    principal: string | null;
    expiresAt: number | null;
    expirationSource: string;
    tabs: number;
    generation: number;
    activationEpoch: number;
  }>;
  entry: EntryDecisionsReport;
  renewal: {
    paused: boolean;
    armed: number;
    refusals: number;
    unscheduled: ReadonlyArray<{ profile: string; reason: string }>;
    attention: ReadonlyArray<{
      slot: string;
      profile: string;
      reason: string;
      at: number;
    }>;
  } | null;
  lifecycle: ReadonlyArray<{ kind: string; state: string; profile: string }>;
  recoveries: ReadonlyArray<{ state: string; profile: string; slot: string }>;
  diagnostics: readonly ProviderDiagnosticEvent[];
  acts: readonly ProviderDiagnosticEvent[];
}

export interface ProviderReportLine {
  id: string;
  name: string;
  kind: string;
  enabled: boolean;
  method: string | null;
  authState: string | null;
  originsGranted: boolean | null;
  expiresAt: number | null;
  phase: string | null;
  failureCode: string | null;
  fetch: {
    lastAttemptAt: number | null;
    lastOutcome: string | null;
    lastSuccessAt: number | null;
    lastFailureCode: string | null;
  } | null;
  derivedFrom: string | null;
  tags: readonly string[];
}

const strengthCount = (
  items: ReadonlyArray<{ strength: OrganizationStrength }>,
): OrganizationStrengthCount => ({
  fixed: items.filter((item) => item.strength === "fixed").length,
  recommended: items.filter((item) => item.strength === "recommended").length,
});

export const organizationReportOf = (
  record: OrganizationRecord,
  now: number,
): OrganizationReport | null => {
  if (record.setup === null && record.status === null) return null;
  const document = record.document;
  const { consoleEnhancements = {}, ...settings } = document?.settings ?? {};
  return {
    source: record.source,
    status: organizationDisplayStatus(record, now),
    approved: record.setup?.approved ?? null,
    certificateExpiresAt: record.certificateExpiresAt,
    checkedAt: record.checkedAt,
    document:
      document === null
        ? null
        : {
            settings: strengthCount([
              ...Object.values(settings),
              ...Object.values(consoleEnhancements),
            ]),
            tagRules: strengthCount(document.tagRules ?? []),
            providers: strengthCount(document.providers ?? []),
            script: document.script !== undefined,
          },
    skipped: record.skipped.length,
  };
};

const when = (at: number | null, now: number): string => {
  if (at === null) return "—";
  const minutes = Math.round((at - now) / 60_000);
  return `${new Date(at).toISOString().slice(0, 19)}Z (${minutes >= 0 ? "+" : ""}${minutes}m)`;
};

export const renderStateReport = (report: StateReport): string => {
  const now = report.generatedAt;
  const out: string[] = [
    "session-workspace state report",
    `generated  ${new Date(now).toISOString()}`,
    `product    ${report.product.version} (${report.product.revision})`,
    `build      ${report.product.commit ?? "—"}${
      report.product.modified === null
        ? ""
        : report.product.modified
          ? "+modified"
          : ""
    }  loaded ${
      report.loadedAt === null ? "—" : new Date(report.loadedAt).toISOString()
    }`,
    "",
  ];
  const settings = report.settings;
  out.push("settings");
  out.push(
    settings
      ? `  locale ${settings.locale}  theme ${settings.theme}  lifecycle ${
          settings.lifecycleAutomationEnabled ? "on" : "off"
        }\n  renewBefore ${settings.renewBeforeMinutes}m  autoRefresh ${
          settings.autoRefreshIntervalMinutes
        }m\n  console ${settings.consoleEnhancements.join(",") || "—"}`
      : "  unreadable",
  );
  if (report.iniLinks === null) out.push("  linked —");
  else if (report.iniLinks !== undefined)
    out.push(
      `  linked tags ${report.iniLinks.tags.join(",") || "—"}  settings ${
        report.iniLinks.settings.join(",") || "—"
      }`,
    );
  out.push("");
  const configuration = report.configuration;
  out.push("configuration");
  out.push(
    configuration
      ? `  revision ${configuration.revision}  profiles ${configuration.profiles}` +
          ` (usable ${configuration.usable})\n` +
          `  diagnostics ${
            configuration.diagnostics
              .map((item) => `${item.code} x${item.count}`)
              .join(", ") || "none"
          }`
      : "  none active",
  );
  out.push("");
  const providers = report.providers;
  out.push(
    providers === null ? "providers" : `providers (${providers.length})`,
  );
  if (providers === null) out.push("  not answered");
  else if (providers.length === 0) out.push("  none");
  else {
    for (const provider of providers) {
      out.push(
        `  ${provider.name}  id ${provider.id}  kind ${provider.kind}  enabled ${provider.enabled}` +
          `  method ${provider.method ?? "—"}`,
      );
      out.push(
        `    auth ${provider.authState ?? "—"}  origins ${
          provider.originsGranted === null
            ? "—"
            : provider.originsGranted
              ? "granted"
              : "REVOKED"
        }  expires ${when(provider.expiresAt, now)}  phase ${
          provider.phase ?? "—"
        }  failure ${provider.failureCode ?? "—"}`,
      );
      out.push(
        provider.fetch === null
          ? "    fetch —"
          : `    fetch ${provider.fetch.lastOutcome ?? "—"} ${when(
              provider.fetch.lastAttemptAt,
              now,
            )}  last ok ${when(provider.fetch.lastSuccessAt, now)}  failure ${
              provider.fetch.lastFailureCode ?? "—"
            }`,
      );
      out.push(
        `    derivedFrom ${provider.derivedFrom ?? "—"}  tags ${
          provider.tags.length === 0 ? "—" : provider.tags.join(",")
        }`,
      );
    }
  }
  out.push("");
  if (ORGANIZATION_SETTINGS_OPEN) {
    const organization = report.organization;
    out.push("organization");
    if (organization === undefined || organization === null)
      out.push("  not set up");
    else {
      out.push(
        `  source ${organization.source ?? "—"}  status ${
          organization.status ?? "not read"
        }  approved ${
          organization.approved === null
            ? "—"
            : organization.approved
              ? "yes"
              : "no"
        }`,
      );
      out.push(
        `  certificate expires ${when(organization.certificateExpiresAt, now)}  checked ${when(organization.checkedAt, now)}`,
      );
      const document = organization.document;
      if (document === null) out.push("  document —");
      else {
        const { settings, tagRules, providers, script } = document;
        out.push(
          `  settings ${settings.fixed} fixed ${settings.recommended} recommended` +
            `  tag rules ${tagRules.fixed} fixed ${tagRules.recommended} recommended` +
            `  providers ${providers.fixed} fixed ${providers.recommended} recommended` +
            `  script ${script ? "yes" : "no"}`,
        );
      }
      out.push(`  skipped ${organization.skipped}`);
    }
    out.push("");
  }
  const store = report.store;
  const surface = (name: string, value: (typeof store)["a"]): string =>
    `  ${name}  ${
      value.present
        ? `v${value.formatVersion ?? "?"}/s${value.snapshotVersion ?? "?"}` +
          `  gen ${value.generation ?? "?"}  nonce ${value.commitNonce ?? "—"}` +
          `  checksum ${
            value.checksumValid === null
              ? "unchecked"
              : value.checksumValid
                ? "ok"
                : "MISMATCH"
          }  entries ${value.entryCount ?? "?"}${
            value.namedByHead ? "  (head)" : ""
          }`
        : "absent"
    }`;
  out.push("session store");
  out.push(
    `  mode ${store.mode}${
      store.unreadable === null ? "" : ` (${store.unreadable})`
    }`,
  );
  out.push(
    `  head ${
      store.head.present
        ? `${store.head.slot ?? "?"}  gen ${store.head.generation ?? "?"}` +
          `  nonce ${store.head.commitNonce ?? "—"}  checksum ${
            store.head.checksum ?? "—"
          }`
        : "absent"
    }`,
  );
  out.push(surface("A     ", store.a));
  out.push(surface("B     ", store.b));
  out.push(
    `  legacy  ${
      store.legacy.present
        ? `v${store.legacy.schemaVersion ?? "?"}  digest ${
            store.legacy.digest ?? "—"
          }  ${store.legacy.frozen ? "frozen" : "authority"}`
        : "absent"
    }`,
  );
  out.push(
    `  migration ${
      store.migration.kind === "not-observed"
        ? "not-observed"
        : `deferred ${store.migration.reason} at ${when(store.migration.at, now)}`
    }`,
  );
  out.push(
    `  cleanup ${store.cleanup.kind}${
      store.cleanup.kind === "retained-from-version"
        ? ` from ${store.cleanup.version ?? "unstated"}`
        : ""
    }`,
  );
  out.push("");
  out.push(`sessions (${report.sessions.length})`);
  for (const session of report.sessions) {
    out.push(`  ${session.slot}`);
    out.push(
      `    profile ${session.evidenceProfile ?? "—"} (${session.evidenceConfidence})` +
        `  status ${session.status}`,
    );
    out.push(
      `    entry ${session.entryProfile ?? "—"} (${session.resolution})` +
        `  candidates ${session.identityCandidates}`,
    );
    out.push(
      `    origin ${session.credentialOrigin}  provenance ${session.originalProvenance}` +
        `  gen ${session.generation}/${session.activationEpoch}  tabs ${session.tabs}` +
        (session.credentialSourceSlot
          ? `  from ${session.credentialSourceSlot}`
          : ""),
    );
    out.push(`    ${session.accountId ?? "—"}  ${session.principal ?? "—"}`);
    out.push(
      `    expires ${when(session.expiresAt, now)} (${session.expirationSource})`,
    );
  }
  out.push("");
  if (report.entry.kind === "never-evaluated")
    out.push("entry  never evaluated");
  else if (report.entry.kind === "unreadable")
    out.push("entry  unreadable (written by another build)");
  else {
    const decisions = report.entry.decisions;
    out.push(`entry (${decisions.length})`);
    for (const plan of decisions) {
      out.push(
        `  ${plan.slot}  route ${plan.route}${
          plan.declineReason ? ` (${plan.declineReason})` : ""
        }  depth ${plan.depth}`,
      );
      out.push(
        `    from ${plan.source ?? "—"}  candidates ${
          plan.sourceCandidates.join(",") || "none"
        }`,
      );
      out.push(
        `    observed ${when(plan.observedAt, now)}  config rev ${plan.configurationRevision}  issuer ${plan.issuer}`,
      );
      out.push(
        `    ${
          plan.freshness.kind === "current"
            ? "current"
            : `stale (${plan.freshness.reason})`
        }`,
      );
    }
    if (decisions.length === 0) out.push("  none");
  }
  out.push("");
  out.push(
    `tabs (${report.tabs.console.length} console, ${report.tabs.open} open)`,
  );
  out.push(`  here ${report.tabs.here ?? "—"}`);
  for (const tab of report.tabs.console)
    out.push(`    ${tab.id}  ${tab.slot}  group ${tab.group ?? "—"}`);
  if (report.tabs.console.length === 0) out.push("    none");
  out.push("");
  out.push("profiles named by those sessions");
  for (const profile of report.profilesOfInterest)
    out.push(
      `  ${profile.name}  usable ${profile.usable}  source ${profile.hasSource}\n` +
        `    route ${profile.route}  extendable ${profile.lengthIsConfigurable}`,
    );
  if (report.profilesOfInterest.length === 0) out.push("  none");
  out.push("");
  const renewal = report.renewal;
  out.push("renewal");
  out.push(
    renewal
      ? `  ${renewal.paused ? "PAUSED" : "running"}  armed ${renewal.armed}` +
          `  refusals ${renewal.refusals}\n  unscheduled ${
            renewal.unscheduled
              .map((item) => `${item.profile}=${item.reason}`)
              .join(", ") || "none"
          }`
      : "  no state",
  );
  out.push(`  attention (${renewal?.attention.length ?? 0})`);
  for (const item of renewal?.attention ?? [])
    out.push(
      `    ${when(item.at, now)}  ${item.slot}  ${item.profile}  ${item.reason}`,
    );
  if ((renewal?.attention.length ?? 0) === 0) out.push("    none");
  out.push("");
  out.push("lifecycle operations");
  for (const item of report.lifecycle)
    out.push(`  ${item.kind} ${item.state} ${item.profile}`);
  if (report.lifecycle.length === 0) out.push("  none");
  out.push("");
  out.push("recoveries");
  for (const item of report.recoveries)
    out.push(`  ${item.state} ${item.profile} ${item.slot}`);
  if (report.recoveries.length === 0) out.push("  none");
  out.push("");
  out.push(`acts (${report.acts.length}, kept across reloads)`);
  for (const event of report.acts)
    out.push(
      `  ${new Date(event.at).toISOString().slice(5, 19).replace("T", " ")}` +
        ` ${event.level} ${event.code}${event.detail ? ` ${event.detail}` : ""}` +
        `${event.count && event.count > 1 ? ` x${event.count}` : ""}`,
    );
  if (report.acts.length === 0) out.push("  none");
  out.push("");
  const utc = (x: number) => new Date(x).toISOString().slice(11, 19);
  out.push(`diagnostics (${report.diagnostics.length})`);
  for (const event of report.diagnostics) {
    const count = event.count === undefined ? "" : ` ×${event.count}`;
    const range =
      event.count !== undefined && event.firstAt !== undefined
        ? ` ${utc(event.firstAt)}–${utc(event.at)}`
        : "";
    out.push(
      `  ${utc(event.at)} ${event.level}` +
        ` ${event.area} ${event.code}${event.detail ? ` ${event.detail}` : ""}` +
        `${count}${range}`,
    );
  }
  if (report.diagnostics.length === 0) out.push("  none");
  return `${out.join("\n")}\n`;
};
