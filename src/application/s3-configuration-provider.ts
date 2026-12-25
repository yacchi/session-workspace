import {
  PROVIDER_SCHEMA_VERSION,
  type ConfigurationProvider,
  type ProviderCredentialsResult,
  type ProviderAuthEnvelope,
  type ProviderConnectResult,
  type ProviderFetchResult,
} from "../domain/configuration-provider";
import {
  DEFAULT_S3_TIMEOUT_MS,
  MAX_S3_SOURCE_BYTES,
  exactS3ObjectUrl,
  s3ObjectKeyAt,
  validateS3ProviderSettings,
  type S3ProviderSettings,
} from "../domain/s3-configuration";
import {
  signS3Get,
  WebCryptoSigV4Gateway,
  hex,
  type SignedS3Get,
  type SigV4CryptoGateway,
} from "../infrastructure/sigv4";
import {
  hasExactS3ProviderPermissions,
  type OptionalHostPermissionGateway,
} from "./s3-host-permission";
import {
  invalidS3KeyVariable,
  resolveS3KeyTemplate,
  s3KeyHasVariables,
} from "../domain/s3-key-template";
import type { SignedInUser } from "../domain/identity-center-authorization";

export interface S3AuthorizationGateway {
  connect(): Promise<ProviderConnectResult>;
  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void>;
  cancel?(): Promise<void>;
  credentials(): Promise<ProviderCredentialsResult>;
}

export type S3FetchGateway = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

const allowedContentTypes = new Set([
  "text/plain",
  "text/ini",
  "text/x-ini",
  "application/x-ini",
  "application/octet-stream",
  "binary/octet-stream",
  "application/json",
]);

const readHeader = (headers: Headers, name: string): string | null => {
  const value = headers.get(name);
  return value === null ? null : value.trim();
};

const validETag = (value: string | null): value is string =>
  value !== null && /^"[a-fA-F0-9]{32}(?:-\d{1,10})?"$/.test(value);
const validVersion = (value: string | null): value is string =>
  value !== null &&
  value.length <= 180 &&
  /^[A-Za-z0-9][A-Za-z0-9._~+=/-]*$/.test(value);
const validSchema = (value: string | null): value is string =>
  value !== null && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);

