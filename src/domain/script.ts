import { hasExactKeys, keysOf } from "./exact-keys";
import {
  hasUsableSwitchableProfile,
  isProfileTag,
  MAX_PROFILE_TAGS,
  resolveConfiguration,
} from "./configuration";
import { diagnostic, type Diagnostic } from "./diagnostics";
import {
  IniParseError,
  formatIni,
  isEmittableIniName,
  isEmittableIniValue,
  isIniKey,
  normalizeProfileName,
  parseIni,
  RESERVED_PROPERTY_NAMES,
  type IniProfile,
  type IniSection,
  type ParsedIni,
} from "./ini";
import { freeSpaceQualifiedName, profileSpaceOf } from "./profile-space-key";

export const SCRIPT_SCHEMA_VERSION = 1 as const;
export const MAX_SCRIPT_SOURCE_BYTES = 256 * 1024;
export const MAX_SCRIPT_INPUT_BYTES = 4 * 1024 * 1024;
export const MAX_SCRIPT_OUTPUT_BYTES = 2 * 1024 * 1024;
export const MAX_SCRIPT_REVISION_BYTES = 512;
export const SCRIPT_TIMEOUT_MS = 2_000;
export const MAX_SCRIPT_SOURCES = 16;
export const MAX_SCRIPT_IDENTITY_ENTRIES = 16;
export const MAX_SCRIPT_IDENTITY_KEY_LENGTH = 64;
export const MAX_SCRIPT_IDENTITY_VALUE_BYTES = 512;
export const MAX_SCRIPT_PROFILES = 4_096;
export const MAX_SCRIPT_KEYS_PER_PROFILE = 128;
export const MAX_SCRIPT_NAME_LENGTH = 512;
export const MAX_SCRIPT_VALUE_LENGTH = 8_192;
export const MAX_SCRIPT_DETAIL_LENGTH = 400;
export const MAX_INSPECT_RESULT_BYTES = 64 * 1024;
export const MAX_EXPECTATION_FAILURES = 20;
export const MAX_EXPECTATION_REASON_LENGTH = 200;

export interface InstalledScript {
  schemaVersion: typeof SCRIPT_SCHEMA_VERSION;
  source: string;
  sha256: string;
  installedAt: number;
  validationRevision: number;
}

export type ScriptFailureCode =
  | "EXPLICIT_ACTION_REQUIRED"
  | "SCRIPT_SYNTAX_INVALID"
  | "SCRIPT_IMPORT_UNSUPPORTED"
  | "SCRIPT_INPUT_OVERSIZED"
  | "SCRIPT_OUTPUT_INVALID"
  | "SCRIPT_OUTPUT_OVERSIZED"
  | "SCRIPT_NONDETERMINISTIC"
  | "SCRIPT_TIMEOUT"
  | "SCRIPT_SANDBOX_UNAVAILABLE"
  | "SCRIPT_HOST_UNAVAILABLE"
  | "SCRIPT_MESSAGE_INVALID"
  | "SCRIPT_CONTRACT_MISMATCH"
  | "SCRIPT_SAMPLE_FAILED"
  | "SCRIPT_RESULT_INVALID"
  | "CONFIGURATION_CHANGED"
  | "CONFIRMATION_REQUIRED";

const encoder = new TextEncoder();

export const utf8Size = (value: string): number =>
  encoder.encode(value).byteLength;

export const isWellFormedUnicode = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
};

export const isBoundedUtf8 = (
  value: unknown,
  maximum: number,
): value is string =>
  typeof value === "string" &&
  isWellFormedUnicode(value) &&
  utf8Size(value) <= maximum;

export const isExpectationFailures = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MAX_EXPECTATION_FAILURES &&
  value.every(
    (reason) =>
      typeof reason === "string" &&
      isWellFormedUnicode(reason) &&
      [...reason].length <= MAX_EXPECTATION_REASON_LENGTH,
  );

export const boundedScriptDetail = (value: unknown): string | null => {
  if (typeof value !== "string" || !isWellFormedUnicode(value)) return null;
  const flattened = [...value]
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .replace(/ {2,}/g, " ")
    .trim()
    .slice(0, MAX_SCRIPT_DETAIL_LENGTH);
  return flattened.length === 0 ? null : flattened;
};

