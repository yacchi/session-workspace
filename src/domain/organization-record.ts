import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "./console-enhancements";
import { hasExactKeys, keysOf } from "./exact-keys";
import {
  ORGANIZATION_PROVIDER_ID_PREFIX,
  ORGANIZATION_SETTING_KEYS,
  validateOrganizationDocument,
  type OrganizationDocument,
  type OrganizationSettingKey,
  type OrganizationStrength,
} from "./organization-document";
import {
  sameOrganizationLocation,
  validateOrganizationLocation,
  type OrganizationLocation,
} from "./organization-location";
import {
  validateProviderEntry,
  validateProviderEntryId,
  type ProviderEntry,
} from "./provider-integration";
import {
  DEFAULT_UI_SETTINGS,
  validateTagRules,
  validateUiSettings,
  type TagRule,
} from "./ui-settings";

export const ORGANIZATION_STORAGE_KEY = "organization.state";

const ORGANIZATION_STATUSES = [
  "waiting-for-sign-in",
  "not-assigned",
  "permission-set-ambiguous",
  "unreadable",
  "no-document",
  "document-invalid",
  "document-newer",
  "awaiting-review",
  "applied",
] as const;
export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number];

export interface OrganizationSetup {
  providerId: string;
  location: OrganizationLocation;
  approved: boolean;
}

export interface OrganizationLedger {
  settings: Partial<Record<OrganizationSettingKey, unknown>>;
  consoleEnhancements: Partial<Record<ConsoleEnhancement, boolean>>;
  tagRules: Record<string, TagRule>;
  providers: Record<string, ProviderEntry>;
}

export interface OrganizationRecord {
  version: 1;
  setup: OrganizationSetup | null;
  source: "setup" | "managed" | null;
  status: OrganizationStatus | null;
  checkedAt: number | null;
  policyLocation: OrganizationLocation | null;
  document: OrganizationDocument | null;
  ledger: OrganizationLedger;
  skipped: string[];
  discovered?: OrganizationLocation[];
  declined?: OrganizationLocation[];
}

export const EMPTY_ORGANIZATION_LEDGER: OrganizationLedger = {
  settings: {},
  consoleEnhancements: {},
  tagRules: {},
  providers: {},
};

export const EMPTY_ORGANIZATION_RECORD: OrganizationRecord = {
  version: 1,
  setup: null,
  source: null,
  status: null,
  checkedAt: null,
  policyLocation: null,
  document: null,
  ledger: EMPTY_ORGANIZATION_LEDGER,
  skipped: [],
};

const RECORD_KEYS = keysOf<OrganizationRecord>({
  version: "required",
  setup: "required",
  source: "required",
  status: "required",
  checkedAt: "required",
  policyLocation: "required",
  document: "required",
  ledger: "required",
  skipped: "required",
  discovered: "optional",
  declined: "optional",
});
const SETUP_KEYS = keysOf<OrganizationSetup>({
  providerId: "required",
  location: "required",
  approved: "required",
});
const LEDGER_KEYS = keysOf<OrganizationLedger>({
  settings: "required",
  consoleEnhancements: "required",
  tagRules: "required",
  providers: "required",
});
const SKIPPED_PATTERN = /^(provider|tagRule):.+$/;

const plain = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isOrganizationStatus = (value: unknown): value is OrganizationStatus =>
  typeof value === "string" &&
  (ORGANIZATION_STATUSES as readonly string[]).includes(value);

const isTimestamp = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const isTimestampOrNull = (value: unknown): value is number | null =>
  value === null || isTimestamp(value);

const validateSetup = (value: unknown): value is OrganizationSetup =>
  value === null ||
  (plain(value) &&
    hasExactKeys(value, SETUP_KEYS) &&
    validateProviderEntryId(value.providerId) &&
    validateOrganizationLocation(value.location) &&
    typeof value.approved === "boolean");

const validateLedgerSettings = (
  value: unknown,
): value is OrganizationLedger["settings"] =>
  plain(value) &&
  Object.entries(value).every(
    ([key, item]) =>
      (ORGANIZATION_SETTING_KEYS as readonly string[]).includes(key) &&
      validateUiSettings({ ...DEFAULT_UI_SETTINGS, [key]: item }),
  );

const validateLedgerConsoleEnhancements = (
  value: unknown,
): value is OrganizationLedger["consoleEnhancements"] =>
  plain(value) &&
  Object.entries(value).every(
    ([name, enabled]) =>
      (CONSOLE_ENHANCEMENTS as readonly string[]).includes(name) &&
      typeof enabled === "boolean",
  );

const validateLedgerTagRules = (
  value: unknown,
): value is OrganizationLedger["tagRules"] =>
  plain(value) &&
  Object.entries(value).every(
    ([tag, rule]) =>
      validateTagRules([rule]) && plain(rule) && rule.tag === tag,
  );

const validateLedgerProviders = (
  value: unknown,
): value is OrganizationLedger["providers"] =>
  plain(value) &&
  Object.entries(value).every(
    ([id, entry]) =>
      validateProviderEntry(entry) &&
      entry.id === id &&
      id.startsWith(ORGANIZATION_PROVIDER_ID_PREFIX),
  );