const parseContentLength = (value: string | null): number | null => {
  if (value === null || !/^(?:0|[1-9]\d*)$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

const contentTypeAllowed = (
  value: string | null,
  allowJson = false,
): boolean => {
  if (value === null) return false;
  const [mediaType, ...parameters] = value
    .split(";")
    .map((part) => part.trim().toLowerCase());
  if (!allowedContentTypes.has(mediaType)) return false;
  if (mediaType === "application/json" && !allowJson) return false;
  return parameters.every(
    (parameter) =>
      parameter === "charset=utf-8" || parameter === 'charset="utf-8"',
  );
};

const readBoundedBody = async (
  response: Response,
  declaredLength: number,
): Promise<Uint8Array | null> => {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      if (!(next.value instanceof Uint8Array)) return null;
      total += next.value.byteLength;
      if (total > MAX_S3_SOURCE_BYTES || total > declaredLength) {
        await reader.cancel();
        return null;
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (total !== declaredLength) return null;
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
};

const providerRevision = (versionId: string | null, etag: string): string =>
  versionId !== null ? `version:${versionId}` : `etag:${etag.slice(1, -1)}`;

export class S3ConfigurationProvider implements ConfigurationProvider {
  readonly providerId: string;

  constructor(
    private readonly settings: S3ProviderSettings,
    private readonly authorization: S3AuthorizationGateway,
    private readonly permissions: OptionalHostPermissionGateway,
    private readonly fetchGateway: S3FetchGateway = (input, init) =>
      fetch(input, init),
    private readonly now: () => number = Date.now,
    private readonly cryptoGateway: SigV4CryptoGateway = new WebCryptoSigV4Gateway(),
    private readonly timeoutMs = DEFAULT_S3_TIMEOUT_MS,
    private readonly onAuthRejected?: (reason: string) => void,
    private readonly keyIdentity: () => Promise<SignedInUser | null> = async () =>
      null,
  ) {
    this.providerId = settings.providerId;
  }

  connect(): Promise<ProviderConnectResult> {
    return this.authorization.connect();
  }

  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void> {
    return this.authorization.disconnect(authRuntime);
  }

  async cancel(): Promise<void> {
    await this.authorization.cancel?.();
  }

  async fetchCandidate(
    authRuntime: ProviderAuthEnvelope | null,
  ): Promise<ProviderFetchResult> {
    if (
      !validateS3ProviderSettings(this.settings) ||
      !Number.isSafeInteger(this.timeoutMs) ||
      this.timeoutMs < 1_000 ||
      this.timeoutMs > 60_000
    )
      return { kind: "failed", code: "S3_SETTINGS_INVALID" };
    if (!(await hasExactS3ProviderPermissions(this.settings, this.permissions)))
      return { kind: "failed", code: "PERMISSION_DENIED" };
    const now = this.now();
    const authFailed = (reason: string): ProviderFetchResult => {
      this.onAuthRejected?.(reason);
      return { kind: "auth-failed" };
    };
    if (!authRuntime) return authFailed("missing-runtime");
    if (authRuntime.providerId !== this.providerId)
      return authFailed("provider-mismatch");
    if (authRuntime.expiresAt <= now) return authFailed("runtime-expired");
    const configured = this.settings.key;
    if (
      typeof configured !== "string" &&
      configured.some((key) => invalidS3KeyVariable(key) !== null)
    )
      return { kind: "failed", code: "S3_KEY_VARIABLE_UNKNOWN" };
    const shared =
      typeof configured === "string" ? await this.fillKey(configured) : null;
    if (shared?.ok === false) return { kind: "failed", code: shared.code };
    const obtained = await this.authorization.credentials();
    if (obtained.kind === "cancelled") return { kind: "cancelled" };
    if (obtained.kind === "retryable" || obtained.kind === "denied")
      return { kind: "failed", code: obtained.code };
    if (obtained.kind === "expired") return authFailed("credentials-expired");
    if (obtained.kind === "none")
      return { kind: "failed", code: "FETCH_IDENTITY_UNRESOLVED" };
    const credentials = obtained.credentials;
    if (credentials.expiresAt <= now)
      return { kind: "failed", code: "CREDENTIALS_INVALID" };
    if (
      credentials.accessKeyId.trim() !== credentials.accessKeyId ||
      credentials.secretAccessKey.trim() !== credentials.secretAccessKey ||
      credentials.sessionToken.trim() !== credentials.sessionToken
    )
      return { kind: "failed", code: "CREDENTIALS_INVALID" };
    const selected = s3ObjectKeyAt(configured, obtained.patternIndex);
    if (selected === null)
      return { kind: "failed", code: "S3_SETTINGS_INVALID" };
    const filled = shared ?? (await this.fillKey(selected));
    if (!filled.ok) return { kind: "failed", code: filled.code };
    const { key } = filled;
    const target = exactS3ObjectUrl({ ...this.settings, key });
    let signed;
    try {
      signed = await signS3Get(
        {
          url: target,
          region: this.settings.region,
          credentials,
          now: new Date(now),
          ifNoneMatch: this.settings.expectedETag ?? undefined,
        },
        this.cryptoGateway,
      );
    } catch {
      return { kind: "failed", code: "SIGNING_FAILED" };
    }
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const timeoutResult = new Promise<ProviderFetchResult>((resolve) => {
      timeout = setTimeout(() => {
        resolve({ kind: "failed", code: "TIMEOUT" });
        controller.abort();
      }, this.timeoutMs);
    });
    try {
      return await Promise.race([
        this.fetchSignedCandidate(signed, target, key, controller.signal, now),
        timeoutResult,
      ]);
    } catch {
      return { kind: "failed", code: "PROVIDER_UNAVAILABLE" };
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }

  private async fillKey(
    key: string,
  ): Promise<ReturnType<typeof resolveS3KeyTemplate>> {
    if (!s3KeyHasVariables(key)) return { ok: true, key };
    let identity: SignedInUser | null;
    try {
      identity = await this.keyIdentity();
    } catch {
      identity = null;
    }
    return resolveS3KeyTemplate(key, identity);
  }

  private async fetchSignedCandidate(
    signed: SignedS3Get,
    target: URL,
    key: string,
    signal: AbortSignal,
    now: number,
  ): Promise<ProviderFetchResult> {
    const response = await this.fetchGateway(signed.url, {
      method: "GET",
      headers: signed.headers,
      body: null,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal,
    });
    if (response.redirected || response.type === "opaqueredirect")
      return { kind: "failed", code: "REDIRECT_REJECTED" };
    if (response.type !== "cors" && response.type !== "basic")
      return { kind: "failed", code: "CORS_REJECTED" };
    if (response.url !== target.href)
      return { kind: "failed", code: "ENDPOINT_MISMATCH" };
    if (response.status === 401 || response.status === 403) {
      this.onAuthRejected?.(`s3-http-${response.status}`);
      return { kind: "failed", code: "ACCESS_DENIED" };
    }
    if (response.status !== 200 && response.status !== 304)
      return { kind: "failed", code: "STATUS_REJECTED" };
    const etag = readHeader(response.headers, "etag");
    const versionId = readHeader(response.headers, "x-amz-version-id");
    const schema = readHeader(response.headers, "x-amz-meta-arw-schema");
    if (!validETag(etag)) return { kind: "failed", code: "ETAG_REJECTED" };
    if (
      this.settings.expectedETag !== null &&
      etag !== this.settings.expectedETag
    )
      return { kind: "failed", code: "ETAG_REJECTED" };
    if (versionId !== null && !validVersion(versionId))
      return { kind: "failed", code: "VERSION_REJECTED" };
    if (
      this.settings.expectedVersionId !== null &&
      versionId !== this.settings.expectedVersionId
    )
      return { kind: "failed", code: "VERSION_REJECTED" };
    if (schema !== null && !validSchema(schema))
      return { kind: "failed", code: "SCHEMA_REJECTED" };
    if (
      this.settings.expectedSchema !== null &&
      schema !== this.settings.expectedSchema
    )
      return { kind: "failed", code: "SCHEMA_REJECTED" };
    if (response.status === 304) return { kind: "empty" };
    if (readHeader(response.headers, "content-encoding") !== null)
      return { kind: "failed", code: "CONTENT_LENGTH_REJECTED" };
    if (!contentTypeAllowed(readHeader(response.headers, "content-type"), true))
      return { kind: "failed", code: "CONTENT_TYPE_REJECTED" };
    const declaredLength = parseContentLength(
      readHeader(response.headers, "content-length"),
    );
    if (declaredLength === null || declaredLength > MAX_S3_SOURCE_BYTES)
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
    const digestSha256 = hex(
      await this.cryptoGateway.sha256(new TextEncoder().encode(sourceText)),
    );
    const common = {
      schemaVersion: PROVIDER_SCHEMA_VERSION,
      providerId: this.providerId,
      candidateId: `s3:${digestSha256.slice(0, 32)}:${now}`,
      digestSha256,
      providerRevision: providerRevision(versionId, etag),
      fetchedAt: now,
      sourceIdentity: {
        kind: "s3",
        bucket: this.settings.bucket,
        key,
        region: this.settings.region,
      },
    } as const;
    return { kind: "candidate", candidate: { ...common, sourceText } };
  }
}
