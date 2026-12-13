import { networkDeadline } from "../domain/network-deadline";
import {
  PROJECT_PROVIDER_NAME,
  isProjectSignedOut,
} from "../domain/project-entry";
import {
  validateProviderIntegrationResponse,
  type ProviderIntegrationRequest,
  type ProviderIntegrationResponse,
  type ProviderRefreshSummary,
} from "../shared/provider-integration-messages";
import type { AutoRefreshIntervalMinutes } from "../domain/provider-refresh";
import {
  MAX_PROVIDER_NAME_LENGTH,
  canonicalProviderSourceKinds,
  generateProviderEntryId,
  providerEntrySourceKinds,
  type ProviderEntry,
  type ProviderEntryKind,
  type ProviderSourceKind,
  type SelectableProviderSourceKind,
} from "../domain/provider-integration";
import type { SignedInUser } from "../domain/identity-center-authorization";
import type { ProviderAuthState } from "../domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import type { Diagnostic } from "../domain/diagnostics";
import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
  type AwsCredentialDeployment,
  type ProviderFetchIdentity,
} from "../domain/identity-center-authorization";
import {
  exactS3ObjectUrl,
  exactS3PermissionOrigin,
  isCommercialAwsRegion,
  isDnsCompatibleS3Bucket,
  isExactS3Key,
} from "../domain/s3-configuration";
import type {
  SyncBudgetItem,
  SyncItemState,
  SyncableStorageKey,
} from "../domain/sync-storage";
import type { Locale } from "../domain/locale";
import { providersCopyEn, type ProvidersCopy } from "../locales/en/providers";
import { providersCopyJa } from "../locales/ja/providers";
import { providersCopyZhCN } from "../locales/zh-CN/providers";
import { providersCopyZhTW } from "../locales/zh-TW/providers";
import { providersCopyKo } from "../locales/ko/providers";
import { providersCopyDe } from "../locales/de/providers";
import { providersCopyFr } from "../locales/fr/providers";
import { providersCopyEs } from "../locales/es/providers";
import { providersCopyPtBR } from "../locales/pt-BR/providers";
import {
  configurationCopyEn,
  type ConfigurationCopy,
} from "../locales/en/configuration";
import { configurationCopyJa } from "../locales/ja/configuration";
import { configurationCopyZhCN } from "../locales/zh-CN/configuration";
import { configurationCopyZhTW } from "../locales/zh-TW/configuration";
import { configurationCopyKo } from "../locales/ko/configuration";
import { configurationCopyDe } from "../locales/de/configuration";
import { configurationCopyFr } from "../locales/fr/configuration";
import { configurationCopyEs } from "../locales/es/configuration";
import { configurationCopyPtBR } from "../locales/pt-BR/configuration";

export type { ProviderEntry, ProviderEntryKind };

export type ProviderCopy = ProvidersCopy & ConfigurationCopy;

const PROVIDER_COPY: Record<Locale, ProviderCopy> = {
  en: { ...providersCopyEn, ...configurationCopyEn },
  ja: { ...providersCopyJa, ...configurationCopyJa },
  "zh-CN": { ...providersCopyZhCN, ...configurationCopyZhCN },
  "zh-TW": { ...providersCopyZhTW, ...configurationCopyZhTW },
  ko: { ...providersCopyKo, ...configurationCopyKo },
  de: { ...providersCopyDe, ...configurationCopyDe },
  fr: { ...providersCopyFr, ...configurationCopyFr },
  es: { ...providersCopyEs, ...configurationCopyEs },
  "pt-BR": { ...providersCopyPtBR, ...configurationCopyPtBR },
};

export const providerCopy = (locale: Locale): ProviderCopy =>
  PROVIDER_COPY[locale];

