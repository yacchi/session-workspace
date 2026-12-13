export const LOOPBACK_PROVIDER_SCHEMA_VERSION = 1 as const;
export const LOOPBACK_PROVIDER_ID = "loopback-config";
export const MAX_LOOPBACK_PATH_BYTES = 1_024;
export const MAX_LOOPBACK_SOURCE_BYTES = 4 * 1024 * 1024;
export const DEFAULT_LOOPBACK_TIMEOUT_MS = 15_000;

export interface LoopbackProviderSettings {
  schemaVersion: typeof LOOPBACK_PROVIDER_SCHEMA_VERSION;
  providerId: string;
  enabled: boolean;
  endpoint: string | null;
}

export interface ExactLoopbackEndpoint {
  endpoint: string;
  comparableUrl: string;
  origin: string;
  permissionOrigin: string;
  port: number;
  path: string;
}

const encoder = new TextEncoder();
const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value) === Object.prototype ||
    Object.getPrototypeOf(value) === null);

export const parseExactLoopbackEndpoint = (
  value: unknown,
): ExactLoopbackEndpoint | null => {
  if (typeof value !== "string") return null;
  const match = value.match(
    /^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})(\/[^?#]*)$/,
  );
  if (!match) return null;
  const port = Number(match[1]);
  const path = match[2];
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535 ||
    encoder.encode(path).byteLength > MAX_LOOPBACK_PATH_BYTES ||
    [...path].some((character) => {
      const code = character.charCodeAt(0);
      return code <= 32 || code === 127 || character === "\\";
    }) ||
    /%(?![0-9a-f]{2})/i.test(path)
  )
    return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "http:" ||
    parsed.hostname !== "127.0.0.1" ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.search !== "" ||
    parsed.hash !== "" ||
    parsed.pathname !== path
  )
    return null;
  const origin = `http://127.0.0.1:${port}`;
  return {
    endpoint: value,
    comparableUrl: parsed.href,
    origin,
    permissionOrigin: `${origin}/*`,
    port,
    path,
  };
};

export const disabledLoopbackProviderSettings =
  (): LoopbackProviderSettings => ({
    schemaVersion: LOOPBACK_PROVIDER_SCHEMA_VERSION,
    providerId: LOOPBACK_PROVIDER_ID,
    enabled: false,
    endpoint: null,
  });

export const validateLoopbackProviderSettings = (
  value: unknown,
): value is LoopbackProviderSettings => {
  const expectedKeys = ["schemaVersion", "providerId", "enabled", "endpoint"];
  if (
    !plain(value) ||
    Object.keys(value).length !== expectedKeys.length ||
    !expectedKeys.every((key) => key in value) ||
    value.schemaVersion !== LOOPBACK_PROVIDER_SCHEMA_VERSION ||
    typeof value.providerId !== "string" ||
    !/^[a-z][a-z0-9-]{0,79}$/.test(value.providerId) ||
    typeof value.enabled !== "boolean"
  )
    return false;
  return value.enabled
    ? parseExactLoopbackEndpoint(value.endpoint) !== null
    : value.endpoint === null;
};

export const exactLoopbackEndpoint = (
  settings: LoopbackProviderSettings,
): ExactLoopbackEndpoint | null =>
  validateLoopbackProviderSettings(settings) && settings.enabled
    ? parseExactLoopbackEndpoint(settings.endpoint)
    : null;