export const describeScriptError = (error: unknown): string | null => {
  if (error instanceof Error)
    return boundedScriptDetail(
      error.message ? `${error.name}: ${error.message}` : error.name,
    );
  if (typeof error === "string") return boundedScriptDetail(error);
  return null;
};

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

export interface ScriptAssignment {
  accountId: string;
  accountName: string;
  emailAddress: string;
  roles: readonly string[];
}

export interface ScriptProject {
  accountId: string;
  accountName: string;
  roleArn: string;
  idcInstanceArn: string;
}

interface ScriptSourceBase {
  providerId: string;
  providerName: string;
  revision: string | null;
  tags?: readonly string[];
}

export interface ScriptManualSource extends ScriptSourceBase {
  kind: "manual";
  text: string;
  profiles: readonly ScriptProfileEntry[] | null;
}

export interface ScriptAssignmentsSource extends ScriptSourceBase {
  kind: "identity-center";
  identity: { startUrl: string; region: string };
  assignments: readonly ScriptAssignment[];
}

export interface ScriptObjectSource extends ScriptSourceBase {
  kind: "s3";
  identity: { region: string; bucket: string; key: string };
  text: string;
  profiles: readonly ScriptProfileEntry[] | null;
}

export interface ScriptLoopbackSource extends ScriptSourceBase {
  kind: "loopback";
  identity: { endpoint: string };
  text: string;
  profiles: readonly ScriptProfileEntry[] | null;
}

export interface ScriptProjectSource extends ScriptSourceBase {
  kind: "project";
  projects: readonly ScriptProject[];
}

export type ScriptSource =
  | ScriptManualSource
  | ScriptAssignmentsSource
  | ScriptObjectSource
  | ScriptLoopbackSource
  | ScriptProjectSource;

export const SCRIPT_SOURCE_KINDS = [
  "manual",
  "identity-center",
  "s3",
  "loopback",
  "project",
] as const;
export type ScriptSourceKind = (typeof SCRIPT_SOURCE_KINDS)[number];

const providerNamePattern = /^[a-z][a-z0-9-]{0,79}$/;
const identityKeyPattern = /^[A-Za-z][A-Za-z0-9_-]*$/;
export const MAX_SCRIPT_PROVIDER_NAME_BYTES = 256;
const printableName = (value: unknown): value is string =>
  isBoundedUtf8(value, MAX_SCRIPT_PROVIDER_NAME_BYTES) &&
  value.length > 0 &&
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });

const INSTALLED_KEYS = keysOf<InstalledScript>({
  schemaVersion: "required",
  source: "required",
  sha256: "required",
  installedAt: "required",
  validationRevision: "required",
});
export const validateScriptIdentity = (
  value: unknown,
): value is Record<string, string> => {
  if (!plain(value)) return false;
  const entries = Object.entries(value);
  if (entries.length > MAX_SCRIPT_IDENTITY_ENTRIES) return false;
  return entries.every(
    ([key, item]) =>
      key.length <= MAX_SCRIPT_IDENTITY_KEY_LENGTH &&
      identityKeyPattern.test(key) &&
      isBoundedUtf8(item, MAX_SCRIPT_IDENTITY_VALUE_BYTES),
  );
};

export const canonicalScriptIdentity = (
  identity: Record<string, string>,
): string =>
  JSON.stringify(
    Object.keys(identity)
      .sort()
      .map((key) => [key, identity[key]]),
  );

const identityOf = (source: ScriptSource): Record<string, string> => {
  switch (source.kind) {
    case "manual":
      return {};
    case "identity-center":
      return { ...source.identity };
    case "s3":
      return { ...source.identity };
    case "loopback":
      return { ...source.identity };
    case "project":
      return {};
  }
};

export const scriptSourceKey = (source: ScriptSource): string =>
  JSON.stringify([
    source.providerId,
    source.kind,
    canonicalScriptIdentity(identityOf(source)),
  ]);

const validateIdentityShape = (
  value: unknown,
  keys: readonly string[],
): boolean =>
  plain(value) &&
  Object.keys(value).length === keys.length &&
  keys.every(
    (key) =>
      typeof value[key] === "string" &&
      isBoundedUtf8(value[key], MAX_SCRIPT_IDENTITY_VALUE_BYTES),
  );