export type ProviderUiRequest =
  | ProviderIntegrationRequest
  | {
      protocolVersion: 1;
      requestId: string;
      type:
        | "CONNECT_CONFIGURATION_PROVIDER"
        | "FETCH_CONFIGURATION_PROVIDER"
        | "DISCONNECT_CONFIGURATION_PROVIDER"
        | "CANCEL_CONFIGURATION_PROVIDER";
      payload: { providerId: string };
    };

export type ProviderMessageFailureCode =
  | "PROVIDER_MESSAGE_NOT_DELIVERED"
  | "PROVIDER_RESPONSE_INVALID";

export class ProviderMessageError extends Error {
  constructor(readonly code: ProviderMessageFailureCode) {
    super(code);
    this.name = "ProviderMessageError";
  }
}

export const providerMessageFailureCode = (
  error: unknown,
): ProviderMessageFailureCode | null =>
  error instanceof ProviderMessageError ? error.code : null;

export const sendProviderMessage = (
  message: ProviderUiRequest,
): Promise<ProviderIntegrationResponse | null> =>
  new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (raw: unknown) => {
      const delivery = chrome.runtime.lastError;
      const response = validateProviderIntegrationResponse(
        raw,
        message.requestId,
      );
      if (delivery)
        reject(new ProviderMessageError("PROVIDER_MESSAGE_NOT_DELIVERED"));
      else if (!response)
        reject(new ProviderMessageError("PROVIDER_RESPONSE_INVALID"));
      else resolve(response);
    });
  });

export const RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS = 8;
export const RETRYABLE_PROVIDER_MESSAGE_INTERVAL_MS = 200;

export const sendProviderMessageWithRetry = async (
  message: ProviderUiRequest,
  deps: {
    attempts?: number;
    intervalMs?: number;
    send?: typeof sendProviderMessage;
    wait?: (ms: number) => Promise<void>;
  } = {},
): Promise<ProviderIntegrationResponse | null> => {
  const attempts = deps.attempts ?? RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS;
  const intervalMs = deps.intervalMs ?? RETRYABLE_PROVIDER_MESSAGE_INTERVAL_MS;
  const send = deps.send ?? sendProviderMessage;
  const wait =
    deps.wait ??
    ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send(message);
    } catch (error) {
      const code = providerMessageFailureCode(error);
      if (code !== "PROVIDER_MESSAGE_NOT_DELIVERED" || attempt >= attempts)
        throw error;
      await wait(intervalMs * attempt);
    }
  }
};

export const clockTime = (epochMs: number): string => {
  const at = new Date(epochMs);
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
};

export const remainingSpan = (
  deadlineMs: number,
  locale: Locale,
  nowMs: number = Date.now(),
): string => {
  const minutes = Math.max(0, Math.floor((deadlineMs - nowMs) / 60_000));
  const hours = Math.floor(minutes / 60);
  const copy = providerCopy(locale);
  return hours === 0
    ? copy.spanMinutes(minutes)
    : copy.spanHoursMinutes(hours, minutes % 60);
};

export const portalSessionRemaining = (
  deadlineMs: number,
  locale: Locale,
  nowMs: number = Date.now(),
): string => {
  const days = Math.floor(Math.max(0, deadlineMs - nowMs) / 86_400_000);
  if (days < 1) return remainingSpan(deadlineMs, locale, nowMs);
  return providerCopy(locale).spanDays(days);
};

export const compactRemaining = (
  deadlineMs: number,
  nowMs: number = Date.now(),
): string => {
  const minutes = Math.max(0, Math.floor((deadlineMs - nowMs) / 60_000));
  const hours = Math.min(99, Math.floor(minutes / 60));
  return `${hours}:${String(minutes % 60).padStart(2, "0")}`;
};

const DEADLINE_IN_SIGHT_MS = 720 * 60 * 60 * 1_000;

export const sessionDeadlineInSight = (
  deadlineMs: number,
  nowMs: number = Date.now(),
): boolean => deadlineMs - nowMs <= DEADLINE_IN_SIGHT_MS;

