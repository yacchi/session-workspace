import type { StateReport } from "../src/domain/state-report";

export const DIFFERENTIATOR = "444444444444-quartzslot";
export const SLOT = `console.aws.amazon.com|${DIFFERENTIATOR}`;
export const LONG_PROFILE =
  "quartz-lantern-admin-with-a-very-long-name-that-goes-past-sixty-four-characters";

export const blankReport = (): StateReport => ({
  generatedAt: 1_800_000_000_000,
  loadedAt: null,
  product: {
    version: "1.2.3",
    revision: "rev-9",
    commit: null,
    modified: null,
  },
  worker: "answering",
  serviceWorker: "present",
  settings: null,
  configuration: null,
  providers: [],
  tabs: { open: 0, here: null, console: [] },
  profilesOfInterest: [],
  store: {
    mode: "snapshot",
    unreadable: null,
    head: {
      present: false,
      slot: null,
      generation: null,
      commitNonce: null,
      checksum: null,
    },
    a: {
      present: false,
      formatVersion: null,
      snapshotVersion: null,
      generation: null,
      commitNonce: null,
      checksumValid: null,
      entryCount: null,
      namedByHead: false,
    },
    b: {
      present: false,
      formatVersion: null,
      snapshotVersion: null,
      generation: null,
      commitNonce: null,
      checksumValid: null,
      entryCount: null,
      namedByHead: false,
    },
    legacy: {
      present: false,
      schemaVersion: null,
      digest: null,
      frozen: false,
    },
    migration: { kind: "not-observed" },
    cleanup: { kind: "not-observed" },
  },
  sessions: [],
  entry: { kind: "never-evaluated" },
  lifecycle: [],
  recoveries: [],
  diagnostics: [],
  acts: [],
});

export const namedReport = (): StateReport => ({
  ...blankReport(),
  settings: {
    locale: "en",
    theme: "dark",
    lifecycleAutomationEnabled: true,
    consoleEnhancements: [],
  },
  iniLinks: { tags: ["marigold-team"], settings: ["theme"] },
  providers: [
    {
      id: "quartz-lantern",
      name: "Quartz Lantern Corp",
      kind: "s3",
      enabled: true,
      method: null,
      authState: "signed-in",
      originsGranted: true,
      expiresAt: null,
      phase: null,
      failureCode: null,
      fetch: null,
      derivedFrom: "quartz-session",
      tags: ["marigold-team"],
    },
  ],
  tabs: {
    open: 2,
    here: SLOT,
    console: [{ id: 7, slot: SLOT, group: "Marigold Team" }],
  },
  profilesOfInterest: [
    {
      name: "quartz-lantern-admin",
      usable: true,
      hasSource: false,
      route: "assignment",
      lengthIsConfigurable: false,
    },
    {
      name: LONG_PROFILE,
      usable: true,
      hasSource: false,
      route: "assignment",
      lengthIsConfigurable: false,
    },
  ],
  sessions: [
    {
      slot: SLOT,
      evidenceProfile: "quartz-lantern-admin",
      evidenceConfidence: "confirmed",
      entryProfile: "quartz-lantern-admin",
      resolution: "exact",
      identityCandidates: 1,
      status: "active",
      credentialOrigin: "issue",
      originalProvenance: "issue",
      credentialSourceSlot: null,
      accountId: "444444444444",
      principal:
        "arn:aws:sts::444444444444:assumed-role/QuartzRole/quartz.person@example.com",
      expiresAt: 1_800_000_900_000,
      expirationSource: "issued",
      tabs: 1,
      generation: 3,
      activationEpoch: 2,
    },
  ],
  entry: {
    kind: "evaluated",
    decisions: [
      {
        slot: SLOT,
        route: "from-session",
        declineReason: null,
        source: SLOT,
        depth: 1,
        sourceCandidates: [SLOT],
        observedAt: 1_800_000_000_000,
        configurationRevision: 4,
        issuer: "available",
        freshness: { kind: "current" },
      },
    ],
  },
  lifecycle: [
    { kind: "switch", state: "pending", profile: "quartz-lantern-admin" },
  ],
  recoveries: [
    { state: "expired", profile: "quartz-lantern-admin", slot: SLOT },
  ],
  diagnostics: [
    {
      at: 1_800_000_000_000,
      providerId: "quartz-lantern",
      area: "fetch",
      level: "error",
      code: "SOURCE_FETCH_FAILED",
      detail:
        "profile=quartz-lantern-admin host=quartz-bucket.example.com source=s3 status=denied",
    },
    {
      at: 1_800_000_000_100,
      providerId: "switch-role",
      area: "switch",
      level: "info",
      code: "CONSOLE_SESSION_LANDED",
      detail: `profile=${LONG_PROFILE.slice(0, 64)} slot=${DIFFERENTIATOR} count=2 observedBefore=1800000000000 observedAfter=1800000000100`,
    },
    {
      at: 1_800_000_000_200,
      providerId: "popup",
      area: "popup",
      level: "warn",
      code: "POPUP_NOTE",
      detail: "a note marigold-team@example.com not a pair",
    },
  ],
  acts: [
    {
      at: 1_800_000_000_300,
      providerId: "switch-role",
      area: "switch",
      level: "info",
      code: "SWITCH_ROLE_REPLACING",
      detail: "profile=quartz-lantern-admin count=1 order=newest-first",
    },
  ],
});