const validateProfileEntry = (value: unknown): boolean => {
  if (!plain(value)) {
    return false;
  }
  if (!hasOnlyKeys(value, ["name", "values"])) {
    return false;
  }
  if (typeof value.name !== "string" || !isEmittableIniName(value.name)) {
    return false;
  }
  if (!plain(value.values)) {
    return false;
  }
  return Object.entries(value.values).every(
    ([key, entry]) =>
      isIniKey(key) &&
      typeof entry === "string" &&
      isWellFormedUnicode(entry) &&
      isEmittableIniValue(entry),
  );
};

const validateSourceProfiles = (value: unknown): boolean =>
  value === null ||
  (Array.isArray(value) &&
    value.length <= MAX_SCRIPT_PROFILES &&
    value.every((entry) => validateProfileEntry(entry)));

const validateAssignment = (value: unknown): boolean => {
  if (
    !plain(value) ||
    !hasOnlyKeys(value, ["accountId", "accountName", "emailAddress", "roles"])
  ) {
    return false;
  }
  if (
    typeof value.accountId !== "string" ||
    !/^\d{12}$/.test(value.accountId)
  ) {
    return false;
  }
  for (const text of [value.accountName, value.emailAddress]) {
    if (
      typeof text !== "string" ||
      !isBoundedUtf8(text, MAX_SCRIPT_PROVIDER_NAME_BYTES)
    ) {
      return false;
    }
  }
  return (
    Array.isArray(value.roles) &&
    value.roles.every(
      (role) =>
        typeof role === "string" && isBoundedUtf8(role, MAX_SCRIPT_NAME_LENGTH),
    )
  );
};

export const isScriptAccountName = (value: unknown): value is string =>
  value === "" || (printableName(value) && value === value.trim());

const PROJECT_KEYS = keysOf<ScriptProject>({
  accountId: "required",
  accountName: "required",
  roleArn: "required",
  idcInstanceArn: "required",
});

const PROJECT_SOURCE_KEYS = keysOf<ScriptProjectSource>({
  kind: "required",
  providerId: "required",
  providerName: "required",
  revision: "required",
  tags: "optional",
  projects: "required",
});

export const validateScriptProject = (value: unknown): value is ScriptProject =>
  plain(value) &&
  hasExactKeys(value, PROJECT_KEYS) &&
  typeof value.accountId === "string" &&
  /^\d{12}$/.test(value.accountId) &&
  isScriptAccountName(value.accountName) &&
  isBoundedUtf8(value.roleArn, MAX_SCRIPT_IDENTITY_VALUE_BYTES) &&
  isBoundedUtf8(value.idcInstanceArn, MAX_SCRIPT_IDENTITY_VALUE_BYTES);

export const validateScriptSource = (value: unknown): value is ScriptSource => {
  if (!plain(value)) {
    return false;
  }
  if (
    typeof value.providerId !== "string" ||
    !providerNamePattern.test(value.providerId)
  ) {
    return false;
  }
  if (!printableName(value.providerName)) {
    return false;
  }
  if (
    value.revision !== null &&
    !isBoundedUtf8(value.revision, MAX_SCRIPT_REVISION_BYTES)
  ) {
    return false;
  }
  if ("tags" in value && !validateSourceTags(value.tags)) {
    return false;
  }
  const readable =
    typeof value.text === "string" &&
    isWellFormedUnicode(value.text) &&
    validateSourceProfiles(value.profiles);
  switch (value.kind) {
    case "manual":
      return (
        hasOnlyKeys(value, [
          "kind",
          "providerId",
          "providerName",
          "revision",
          "tags",
          "text",
          "profiles",
        ]) && readable
      );
    case "identity-center":
      return (
        hasOnlyKeys(value, [
          "kind",
          "providerId",
          "providerName",
          "revision",
          "tags",
          "identity",
          "assignments",
        ]) &&
        validateIdentityShape(value.identity, ["startUrl", "region"]) &&
        Array.isArray(value.assignments) &&
        value.assignments.every((entry) => validateAssignment(entry))
      );
    case "s3":
      return (
        hasOnlyKeys(value, [
          "kind",
          "providerId",
          "providerName",
          "revision",
          "tags",
          "identity",
          "text",
          "profiles",
        ]) &&
        validateIdentityShape(value.identity, ["region", "bucket", "key"]) &&
        readable
      );
    case "loopback":
      return (
        hasOnlyKeys(value, [
          "kind",
          "providerId",
          "providerName",
          "revision",
          "tags",
          "identity",
          "text",
          "profiles",
        ]) &&
        validateIdentityShape(value.identity, ["endpoint"]) &&
        readable
      );
    case "project":
      return (
        hasExactKeys(value, PROJECT_SOURCE_KEYS) &&
        Array.isArray(value.projects) &&
        value.projects.every((entry) => validateScriptProject(entry))
      );
    default:
      return false;
  }
};