export const eventTime = (epochMs: number): string => {
  const at = new Date(epochMs);
  return `${clockTime(epochMs)}:${String(at.getSeconds()).padStart(2, "0")}`;
};

const diagnosticCountPart = (event: ProviderDiagnosticEvent): string => {
  if (event.count === undefined) {
    return "";
  }
  if (event.firstAt === undefined) {
    return `×${event.count}`;
  }
  return `×${event.count} ${eventTime(event.firstAt)}–${eventTime(event.at)}`;
};

export const formatProviderDiagnostic = (
  event: ProviderDiagnosticEvent,
): string =>
  [
    eventTime(event.at),
    event.level,
    event.code,
    diagnosticCountPart(event),
    event.detail ?? "",
  ]
    .filter((part) => part.length > 0)
    .join(" · ");

export const boundedText = (value: string, limit: number): string =>
  value.length <= limit ? value : value.slice(0, Math.max(0, limit - 1)) + "…";

export const formatConfigurationDiagnostic = (
  locale: Locale,
  item: Diagnostic,
): string => {
  const copy = providerCopy(locale);
  const context = [item.profile, item.key]
    .filter((value): value is string => Boolean(value))
    .map((value) => boundedText(value, 80))
    .join("/");
  return [
    copy.severityLabel(item.severity),
    boundedText(item.code, 48),
    context,
    boundedText(item.message, 240),
  ]
    .filter((part) => part.length > 0)
    .join(": ");
};

export interface ProviderStatusText {
  text: string;
  alert: boolean;
}

export const codedText = (message: string, code: string | null): string =>
  `${message} (${code && code.length > 0 ? code : "UNSPECIFIED_FAILURE"})`;

export const failureText = (copy: ProviderCopy, code: string | null): string =>
  code !== null && Object.hasOwn(copy.portalFailures, code)
    ? codedText(
        copy.portalFailures[code as keyof ProviderCopy["portalFailures"]],
        code,
      )
    : codedText(copy.failure, code);

export const describeProviderTerminal = (
  copy: ProviderCopy,
  response: ProviderIntegrationResponse,
): ProviderStatusText => {
  if (!response.ok)
    return {
      text: failureText(
        copy,
        response.status?.failureCode ?? response.code ?? "UNSPECIFIED_FAILURE",
      ),
      alert: true,
    };
  const phase = response.status?.phase;
  return {
    text:
      phase === "empty"
        ? copy.empty
        : phase === "cancelled"
          ? copy.cancelled
          : copy.success,
    alert: false,
  };
};

export const describeProviderPhase = (
  copy: ProviderCopy,
  status: ProviderIntegrationResponse["status"] | null | undefined,
): (ProviderStatusText & { terminal: boolean }) | null => {
  if (!status) return null;
  if (status.phase === "loading")
    return { text: copy.loading, alert: false, terminal: false };
  if (status.phase === "success")
    return { text: copy.success, alert: false, terminal: true };
  if (status.phase === "empty")
    return { text: copy.empty, alert: false, terminal: true };
  if (status.phase === "cancelled")
    return { text: copy.cancelled, alert: false, terminal: true };
  if (status.phase === "failure")
    return {
      text: `${failureText(copy, status.failureCode)}`,
      alert: true,
      terminal: true,
    };
  if (status.phase === "idle")
    return {
      text: failureText(copy, "AUTH_PROTOCOL_REJECTED"),
      alert: true,
      terminal: true,
    };
  return null;
};

export type IdentityCenterField =
  | "startUrl"
  | "oidcRegion"
  | "accountId"
  | "roleName"
  | "fetchProfile";

export type IdentityCenterFormValues = Record<IdentityCenterField, string> & {
  readsS3: boolean;
};

export type IdentityCenterFormResult =
  | {
      ok: true;
      deployment: AwsCredentialDeployment;
      fetchIdentity: ProviderFetchIdentity | null;
    }
  | { ok: false; field: IdentityCenterField };

