import {
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ConfigurationProvider,
  type ProviderAuthEnvelope,
  type ProviderConnectResult,
  type ProviderFetchResult,
} from "../domain/configuration-provider";
import {
  DEFAULT_LOOPBACK_TIMEOUT_MS,
  MAX_LOOPBACK_SOURCE_BYTES,
  exactLoopbackEndpoint,
  validateLoopbackProviderSettings,
  type ExactLoopbackEndpoint,
  type LoopbackProviderSettings,
} from "../domain/loopback-configuration";
import {
  hasExactLoopbackPermissions,
  type OptionalLoopbackPermissionGateway,
} from "./loopback-host-permission";

export type LoopbackFetchGateway = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const allowedContentTypes = new Set([
  "text/plain",
  "text/ini",
  "text/x-ini",
  "application/x-ini",
  "application/json",
]);

const readHeader = (headers: Headers, name: string): string | null => {
  const value = headers.get(name);
  return value === null ? null : value.trim();
};

const contentTypeAllowed = (
  value: string | null,
  allowJson: boolean,
): boolean => {
  if (value === null) return false;
  const [mediaType, ...parameters] = value
    .split(";")
    .map((part) => part.trim().toLowerCase());
  return (
    allowedContentTypes.has(mediaType) &&
    (mediaType !== "application/json" || allowJson) &&
    parameters.every(
      (parameter) =>
        parameter === "charset=utf-8" || parameter === 'charset="utf-8"',
    )
  );
};

const declaredContentLength = (
  value: string | null,
): number | null | "invalid" => {
  if (value === null) return null;
  if (!/^(?:0|[1-9]\d*)$/.test(value)) return "invalid";
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : "invalid";
};

const readBoundedBody = async (
  response: Response,
  declaredLength: number | null,
): Promise<Uint8Array | null> => {
  if (!response.body)
    return declaredLength === null || declaredLength === 0
      ? new Uint8Array()
      : null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (!(next.value instanceof Uint8Array)) return null;
      total += next.value.byteLength;
      if (
        total > MAX_LOOPBACK_SOURCE_BYTES ||
        (declaredLength !== null && total > declaredLength)
      ) {
        await reader.cancel();
        return null;
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (declaredLength !== null && total !== declaredLength) return null;
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
};

const revisionHeader = (value: string | null): string | null =>
  value !== null && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,190}$/.test(value)
    ? value
    : null;

export class LoopbackConfigurationProvider implements ConfigurationProvider {
  readonly providerId: string;

  constructor(
    private readonly settings: LoopbackProviderSettings,
    private readonly permissions: OptionalLoopbackPermissionGateway,
    private readonly fetchGateway: LoopbackFetchGateway = (input, init) =>
      fetch(input, init),
    private readonly now: () => number = Date.now,
    private readonly timeoutMs = DEFAULT_LOOPBACK_TIMEOUT_MS,
    private readonly createAbortController: () => AbortController = () =>
      new AbortController(),
  ) {
    this.providerId = settings.providerId;
  }

  async connect(): Promise<ProviderConnectResult> {
    if (!this.validEnabledSettings())
      return { kind: "failed", code: "PROVIDER_UNAVAILABLE" };
    return (await hasExactLoopbackPermissions(this.settings, this.permissions))
      ? { kind: "connected", authRuntime: null }
      : { kind: "failed", code: "PERMISSION_DENIED" };
  }

  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void> {
    void authRuntime;
    return Promise.resolve();
  }

