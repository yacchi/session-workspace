export const MAX_PROVIDER_DIAGNOSTIC_EVENTS = 50;
export const MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH = 200;
export const MAX_PROVIDER_DIAGNOSTIC_DETAIL_VALUE_LENGTH = 64;

export type ProviderDiagnosticArea =
  | "auth"
  | "fetch"
  | "permission"
  | "storage"
  | "switch"
  | "session"
  | "script"
  | "popup";
export type ProviderDiagnosticLevel = "info" | "warn" | "error";

export interface ProviderDiagnosticEvent {
  at: number;
  firstAt?: number;
  providerId: string;
  area: ProviderDiagnosticArea;
  level: ProviderDiagnosticLevel;
  code: string;
  detail?: string;
  count?: number;
}

export interface ProviderDiagnosticsSink {
  append(event: ProviderDiagnosticEvent): Promise<void>;
}

export const PROVIDER_DIAGNOSTIC_DETAIL_KEYS = [
  "attempt",
  "branch",
  "bytes",
  "code",
  "count",
  "decision",
  "elapsedMs",
  "endpoint",
  "field",
  "host",
  "intervalMs",
  "key",
  "loadedMs",
  "observedAfter",
  "observedBefore",
  "oidcError",
  "operation",
  "order",
  "phase",
  "profile",
  "slot",
  "route",
  "source",
  "startedMs",
  "status",
  "tabId",
  "tokenSource",
  "version",
  "via",
] as const;

export type ProviderDiagnosticDetailKey =
  (typeof PROVIDER_DIAGNOSTIC_DETAIL_KEYS)[number];

export type ProviderDiagnosticMerge = "coalesce" | "adjacent";