export const identityCenterDeploymentFromValues = (
  values: IdentityCenterFormValues,
): IdentityCenterFormResult => {
  const startUrl = values.startUrl.trim();
  const oidcRegion = values.oidcRegion.trim();
  const accountId = values.accountId.trim();
  const roleName = values.roleName.trim();
  const fetchProfile = values.fetchProfile.trim();
  if (!validateIdentityCenterStartUrl(startUrl))
    return { ok: false, field: "startUrl" };
  if (!validateIdentityCenterRegion(oidcRegion))
    return { ok: false, field: "oidcRegion" };
  let identity: ProviderFetchIdentity | null = null;
  if (fetchProfile.length > 0) {
    identity = { kind: "profile", profileName: fetchProfile };
  } else if (accountId.length > 0 || roleName.length > 0 || values.readsS3) {
    if (!validateIdentityCenterAccountId(accountId))
      return { ok: false, field: "accountId" };
    if (!validateIdentityCenterRoleName(roleName))
      return { ok: false, field: "roleName" };
    identity = { kind: "assignment", accountId, roleName };
  }
  return {
    ok: true,
    deployment: { kind: "identity-center", startUrl, oidcRegion },
    fetchIdentity: identity,
  };
};

export const parseS3Uri = (
  value: string,
): { bucket: string; key: string } | null => {
  if (!value.startsWith("s3://")) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "s3:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname === "/" ||
    !isDnsCompatibleS3Bucket(parsed.hostname)
  )
    return null;
  let key: string;
  try {
    key = decodeURIComponent(parsed.pathname.slice(1));
  } catch {
    return null;
  }
  return isExactS3Key(key) ? { bucket: parsed.hostname, key } : null;
};

export const parseS3Location = (
  value: string,
): { bucket: string; key: string; region: string | null } | null => {
  if (value.startsWith("s3://")) {
    const parsed = parseS3Uri(value);
    return parsed ? { ...parsed, region: null } : null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.pathname === "/"
  )
    return null;
  const match = /^(.+)\.s3\.([^.]+)\.amazonaws\.com$/.exec(url.hostname);
  if (!match) return null;
  const [, bucket, region] = match;
  if (!isDnsCompatibleS3Bucket(bucket) || !isCommercialAwsRegion(region))
    return null;
  let key: string;
  try {
    key = decodeURIComponent(url.pathname.slice(1));
  } catch {
    return null;
  }
  return isExactS3Key(key) ? { bucket, key, region } : null;
};

export type S3BucketRegionCheck =
  | { kind: "here" }
  | { kind: "elsewhere"; region: string }
  | { kind: "unverified" };

export const checkS3BucketRegion = async (target: {
  bucket: string;
  key: string;
  region: string;
}): Promise<S3BucketRegionCheck> => {
  try {
    const response = await fetch(
      exactS3ObjectUrl({ ...target, expectedVersionId: null }),
      {
        method: "GET",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: networkDeadline(),
      },
    );
    const header = response.headers.get("x-amz-bucket-region")?.trim() ?? null;
    if (
      response.status === 301 &&
      header !== null &&
      header !== target.region &&
      isCommercialAwsRegion(header)
    )
      return { kind: "elsewhere", region: header };
    if (
      (response.status === 200 || response.status === 403) &&
      (header === null || header === target.region)
    )
      return { kind: "here" };
    return { kind: "unverified" };
  } catch {
    return { kind: "unverified" };
  }
};

export type S3LocationGrant =
  | { kind: "granted" }
  | { kind: "denied" }
  | { kind: "elsewhere"; region: string }
  | { kind: "unverified" };

