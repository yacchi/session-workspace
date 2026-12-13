import { hasExactKeys } from "../domain/exact-keys";
import {
  MAX_PROVIDER_REVISION_LENGTH,
  MAX_READY_INI_BYTES,
  MAX_SOURCE_DATA_BYTES,
  validateProviderSourceIdentity,
  type ProviderSourceIdentity,
} from "./configuration-provider";
import {
  isExpectationFailures,
  sha256Hex,
  utf8Size,
  type ScriptSource,
} from "./script";

export const SCRIPT_CACHE_SCHEMA_VERSION = 1 as const;

export interface StoredScriptSource {
  schemaVersion: typeof SCRIPT_CACHE_SCHEMA_VERSION;
  providerId: string;
  providerName: string;
  identity: ProviderSourceIdentity;
  sourceRevision: string;
  sourceText: string;
  fetchedAt: number;
}

export interface CachedScriptResult {
  schemaVersion: typeof SCRIPT_CACHE_SCHEMA_VERSION;
  providerId: string;
  sourcesRevision: string;
  scriptSha256: string;
  rawIni: string;
  expectationFailures: string[] | null;
  runAt: number;
  staleSince: number | null;
  lastFailureCode: string | null;
}

export interface ScriptCacheKey {
  providerId: string;
  sourcesRevision: string;
  scriptSha256: string;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);
const providerId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(value);
const revision = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= MAX_PROVIDER_REVISION_LENGTH &&
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });
const safeTime = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const failureCode = (value: unknown): boolean =>
  value === null ||
  (typeof value === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(value));

export const scriptSourceRevisionOf = (candidate: {
  providerRevision: string | null;
  digestSha256: string;
}): string => candidate.providerRevision ?? candidate.digestSha256;

const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .map((key) => [key, canonical((value as Record<string, unknown>)[key])]);
  return value;
};

export interface ScriptRunInputs {
  product: string;
  sources: readonly ScriptSource[];
}

export const scriptInputsRevision = (
  inputs: ScriptRunInputs,
): Promise<string> => sha256Hex(JSON.stringify(canonical(inputs)));

export const validateStoredScriptSource = (
  value: unknown,
): value is StoredScriptSource =>
  plain(value) &&
  hasExactKeys(value, {
    required: [
      "schemaVersion",
      "providerId",
      "providerName",
      "identity",
      "sourceRevision",
      "sourceText",
      "fetchedAt",
    ],
    optional: [],
  }) &&
  value.schemaVersion === SCRIPT_CACHE_SCHEMA_VERSION &&
  providerId(value.providerId) &&
  typeof value.providerName === "string" &&
  value.providerName.length > 0 &&
  value.providerName.length <= MAX_PROVIDER_REVISION_LENGTH &&
  validateProviderSourceIdentity(value.identity) &&
  revision(value.sourceRevision) &&
  typeof value.sourceText === "string" &&
  utf8Size(value.sourceText) <= MAX_SOURCE_DATA_BYTES &&
  safeTime(value.fetchedAt);

export const validateCachedScriptResult = (
  value: unknown,
): value is CachedScriptResult =>
  plain(value) &&
  hasExactKeys(value, {
    required: [
      "schemaVersion",
      "providerId",
      "sourcesRevision",
      "scriptSha256",
      "rawIni",
      "expectationFailures",
      "runAt",
      "staleSince",
      "lastFailureCode",
    ],
    optional: [],
  }) &&
  value.schemaVersion === SCRIPT_CACHE_SCHEMA_VERSION &&
  providerId(value.providerId) &&
  typeof value.sourcesRevision === "string" &&
  /^[0-9a-f]{64}$/.test(value.sourcesRevision) &&
  typeof value.scriptSha256 === "string" &&
  /^[0-9a-f]{64}$/.test(value.scriptSha256) &&
  typeof value.rawIni === "string" &&
  utf8Size(value.rawIni) <= MAX_READY_INI_BYTES &&
  (value.expectationFailures === null ||
    isExpectationFailures(value.expectationFailures)) &&
  safeTime(value.runAt) &&
  (value.staleSince === null || safeTime(value.staleSince)) &&
  failureCode(value.lastFailureCode);

export const scriptCacheHit = (
  cached: CachedScriptResult | null,
  key: ScriptCacheKey,
): cached is CachedScriptResult =>
  cached !== null &&
  cached.providerId === key.providerId &&
  cached.sourcesRevision === key.sourcesRevision &&
  cached.scriptSha256 === key.scriptSha256;