  async fetchCandidate(
    authRuntime: ProviderAuthEnvelope | null,
  ): Promise<ProviderFetchResult> {
    if (authRuntime !== null || !this.validEnabledSettings())
      return { kind: "failed", code: "PROVIDER_UNAVAILABLE" };
    if (!(await hasExactLoopbackPermissions(this.settings, this.permissions)))
      return { kind: "failed", code: "PERMISSION_DENIED" };
    const endpoint = exactLoopbackEndpoint(this.settings);
    if (!endpoint) return { kind: "failed", code: "ENDPOINT_MISMATCH" };
    const controller = this.createAbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const timeoutResult = new Promise<ProviderFetchResult>((resolve) => {
      timeout = setTimeout(() => {
        controller.abort();
        resolve({ kind: "failed", code: "TIMEOUT" });
      }, this.timeoutMs);
    });
    const fetchResult = this.fetchCandidateFrom(
      endpoint,
      controller.signal,
    ).catch(
      (): ProviderFetchResult => ({
        kind: "failed",
        code: "PROVIDER_UNAVAILABLE",
      }),
    );
    try {
      return await Promise.race([fetchResult, timeoutResult]);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  private validEnabledSettings(): boolean {
    return (
      validateLoopbackProviderSettings(this.settings) &&
      this.settings.enabled &&
      Number.isSafeInteger(this.timeoutMs) &&
      this.timeoutMs >= 100 &&
      this.timeoutMs <= 60_000
    );
  }

  private async fetchCandidateFrom(
    endpoint: ExactLoopbackEndpoint,
    signal: AbortSignal,
  ): Promise<ProviderFetchResult> {
    const response = await this.fetchGateway(endpoint.endpoint, {
      method: "GET",
      body: null,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
      headers: {
        accept:
          "text/plain, text/ini, text/x-ini, application/x-ini, application/json",
      },
    });
    if (response.redirected || response.type === "opaqueredirect")
      return { kind: "failed", code: "REDIRECT_REJECTED" };
    if (response.type !== "cors" && response.type !== "basic")
      return { kind: "failed", code: "CORS_REJECTED" };
    let finalUrl: string;
    try {
      finalUrl = new URL(response.url).href;
    } catch {
      return { kind: "failed", code: "ENDPOINT_MISMATCH" };
    }
    if (finalUrl !== endpoint.comparableUrl)
      return { kind: "failed", code: "ENDPOINT_MISMATCH" };
    if (response.status !== 200 && response.status !== 304)
      return { kind: "failed", code: "STATUS_REJECTED" };
    if (response.status === 304) return { kind: "empty" };
    if (readHeader(response.headers, "content-encoding") !== null)
      return { kind: "failed", code: "CONTENT_LENGTH_REJECTED" };
    if (!contentTypeAllowed(readHeader(response.headers, "content-type"), true))
      return { kind: "failed", code: "CONTENT_TYPE_REJECTED" };
    const declaredLength = declaredContentLength(
      readHeader(response.headers, "content-length"),
    );
    if (
      declaredLength === "invalid" ||
      (declaredLength !== null && declaredLength > MAX_LOOPBACK_SOURCE_BYTES)
    )
      return { kind: "failed", code: "CONTENT_LENGTH_REJECTED" };
    const bytes = await readBoundedBody(response, declaredLength);
    if (bytes === null)
      return { kind: "failed", code: "CONTENT_LENGTH_REJECTED" };
    if (bytes.byteLength === 0) return { kind: "empty" };
    let sourceText: string;
    try {
      sourceText = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return { kind: "failed", code: "UTF8_REJECTED" };
    }
    const revision = readHeader(response.headers, "x-arw-revision");
    const validatedRevision = revisionHeader(revision);
    if (revision !== null && validatedRevision === null)
      return { kind: "failed", code: "VERSION_REJECTED" };
    const digestSha256 = await sha256Hex(sourceText);
    const fetchedAt = this.now();
    const common = {
      schemaVersion: PROVIDER_SCHEMA_VERSION,
      providerId: this.providerId,
      candidateId: `loopback:${digestSha256.slice(0, 32)}:${fetchedAt}`,
      digestSha256,
      providerRevision:
        validatedRevision === null
          ? `sha256:${digestSha256}`
          : `revision:${validatedRevision}`,
      fetchedAt,
      sourceIdentity: {
        kind: "loopback",
        endpoint: this.settings.endpoint ?? "",
      },
    } as const;
    return { kind: "candidate", candidate: { ...common, sourceText } };
  }
}