export const scriptSourceProfiles = (
  source: ScriptSource,
): readonly ScriptProfileEntry[] | null =>
  "profiles" in source ? source.profiles : null;

const sourceBytes = (source: ScriptSource): number => {
  switch (source.kind) {
    case "identity-center":
      return utf8Size(JSON.stringify(source.assignments));
    case "project":
      return utf8Size(JSON.stringify(source.projects));
    default:
      return utf8Size(source.text);
  }
};

export const scriptSourcesBytes = (sources: readonly ScriptSource[]): number =>
  sources.reduce((total, source) => total + sourceBytes(source), 0);

export const validateScriptSources = (
  value: unknown,
): value is ScriptSource[] => {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    value.length > MAX_SCRIPT_SOURCES ||
    !value.every((entry) => validateScriptSource(entry))
  )
    return false;
  const seen = new Set<string>();
  for (const source of value as ScriptSource[]) {
    const key = scriptSourceKey(source);
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return scriptSourcesBytes(value as ScriptSource[]) <= MAX_SCRIPT_INPUT_BYTES;
};

export const validateInstalledScript = (
  value: unknown,
): value is InstalledScript =>
  plain(value) &&
  hasExactKeys(value, INSTALLED_KEYS) &&
  value.schemaVersion === 1 &&
  isBoundedUtf8(value.source, MAX_SCRIPT_SOURCE_BYTES) &&
  typeof value.sha256 === "string" &&
  /^[0-9a-f]{64}$/.test(value.sha256) &&
  Number.isSafeInteger(value.installedAt) &&
  (value.installedAt as number) > 0 &&
  Number.isSafeInteger(value.validationRevision) &&
  (value.validationRevision as number) > 0;

export const validateScriptIni = (value: string): boolean => {
  if (!isBoundedUtf8(value, MAX_SCRIPT_OUTPUT_BYTES)) return false;
  try {
    return hasUsableSwitchableProfile(
      resolveConfiguration(parseIni(value, "tolerant")),
    );
  } catch {
    return false;
  }
};

export interface ScriptProfileEntry {
  name: string;
  values: Record<string, string>;
  source?: string;
}
export type ScriptOutput = readonly ScriptProfileEntry[];

export type StructuredScriptResult =
  | { ok: true; parsed: ParsedIni; ini: string }
  | {
      ok: false;
      code: "SCRIPT_OUTPUT_INVALID" | "SCRIPT_OUTPUT_OVERSIZED";
    };

export const SCRIPT_SOURCE_KEY = "sws_source";
const entryKeys = ["name", "values", "source"];
type Rejection = "invalid" | "oversized";
const rejected = (value: unknown): value is Rejection =>
  value === "invalid" || value === "oversized";

const readEntryValues = (
  raw: unknown,
): Readonly<Record<string, string>> | Rejection => {
  if (!plain(raw)) return "invalid";
  const entries = Object.entries(raw);
  if (entries.length > MAX_SCRIPT_KEYS_PER_PROFILE) return "oversized";
  const values: Record<string, string> = {};
  for (const [rawKey, rawValue] of entries) {
    if (typeof rawValue !== "string") return "invalid";
    if (
      rawKey.length > MAX_SCRIPT_NAME_LENGTH ||
      rawValue.length > MAX_SCRIPT_VALUE_LENGTH
    )
      return "oversized";
    const key = rawKey.trim().toLowerCase();
    if (
      !isIniKey(key) ||
      RESERVED_PROPERTY_NAMES.has(key) ||
      Object.prototype.hasOwnProperty.call(values, key) ||
      !isWellFormedUnicode(rawValue) ||
      !isEmittableIniValue(rawValue)
    )
      return "invalid";
    values[key] = rawValue;
  }
  return values;
};

const readEntryName = (raw: unknown): string | Rejection => {
  if (typeof raw !== "string") return "invalid";
  if (raw.length > MAX_SCRIPT_NAME_LENGTH) return "oversized";
  return isWellFormedUnicode(raw) && isEmittableIniName(raw) ? raw : "invalid";
};