const validateLedger = (value: unknown): value is OrganizationLedger =>
  plain(value) &&
  hasExactKeys(value, LEDGER_KEYS) &&
  validateLedgerSettings(value.settings) &&
  validateLedgerConsoleEnhancements(value.consoleEnhancements) &&
  validateLedgerTagRules(value.tagRules) &&
  validateLedgerProviders(value.providers);

const validateSkipped = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.every((item) => typeof item === "string" && SKIPPED_PATTERN.test(item));

const validateDiscovered = (value: unknown): value is OrganizationLocation[] =>
  Array.isArray(value) &&
  value.every(validateOrganizationLocation) &&
  value.every(
    (location, index) =>
      value.findIndex(
        (other) =>
          other.startUrl === location.startUrl &&
          other.region === location.region,
      ) === index,
  );

export const validateOrganizationRecord = (
  value: unknown,
): value is OrganizationRecord =>
  plain(value) &&
  hasExactKeys(value, RECORD_KEYS) &&
  value.version === 1 &&
  validateSetup(value.setup) &&
  (value.source === null ||
    value.source === "setup" ||
    value.source === "managed") &&
  (value.status === null || isOrganizationStatus(value.status)) &&
  isTimestampOrNull(value.checkedAt) &&
  (value.policyLocation === null ||
    validateOrganizationLocation(value.policyLocation)) &&
  (value.document === null || validateOrganizationDocument(value.document)) &&
  validateLedger(value.ledger) &&
  validateSkipped(value.skipped) &&
  (value.discovered === undefined || validateDiscovered(value.discovered)) &&
  (value.declined === undefined ||
    (Array.isArray(value.declined) &&
      value.declined.every(validateOrganizationLocation)));

const RETIRED_SETTING_KEYS: readonly string[] = [
  "autoRefreshIntervalMinutes",
  "renewalNoticeSeconds",
  "renewBeforeMinutes",
];

const withoutRetiredSettings = (value: unknown): unknown =>
  plain(value) && RETIRED_SETTING_KEYS.some((key) => Object.hasOwn(value, key))
    ? Object.fromEntries(
        Object.entries(value).filter(
          ([key]) => !RETIRED_SETTING_KEYS.includes(key),
        ),
      )
    : value;

const withoutRetiredRecordSettings = (value: unknown): unknown => {
  if (!plain(value)) return value;
  const record: Record<string, unknown> = { ...value };
  if (plain(record.document) && Object.hasOwn(record.document, "settings"))
    record.document = {
      ...record.document,
      settings: withoutRetiredSettings(record.document.settings),
    };
  if (plain(record.ledger) && Object.hasOwn(record.ledger, "settings"))
    record.ledger = {
      ...record.ledger,
      settings: withoutRetiredSettings(record.ledger.settings),
    };
  return record;
};

export const parseOrganizationRecord = (value: unknown): OrganizationRecord => {
  if (validateOrganizationRecord(value)) return value;
  const record = withoutRetiredRecordSettings(value);
  return validateOrganizationRecord(record)
    ? record
    : EMPTY_ORGANIZATION_RECORD;
};

export const organizationActive = (record: OrganizationRecord): boolean =>
  record.status === "applied" && record.document !== null;

export interface OrganizationMarks {
  settings: ReadonlySet<OrganizationSettingKey>;
  consoleEnhancements: ReadonlySet<ConsoleEnhancement>;
  tagRules: ReadonlyMap<string, OrganizationStrength>;
  providers: ReadonlyMap<string, OrganizationStrength>;
}

export const NO_ORGANIZATION_MARKS: OrganizationMarks = {
  settings: new Set<OrganizationSettingKey>(),
  consoleEnhancements: new Set<ConsoleEnhancement>(),
  tagRules: new Map<string, OrganizationStrength>(),
  providers: new Map<string, OrganizationStrength>(),
};

export const organizationMarks = (
  record: OrganizationRecord,
): OrganizationMarks => {
  const document = record.document;
  if (document === null || !organizationActive(record))
    return NO_ORGANIZATION_MARKS;
  const settings = new Set<OrganizationSettingKey>();
  for (const key of ORGANIZATION_SETTING_KEYS)
    if (document.settings?.[key]?.strength === "fixed") settings.add(key);
  const consoleEnhancements = new Set<ConsoleEnhancement>();
  for (const name of CONSOLE_ENHANCEMENTS)
    if (document.settings?.consoleEnhancements?.[name]?.strength === "fixed")
      consoleEnhancements.add(name);
  return {
    settings,
    consoleEnhancements,
    tagRules: new Map(
      (document.tagRules ?? []).map(
        (rule) => [rule.tag, rule.strength] as const,
      ),
    ),
    providers: new Map(
      (document.providers ?? []).map(
        (provider) =>
          [
            ORGANIZATION_PROVIDER_ID_PREFIX + provider.id,
            provider.strength,
          ] as const,
      ),
    ),
  };
};

export const organizationPolicyPending = (
  record: OrganizationRecord,
): boolean =>
  record.policyLocation !== null &&
  (record.setup === null ||
    !sameOrganizationLocation(record.setup.location, record.policyLocation));

export const organizationPolicyHeld = (record: OrganizationRecord): boolean =>
  record.policyLocation !== null &&
  record.setup !== null &&
  sameOrganizationLocation(record.setup.location, record.policyLocation);
