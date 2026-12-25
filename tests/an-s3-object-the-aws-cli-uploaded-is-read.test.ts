import { describe, expect, it, vi } from "vitest";
import type {
  ProviderAuthRuntime,
  ProviderConnectResult,
  ProviderCredentialsResult,
} from "../src/domain/configuration-provider";
import {
  exactS3ObjectUrl,
  type S3ProviderSettings,
} from "../src/domain/s3-configuration";
import { WebCryptoSigV4Gateway } from "../src/infrastructure/sigv4";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import {
  S3ConfigurationProvider,
  type S3AuthorizationGateway,
} from "../src/application/s3-configuration-provider";

type LiteralS3Settings = S3ProviderSettings & { key: string };

const now = Date.parse("2025-01-02T03:04:05.000Z");
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const etag = '"00000000000000000000000000000000"';
const settings = (): LiteralS3Settings => ({
  schemaVersion: 1,
  providerId: "s3-config",
  region: "us-east-1",
  bucket: "example-bucket",
  key: "folder/a b/日本.ini",
  expectedETag: null,
  expectedVersionId: null,
  expectedSchema: null,
});

const authRuntime = (): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now - 1_000,
  expiresAt: now + 60_000,
});

const temporaryCredentials = {
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret-value",
  sessionToken: "sanitized-session-value",
  expiresAt: now + 60_000,
};

const authorization: S3AuthorizationGateway = {
  credentials: vi.fn(
    async (): Promise<ProviderCredentialsResult> => ({
      kind: "credentials",
      patternIndex: 0,
      credentials: temporaryCredentials,
    }),
  ),
  connect: vi.fn(
    async (): Promise<ProviderConnectResult> => ({
      kind: "connected",
      authRuntime: authRuntime(),
    }),
  ),
  disconnect: vi.fn(async () => undefined),
};

const permissions = (): OptionalHostPermissionGateway => ({
  contains: vi.fn(async () => true),
  request: vi.fn(async () => true),
});

const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

const response = (
  options: {
    body?: Uint8Array[];
    headers?: Record<string, string>;
  } = {},
): Response => {
  const selected = settings();
  const body = options.body ?? [bytes(goodIni)];
  const length = body.reduce((total, chunk) => total + chunk.byteLength, 0);
  return {
    status: 200,
    type: "cors",
    redirected: false,
    url: exactS3ObjectUrl(selected).href,
    headers: new Headers({
      "content-length": String(length),
      "content-type": "text/plain; charset=utf-8",
      etag,
      ...options.headers,
    }),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of body) controller.enqueue(chunk);
        controller.close();
      },
    }),
  } as Response;
};

const provider = (
  fetchGateway: (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => Promise<Response>,
) =>
  new S3ConfigurationProvider(
    settings(),
    authorization,
    permissions(),
    fetchGateway,
    () => now,
    new WebCryptoSigV4Gateway(),
    15_000,
  );

const fetchWith = (options: Parameters<typeof response>[0]) =>
  provider(async () => response(options)).fetchCandidate(authRuntime());

describe("an S3 object the AWS CLI uploaded is read", () => {
  it("accepts binary/octet-stream as the INI text", async () => {
    const result = await fetchWith({
      headers: { "content-type": "binary/octet-stream" },
    });
    expect(result.kind).toBe("candidate");
    if (result.kind !== "candidate") return;
    expect(result.candidate.sourceText).toBe(goodIni);
  });

  it("accepts application/octet-stream with and without charset utf-8", async () => {
    for (const contentType of [
      "application/octet-stream",
      "application/octet-stream; charset=utf-8",
    ]) {
      const result = await fetchWith({
        headers: { "content-type": contentType },
      });
      expect(result.kind).toBe("candidate");
    }
  });

  it("accepts binary/octet-stream with an upper-case media type or charset utf-8", async () => {
    for (const contentType of [
      "Binary/Octet-Stream",
      "binary/octet-stream; charset=utf-8",
    ]) {
      const result = await fetchWith({
        headers: { "content-type": contentType },
      });
      expect(result.kind).toBe("candidate");
    }
  });

  it("rejects text/html content", async () => {
    await expect(
      fetchWith({ headers: { "content-type": "text/html" } }),
    ).resolves.toEqual({ kind: "failed", code: "CONTENT_TYPE_REJECTED" });
  });

  it("rejects binary/octet-stream with a parameter other than charset utf-8", async () => {
    for (const contentType of [
      "binary/octet-stream; charset=latin1",
      "binary/octet-stream; boundary=x",
    ])
      await expect(
        fetchWith({ headers: { "content-type": contentType } }),
      ).resolves.toEqual({ kind: "failed", code: "CONTENT_TYPE_REJECTED" });
  });

  it("rejects a binary/octet-stream body that is not valid UTF-8", async () => {
    await expect(
      fetchWith({
        body: [new Uint8Array([0xc3, 0x28])],
        headers: { "content-type": "binary/octet-stream" },
      }),
    ).resolves.toEqual({ kind: "failed", code: "UTF8_REJECTED" });
  });

  it("rejects a content-encoded binary/octet-stream body", async () => {
    await expect(
      fetchWith({
        headers: {
          "content-type": "binary/octet-stream",
          "content-encoding": "gzip",
        },
      }),
    ).resolves.toEqual({ kind: "failed", code: "CONTENT_LENGTH_REJECTED" });
  });

  it("rejects a binary/octet-stream body longer than its declared length", async () => {
    await expect(
      fetchWith({
        headers: {
          "content-type": "binary/octet-stream",
          "content-length": "2",
        },
      }),
    ).resolves.toEqual({ kind: "failed", code: "CONTENT_LENGTH_REJECTED" });
  });
});