const hasOnlyKeys = (
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean => Object.keys(value).every((key) => allowed.includes(key));

const validateSourceTags = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= MAX_PROFILE_TAGS &&
  value.every((tag) => isProfileTag(tag)) &&
  new Set(value).size === value.length;

export const resolveScriptOutput = (value: unknown): StructuredScriptResult => {
  const reject = (code: Rejection): StructuredScriptResult => ({
    ok: false,
    code:
      code === "oversized"
        ? "SCRIPT_OUTPUT_OVERSIZED"
        : "SCRIPT_OUTPUT_INVALID",
  });
  if (!Array.isArray(value)) {
    return reject("invalid");
  }
  if (value.length > MAX_SCRIPT_PROFILES) {
    return reject("oversized");
  }
  if (value.length === 0) {
    return reject("invalid");
  }

  const entries: {
    name: string;
    values: Readonly<Record<string, string>>;
    space: string | null;
  }[] = [];
  const sections: IniSection[] = [];
  const read = (raw: unknown): Rejection | null => {
    if (!plain(raw) || !hasOnlyKeys(raw, entryKeys)) {
      return "invalid";
    }
    const name = readEntryName(raw.name);
    if (rejected(name)) return name;
    const read = readEntryValues(raw.values);
    if (rejected(read)) return read;
    let values: Readonly<Record<string, string>> = read;
    if (raw.source !== undefined) {
      if (raw.source === "") return "invalid";
      const source = readEntryValues({
        [SCRIPT_SOURCE_KEY]: raw.source,
      });
      if (rejected(source)) return source;
      values = { ...read, ...source };
    }
    entries.push({ name, values, space: profileSpaceOf(values) });
    return null;
  };
  for (const raw of value) {
    const failed = read(raw);
    if (failed) return reject(failed);
  }

  const taken = new Set<string>();
  const keys: (string | undefined)[] = entries.map(() => undefined);
  entries.forEach((entry, index) => {
    if (entry.space !== null || taken.has(entry.name)) return;
    keys[index] = entry.name;
    taken.add(entry.name);
  });
  const keptBySpace = new Map<string, Map<string, string>>();
  entries.forEach((entry, index) => {
    if (entry.space === null) return;
    const kept = keptBySpace.get(entry.space);
    if (kept?.has(entry.name)) return;
    const key = taken.has(entry.name)
      ? freeSpaceQualifiedName(entry.name, entry.space, taken)
      : entry.name;
    if (!isEmittableIniName(key) || key.length > MAX_SCRIPT_NAME_LENGTH) {
      return;
    }
    taken.add(key);
    keys[index] = key;
    if (kept) {
      kept.set(entry.name, key);
    } else {
      keptBySpace.set(entry.space, new Map([[entry.name, key]]));
    }
  });

  const profiles: IniProfile[] = [];
  entries.forEach((entry, index) => {
    const key = keys[index];
    if (key === undefined) return;
    let values = entry.values;
    if (entry.space !== null && values.source_profile !== undefined) {
      const reference = normalizeProfileName(values.source_profile);
      const target = keptBySpace.get(entry.space)?.get(reference);
      if (target !== undefined && target !== reference) {
        values = { ...values, source_profile: target };
      }
    }
    profiles.push({
      name: key,
      values,
      subsections: {},
      line: 0,
      order: profiles.length,
    });
  });
  const parsed: ParsedIni = { profiles, sections, diagnostics: [] };
  return { ok: true, parsed, ini: formatIni(parsed) };
};

export interface SourceProfileRead {
  profiles: readonly ScriptProfileEntry[] | null;
  diagnostics: readonly Diagnostic[];
}

export const readSourceProfiles = (text: string): SourceProfileRead => {
  try {
    const parsed = parseIni(text, "tolerant");
    return {
      profiles: parsed.profiles.map((profile) => ({
        name: profile.name,
        values: { ...profile.values },
      })),
      diagnostics: parsed.diagnostics.map((entry) => ({ ...entry })),
    };
  } catch (error) {
    return {
      profiles: null,
      diagnostics:
        error instanceof IniParseError
          ? error.diagnostics.map((entry) => ({ ...entry }))
          : [
              diagnostic(
                "CONFIG_PARSE_FAILED",
                "The configuration could not be parsed.",
              ),
            ],
    };
  }
};

export const sha256Hex = async (
  value: string,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<string> => {
  const digest = await subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};