export const PROVIDER_DIAGNOSTIC_VOLATILE_DETAIL_KEYS: readonly ProviderDiagnosticDetailKey[] =
  ["bytes", "elapsedMs", "loadedMs", "startedMs"];

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const printable = (value: string): string =>
  [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");
const areas = new Set<string>([
  "session",
  "auth",
  "fetch",
  "permission",
  "storage",
  "switch",
  "script",
  "popup",
]);
const levels = new Set<string>(["info", "warn", "error"]);
const detailKeys = new Set<string>(PROVIDER_DIAGNOSTIC_DETAIL_KEYS);
const volatileKeys = new Set<string>(PROVIDER_DIAGNOSTIC_VOLATILE_DETAIL_KEYS);

export const buildProviderDiagnosticDetail = (
  parts: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
): string =>
  PROVIDER_DIAGNOSTIC_DETAIL_KEYS.filter(
    (key) => detailKeys.has(key) && parts[key] !== undefined,
  )
    .map((key) => {
      const raw = parts[key];
      const value =
        typeof raw === "number" && Number.isFinite(raw)
          ? String(Math.trunc(raw))
          : printable(String(raw)).replace(/\s+/g, "_");
      return `${key}=${value.slice(0, MAX_PROVIDER_DIAGNOSTIC_DETAIL_VALUE_LENGTH)}`;
    })
    .join(" ")
    .slice(0, MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH);

export const createProviderDiagnosticEvent = (input: {
  at: number;
  providerId: string;
  area: ProviderDiagnosticArea;
  level: ProviderDiagnosticLevel;
  code: string;
  detail?: Partial<Record<ProviderDiagnosticDetailKey, string | number>>;
}): ProviderDiagnosticEvent => {
  const detail = input.detail
    ? buildProviderDiagnosticDetail(input.detail)
    : "";
  const event: ProviderDiagnosticEvent = {
    at: input.at,
    providerId: input.providerId,
    area: input.area,
    level: input.level,
    code: input.code,
  };
  if (detail.length > 0) event.detail = detail;
  return event;
};

export const validateProviderDiagnosticEvent = (
  value: unknown,
): value is ProviderDiagnosticEvent =>
  plain(value) &&
  Object.keys(value).every((key) =>
    [
      "at",
      "firstAt",
      "providerId",
      "area",
      "level",
      "code",
      "detail",
      "count",
    ].includes(key),
  ) &&
  Number.isSafeInteger(value.at) &&
  (value.at as number) > 0 &&
  (value.firstAt === undefined ||
    (Number.isSafeInteger(value.firstAt) && (value.firstAt as number) > 0)) &&
  typeof value.providerId === "string" &&
  /^[a-z][a-z0-9-]{0,79}$/.test(value.providerId) &&
  typeof value.area === "string" &&
  areas.has(value.area) &&
  typeof value.level === "string" &&
  levels.has(value.level) &&
  typeof value.code === "string" &&
  /^[A-Z][A-Z0-9_]{0,99}$/.test(value.code) &&
  (value.count === undefined ||
    (Number.isSafeInteger(value.count) && (value.count as number) >= 2)) &&
  (value.detail === undefined ||
    (typeof value.detail === "string" &&
      value.detail.length <= MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH &&
      value.detail === printable(value.detail)));

export const validateProviderDiagnosticEvents = (
  value: unknown,
): value is ProviderDiagnosticEvent[] =>
  Array.isArray(value) &&
  value.length <= MAX_PROVIDER_DIAGNOSTIC_EVENTS &&
  value.every(validateProviderDiagnosticEvent);

const stableDetail = (detail: string | undefined): string =>
  (detail ?? "")
    .split(" ")
    .filter((token) => !volatileKeys.has(token.split("=", 1)[0] ?? ""))
    .join(" ");

const mergeCoalesced = (
  kept: readonly ProviderDiagnosticEvent[],
  trimmed: ProviderDiagnosticEvent,
): ProviderDiagnosticEvent[] => {
  const target = stableDetail(trimmed.detail);
  let index = -1;
  for (let i = kept.length - 1; i >= 0; i -= 1) {
    const row = kept[i];
    if (
      row &&
      row.providerId === trimmed.providerId &&
      row.area === trimmed.area &&
      row.level === trimmed.level &&
      row.code === trimmed.code &&
      stableDetail(row.detail) === target
    ) {
      index = i;
      break;
    }
  }
  const match = index === -1 ? undefined : kept[index];
  if (!match) {
    return [...kept, trimmed];
  }
  const merged: ProviderDiagnosticEvent = {
    at: trimmed.at,
    providerId: trimmed.providerId,
    area: trimmed.area,
    level: trimmed.level,
    code: trimmed.code,
    count: (match.count ?? 1) + 1,
    firstAt: match.firstAt ?? match.at,
  };
  if (trimmed.detail !== undefined) {
    merged.detail = trimmed.detail;
  }
  return [...kept.slice(0, index), ...kept.slice(index + 1), merged];
};

const mergeAdjacent = (
  kept: readonly ProviderDiagnosticEvent[],
  trimmed: ProviderDiagnosticEvent,
): ProviderDiagnosticEvent[] => {
  const last = kept[kept.length - 1];
  if (
    last &&
    last.providerId === trimmed.providerId &&
    last.area === trimmed.area &&
    last.level === trimmed.level &&
    last.code === trimmed.code &&
    last.detail === trimmed.detail
  ) {
    return [
      ...kept.slice(0, -1),
      { ...last, at: trimmed.at, count: (last.count ?? 1) + 1 },
    ];
  }
  return [...kept, trimmed];
};

export const appendProviderDiagnosticEvent = (
  events: readonly ProviderDiagnosticEvent[],
  event: ProviderDiagnosticEvent,
  merge: ProviderDiagnosticMerge = "coalesce",
): ProviderDiagnosticEvent[] => {
  const trimmed: ProviderDiagnosticEvent = {
    at: event.at,
    providerId: event.providerId,
    area: event.area,
    level: event.level,
    code: event.code,
  };
  if (event.detail !== undefined) {
    const detail = printable(event.detail).slice(
      0,
      MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH,
    );
    if (detail.length > 0) trimmed.detail = detail;
  }
  if (!validateProviderDiagnosticEvent(trimmed)) return [...events];
  const kept = events.filter(validateProviderDiagnosticEvent);
  const next =
    merge === "adjacent"
      ? mergeAdjacent(kept, trimmed)
      : mergeCoalesced(kept, trimmed);
  return next.slice(Math.max(0, next.length - MAX_PROVIDER_DIAGNOSTIC_EVENTS));
};