export const grantS3Location = async (
  target: { bucket: string; key: string; region: string },
  giveBack: (origin: string) => Promise<unknown>,
): Promise<S3LocationGrant> => {
  let granted: boolean;
  try {
    granted = await requestExactS3ObjectHostPermissions([target]);
  } catch {
    return { kind: "denied" };
  }
  if (!granted) return { kind: "denied" };
  const check = await checkS3BucketRegion(target);
  if (check.kind === "here") return { kind: "granted" };
  await Promise.resolve()
    .then(() => giveBack(exactS3PermissionOrigin(target)))
    .catch(() => undefined);
  return check.kind === "elsewhere"
    ? { kind: "elsewhere", region: check.region }
    : { kind: "unverified" };
};

export const requestExactS3ObjectHostPermissions = async (
  targets: ReadonlyArray<{ bucket: string; region: string }>,
): Promise<boolean> =>
  chrome.permissions.request({
    origins: [
      ...new Set(targets.map((target) => exactS3PermissionOrigin(target))),
    ],
  });

export const hasExactS3ObjectHostPermissions = async (
  targets: ReadonlyArray<{ bucket: string; region: string }>,
): Promise<boolean> =>
  chrome.permissions.contains({
    origins: [
      ...new Set(targets.map((target) => exactS3PermissionOrigin(target))),
    ],
  });

export const s3UriOfEntry = (
  entry: Extract<ProviderEntry, { kind: "s3" }> | null | undefined,
): string => (entry ? `s3://${entry.bucket}/${entry.key}` : "");

export const providerKindLabel = (
  copy: ProviderCopy,
  kind: ProviderEntryKind,
): string => copy.kindNames[kind];

export const providerEntryDisplayName = (
  copy: ProviderCopy,
  entry: ProviderEntry,
): string => (entry.kind === "project" ? copy.projectProviderName : entry.name);

export const providerSourceKindLabel = (
  copy: ProviderCopy,
  sourceKind: ProviderSourceKind,
): string => copy.sourceKindNames[sourceKind];

export const providerSourceKindHelp = (
  copy: ProviderCopy,
  sourceKind: SelectableProviderSourceKind,
): string => copy.sourceKindHelp[sourceKind];

export const providerSourcesLabel = (
  copy: ProviderCopy,
  entry: ProviderEntry,
): string => {
  const kinds = providerEntrySourceKinds(entry);
  return kinds.length === 0
    ? copy.providerSourcesNone
    : kinds.map((kind) => providerSourceKindLabel(copy, kind)).join(" / ");
};

export type ProviderRowState =
  | ProviderAuthState
  | "disabled"
  | "unreachable"
  | "signed-out"
  | "not-fetched";

export const providerRowState = (
  enabled: boolean,
  authState: ProviderAuthState,
  originsGranted?: boolean,
): ProviderRowState =>
  !enabled
    ? "disabled"
    : authState === "connected" && originsGranted === false
      ? "unreachable"
      : authState;

export const projectProviderRowState = (
  enabled: boolean,
  refresh:
    | Pick<
        ProviderRefreshSummary,
        "lastOutcome" | "lastSuccessAt" | "lastFailureCode"
      >
    | null
    | undefined,
): ProviderRowState =>
  !enabled
    ? "disabled"
    : isProjectSignedOut(refresh)
      ? "signed-out"
      : typeof refresh?.lastSuccessAt === "number"
        ? "connected"
        : "not-fetched";

export const providerRowStateLabel = (
  copy: ProviderCopy,
  state: ProviderRowState,
): string =>
  state === "disabled"
    ? copy.stateDisabled
    : state === "signed-out"
      ? copy.stateSignedOut
      : state === "not-fetched"
        ? copy.stateNotFetched
        : copy.authStateNames[state];

export const providerRowStateMark = (state: ProviderRowState): string =>
  state === "connected"
    ? "●"
    : state === "expired" || state === "unreachable" || state === "signed-out"
      ? "▲"
      : state === "disabled"
        ? "⊘"
        : "○";

