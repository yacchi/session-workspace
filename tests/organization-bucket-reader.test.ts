import { describe, expect, it, vi } from "vitest";
import { WebCryptoSigV4Gateway, signS3Get } from "../src/infrastructure/sigv4";
import {
  createOrganizationObjectReader,
  type OrganizationObjectRequest,
} from "../src/infrastructure/organization-bucket-reader";

const url = new URL(
  "https://example-org-settings.s3.us-east-1.amazonaws.com/organization.json",
);
const now = Date.UTC(2025, 0, 2, 3, 4, 5);
const credentials = {
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret-value",
  sessionToken: "sanitized-session-value",
};
const emptyHash =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

const request = (
  overrides: Partial<OrganizationObjectRequest> = {},
): OrganizationObjectRequest => ({
  url,
  region: "us-east-1",
  expectedBucketOwner: "111122223333",
  credentials,
  maxBytes: 16,
  ...overrides,
});

const responseWith = (
  status: number,
  body: string | null = null,
  extra: Partial<Record<"redirected" | "type", unknown>> = {},
): Response => {
  const response = new Response(body, { status: 200 });
  Object.defineProperty(response, "status", { value: status });
  for (const [key, value] of Object.entries(extra))
    Object.defineProperty(response, key, { value });
  return response;
};

const readerWith = (fetchImpl: typeof fetch) =>
  createOrganizationObjectReader({ fetch: fetchImpl, now: () => now });

describe("signS3Get with an expected bucket owner", () => {
  it("signs x-amz-expected-bucket-owner and returns it with the request", async () => {
    const signed = await signS3Get(
      {
        url,
        region: "us-east-1",
        credentials,
        now: new Date(now),
        expectedBucketOwner: "111122223333",
      },
      new WebCryptoSigV4Gateway(),
    );
    expect(signed.canonicalRequest).toBe(
      [
        "GET",
        "/organization.json",
        "",
        "host:example-org-settings.s3.us-east-1.amazonaws.com",
        `x-amz-content-sha256:${emptyHash}`,
        "x-amz-date:20250102T030405Z",
        "x-amz-expected-bucket-owner:111122223333",
        "x-amz-security-token:sanitized-session-value",
        "",
        "host;x-amz-content-sha256;x-amz-date;x-amz-expected-bucket-owner;x-amz-security-token",
        emptyHash,
      ].join("\n"),
    );
    expect(signed.signedHeaders).toBe(
      "host;x-amz-content-sha256;x-amz-date;x-amz-expected-bucket-owner;x-amz-security-token",
    );
    expect(signed.headers["x-amz-expected-bucket-owner"]).toBe("111122223333");
    expect(signed.headers.authorization).toContain(
      "SignedHeaders=host;x-amz-content-sha256;x-amz-date;x-amz-expected-bucket-owner;x-amz-security-token",
    );
  });
});

describe("createOrganizationObjectReader", () => {
  it.each<[string, () => Response, unknown]>([
    [
      "a 200 body",
      () => responseWith(200, '{"a":1}'),
      { ok: true, text: '{"a":1}' },
    ],
    ["an empty 200 body", () => responseWith(200, ""), { ok: true, text: "" }],
    [
      "a 200 body of exactly maxBytes",
      () => responseWith(200, "0123456789abcdef"),
      { ok: true, text: "0123456789abcdef" },
    ],
    [
      "a 200 body one byte over maxBytes",
      () => responseWith(200, "0123456789abcdefg"),
      { ok: false, code: "TOO_LARGE" },
    ],
    ["401", () => responseWith(401), { ok: false, code: "ACCESS_DENIED" }],
    ["403", () => responseWith(403), { ok: false, code: "ACCESS_DENIED" }],
    ["404", () => responseWith(404), { ok: false, code: "NOT_FOUND" }],
    ["301", () => responseWith(301), { ok: false, code: "UNAVAILABLE" }],
    ["304", () => responseWith(304), { ok: false, code: "UNAVAILABLE" }],
    ["400", () => responseWith(400), { ok: false, code: "UNAVAILABLE" }],
    ["500", () => responseWith(500), { ok: false, code: "UNAVAILABLE" }],
    ["status 0", () => responseWith(0), { ok: false, code: "UNAVAILABLE" }],
    [
      "a redirected 200",
      () => responseWith(200, "{}", { redirected: true }),
      { ok: false, code: "UNAVAILABLE" },
    ],
    [
      "an opaqueredirect",
      () => responseWith(200, null, { type: "opaqueredirect" }),
      { ok: false, code: "UNAVAILABLE" },
    ],
  ])("maps %s", async (_name, respond, expected) => {
    const fetchMock = vi.fn<typeof fetch>(async () => respond());
    const result = await readerWith(fetchMock)(request());
    expect(result).toEqual(expected);
  });

  it("counts bytes, not characters, against maxBytes", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () =>
      responseWith(200, "日本"),
    );
    const result = await readerWith(fetchMock)(request({ maxBytes: 5 }));
    expect(result).toEqual({ ok: false, code: "TOO_LARGE" });
  });

  it.each<[string, () => Promise<Response>]>([
    ["a TypeError", async () => Promise.reject(new TypeError("network"))],
    [
      "an AbortError",
      async () => Promise.reject(new DOMException("aborted", "AbortError")),
    ],
  ])("returns UNAVAILABLE when fetch rejects with %s", async (_name, fail) => {
    const fetchMock = vi.fn<typeof fetch>(fail);
    const result = await readerWith(fetchMock)(request());
    expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
  });

  it.each<[string, Partial<OrganizationObjectRequest>]>([
    [
      "an http URL",
      {
        url: new URL(
          "http://example-org-settings.s3.us-east-1.amazonaws.com/organization.json",
        ),
      },
    ],
    [
      "a session token with surrounding space",
      { credentials: { ...credentials, sessionToken: " x" } },
    ],
  ])(
    "returns UNAVAILABLE without calling fetch for %s",
    async (_name, overrides) => {
      const fetchMock = vi.fn<typeof fetch>(async () =>
        responseWith(200, "{}"),
      );
      const result = await readerWith(fetchMock)(request(overrides));
      expect(result).toEqual({ ok: false, code: "UNAVAILABLE" });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("sends the signed GET with the expected-owner header and the no-redirect init", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => responseWith(200, "{}"));
    await readerWith(fetchMock)(request());
    const [input, init] = fetchMock.mock.calls[0];
    expect(input).toBe(url.href);
    expect(init).toMatchObject({
      method: "GET",
      body: null,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    expect(
      (init?.headers as Record<string, string>)["x-amz-expected-bucket-owner"],
    ).toBe("111122223333");
  });

  it.each([403, 404, 500])(
    "does not read the body of a %i response",
    async (status) => {
      const response = responseWith(status, "secret error body");
      const fetchMock = vi.fn<typeof fetch>(async () => response);
      await readerWith(fetchMock)(request());
      expect(response.bodyUsed).toBe(false);
    },
  );

  it("aborts the fetch signal when the caller's signal aborts", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => responseWith(200, "{}"));
    const controller = new AbortController();
    await readerWith(fetchMock)(request({ signal: controller.signal }));
    const [, init] = fetchMock.mock.calls[0];
    expect(init?.signal?.aborted).toBe(false);
    controller.abort();
    expect(init?.signal?.aborted).toBe(true);
  });

  it("keeps the secret and token out of the result", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => responseWith(403));
    const result = await readerWith(fetchMock)(request());
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(credentials.secretAccessKey);
    expect(serialized).not.toContain(credentials.sessionToken);
  });
});