export const autoRefreshIntervalLabel = (
  copy: ProviderCopy,
  minutes: AutoRefreshIntervalMinutes,
): string => copy.autoRefreshNames[`${minutes}`];

export const describeSignedIn = (
  user: SignedInUser | null | undefined,
  locale: Locale,
): string | null => {
  if (!user) return null;
  if (user.name !== null && user.email !== null)
    return providerCopy(locale).signedInNameEmail(user.name, user.email);
  return user.name ?? user.email;
};

export const describeProviderLastFetch = (
  copy: ProviderCopy,
  summary: ProviderRefreshSummary | null | undefined,
  locale: Locale,
): { text: string; alert: boolean } => {
  const when = (at: number): string => new Date(at).toLocaleString(locale);
  if (
    !summary ||
    summary.lastAttemptAt === null ||
    summary.lastOutcome === null
  )
    return { text: copy.lastFetchNever, alert: false };
  if (summary.lastOutcome === "ok")
    return {
      text: copy.lastFetchOk(when(summary.lastAttemptAt)),
      alert: false,
    };
  const failed = copy.lastFetchFailed(
    when(summary.lastAttemptAt),
    summary.lastFailureCode ?? "PROVIDER_FAILED",
  );
  return {
    text:
      summary.lastSuccessAt === null
        ? failed
        : `${failed} ${copy.lastFetchLastSuccess(when(summary.lastSuccessAt))}`,
    alert: true,
  };
};

export interface ProviderEntryInput {
  id: string | null;
  name: string;
  kind: ProviderEntryKind;
  enabled: boolean;
  sources: SelectableProviderSourceKind[];
  s3: { bucket: string; key: string; region: string } | null;
  deployment: AwsCredentialDeployment | null;
  fetchIdentity?: ProviderFetchIdentity | null;
  endpoint: string;
  derivedFrom?: string | null;
}

export const buildProviderEntry = (
  input: ProviderEntryInput,
  existingIds: readonly string[],
): ProviderEntry | null => {
  if (input.kind === "project")
    return {
      id: input.id ?? generateProviderEntryId("project", existingIds),
      name: PROJECT_PROVIDER_NAME,
      kind: "project",
      enabled: input.enabled,
    };
  const name = input.name.trim().slice(0, MAX_PROVIDER_NAME_LENGTH);
  if (name.length === 0) return null;
  const id = input.id ?? generateProviderEntryId(input.kind, existingIds);
  if (input.kind === "s3") {
    const sources = canonicalProviderSourceKinds(input.sources);
    if (!input.deployment || sources.length === 0) return null;
    if (sources.includes("s3") && !input.s3) return null;
    return {
      id,
      name,
      kind: "s3",
      enabled: input.enabled,
      sources,
      region: input.s3?.region ?? "",
      bucket: input.s3?.bucket ?? "",
      key: input.s3?.key ?? "",
      awsDeployment: input.deployment,
      fetchIdentity: input.fetchIdentity ?? null,
      derivedFrom: input.derivedFrom ?? null,
    };
  }
  return {
    id,
    name,
    kind: "loopback",
    enabled: input.enabled,
    endpoint: input.endpoint.trim(),
  };
};

export const formatStorageBytes = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export const storageItemLabel = (
  copy: ProviderCopy,
  key: SyncableStorageKey,
): string => copy.storageItemNames[key];

export const storageStateLabel = (
  copy: ProviderCopy,
  state: SyncItemState,
): string => copy.storageStateNames[state];

export const heldLocallyDetail = (
  copy: ProviderCopy,
  items: readonly SyncBudgetItem[],
): string =>
  items
    .filter(
      (item) =>
        item.state === "too-large" ||
        item.state === "quota-exceeded" ||
        item.state === "pending",
    )
    .map(
      (item) =>
        `${storageItemLabel(copy, item.key)} (${formatStorageBytes(
          item.compressedBytes,
        )}, ${storageStateLabel(copy, item.state)})`,
    )
    .join(", ");
