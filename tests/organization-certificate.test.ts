import { beforeAll, describe, expect, it } from "vitest";
import { fromBase64Url, toBase64Url } from "../src/domain/base64url";
import {
  type CertificateKey,
  ORGANIZATION_SETTINGS_FEATURE,
  verifyOrganizationCertificate,
} from "../src/domain/organization-certificate";

const encoder = new TextEncoder();
const ACCOUNT_ID = "111122223333";
const OTHER_ACCOUNT_ID = "210987654321";
const EXPIRES_AT = Date.parse("2027-12-15T00:00:00Z");
const NOW = Date.parse("2026-12-15T00:00:00Z");
const HEADER = '{"alg":"ES256","kid":"test-key-1"}';

const basePayload = {
  version: 1,
  accountIds: [ACCOUNT_ID],
  expiresAt: "2027-12-15T00:00:00Z",
  features: [ORGANIZATION_SETTINGS_FEATURE],
};

const payloadText = (overrides: Record<string, unknown> = {}): string =>
  JSON.stringify({ ...basePayload, ...overrides });

const b64 = (text: string): string => toBase64Url(encoder.encode(text));

let privateKey: CryptoKey;
let testKey: CertificateKey;
let otherPrivateKey: CryptoKey;

const sign = async (signingInput: string, key: CryptoKey): Promise<string> =>
  toBase64Url(
    new Uint8Array(
      await crypto.subtle.sign(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        encoder.encode(signingInput),
      ),
    ),
  );

const issue = async (
  header: string,
  payload: string,
  key: CryptoKey = privateKey,
): Promise<string> => {
  const signingInput = `${b64(header)}.${b64(payload)}`;
  return `${signingInput}.${await sign(signingInput, key)}`;
};

const verify = (
  text: string,
  overrides: Partial<Parameters<typeof verifyOrganizationCertificate>[1]> = {},
) =>
  verifyOrganizationCertificate(text, {
    accountId: ACCOUNT_ID,
    now: NOW,
    keys: [testKey],
    ...overrides,
  });

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const otherPair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  privateKey = pair.privateKey;
  otherPrivateKey = otherPair.privateKey;
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  testKey = {
    kid: "test-key-1",
    jwk: {
      kty: "EC",
      crv: "P-256",
      x: jwk.x as string,
      y: jwk.y as string,
    },
  };
});

describe("verifyOrganizationCertificate", () => {
  it("accepts a valid certificate and reports its expiry in epoch ms", async () => {
    const text = await issue(HEADER, payloadText());
    expect(await verify(text)).toEqual({ ok: true, expiresAt: EXPIRES_AT });
  });

  it("trims surrounding whitespace before parsing", async () => {
    const text = await issue(HEADER, payloadText());
    expect(await verify(`  ${text}\n`)).toEqual({
      ok: true,
      expiresAt: EXPIRES_AT,
    });
  });

  it("verifies the signature over the received segments, not re-serialized JSON", async () => {
    const text = await issue(
      '{"alg": "ES256", "kid": "test-key-1"}',
      payloadText(),
    );
    expect(await verify(text)).toEqual({ ok: true, expiresAt: EXPIRES_AT });
  });

  it("allows unknown feature names next to the settings feature", async () => {
    const text = await issue(
      HEADER,
      payloadText({ features: [ORGANIZATION_SETTINGS_FEATURE, "future-x"] }),
    );
    expect(await verify(text)).toEqual({ ok: true, expiresAt: EXPIRES_AT });
  });

  it.each([
    ["alg none", '{"alg":"none","kid":"test-key-1"}'],
    ["alg HS256", '{"alg":"HS256","kid":"test-key-1"}'],
    ["alg ES384", '{"alg":"ES384","kid":"test-key-1"}'],
    ["extra header key", '{"alg":"ES256","kid":"test-key-1","typ":"JWT"}'],
  ])("rejects a header with %s as malformed", async (_, header) => {
    const text = await issue(header, payloadText());
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_MALFORMED",
      expiresAt: null,
    });
  });

  it.each([
    ["an extra payload key", payloadText({ extra: true })],
    ["version 2", payloadText({ version: 2 })],
    ["an empty accountIds list", payloadText({ accountIds: [] })],
    [
      "101 account ids",
      payloadText({
        accountIds: Array.from({ length: 101 }, (_, index) =>
          String(index).padStart(12, "1"),
        ),
      }),
    ],
    [
      "a duplicate account id",
      payloadText({ accountIds: [ACCOUNT_ID, ACCOUNT_ID] }),
    ],
    ["an 11-digit account id", payloadText({ accountIds: ["11112222333"] })],
    ["a date without a time", payloadText({ expiresAt: "2027-12-15" })],
    [
      "an impossible date that Date.parse rejects",
      payloadText({ expiresAt: "2027-13-45T00:00:00Z" }),
    ],
    ["an empty features list", payloadText({ features: [] })],
    [
      "17 features",
      payloadText({
        features: Array.from({ length: 17 }, (_, index) => `feature-${index}`),
      }),
    ],
    [
      "a feature name with capitals",
      payloadText({ features: ["Organization"] }),
    ],
    [
      "duplicate features",
      payloadText({
        features: [
          ORGANIZATION_SETTINGS_FEATURE,
          ORGANIZATION_SETTINGS_FEATURE,
        ],
      }),
    ],
  ])("rejects a payload with %s as malformed", async (_, payload) => {
    const text = await issue(HEADER, payload);
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_MALFORMED",
      expiresAt: null,
    });
  });

  it.each([
    [
      "two parts",
      async () =>
        (await issue(HEADER, payloadText())).split(".").slice(0, 2).join("."),
    ],
    ["four parts", async () => `${await issue(HEADER, payloadText())}.AA`],
    [
      "an empty part",
      async () => (await issue(HEADER, payloadText())).replace(/[^.]+$/, ""),
    ],
    ["base64 padding", async () => `${await issue(HEADER, payloadText())}=`],
    [
      "a plus sign",
      async () => `+${(await issue(HEADER, payloadText())).slice(1)}`,
    ],
    [
      "a non-JSON payload",
      async () => `${b64(HEADER)}.${b64("{not json")}.${b64("x")}`,
    ],
    [
      "a JSON array payload",
      async () => `${b64(HEADER)}.${b64("[]")}.${b64("x")}`,
    ],
  ])("rejects text with %s as malformed", async (_, build) => {
    expect(await verify(await build())).toEqual({
      ok: false,
      code: "CERTIFICATE_MALFORMED",
      expiresAt: null,
    });
  });

  it("rejects text longer than the size limit before trimming", async () => {
    const text = await issue(HEADER, payloadText());
    const oversized = text + " ".repeat(8193 - text.length);
    expect(await verify(oversized)).toEqual({
      ok: false,
      code: "CERTIFICATE_MALFORMED",
      expiresAt: null,
    });
  });

  it("treats invalid UTF-8 in a segment as malformed without throwing", async () => {
    const headerBytes = toBase64Url(new Uint8Array([0xff, 0xfe]));
    const text = `${headerBytes}.${b64(payloadText())}.${b64("sig")}`;
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_MALFORMED",
      expiresAt: null,
    });
  });

  it("reports an unknown kid before checking the signature", async () => {
    const text = await issue(
      '{"alg":"ES256","kid":"other"}',
      payloadText(),
      otherPrivateKey,
    );
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_KEY_UNKNOWN",
      expiresAt: EXPIRES_AT,
    });
    const badSignature = `${b64('{"alg":"ES256","kid":"other"}')}.${b64(payloadText())}.${b64("x")}`;
    expect(await verify(badSignature)).toEqual({
      ok: false,
      code: "CERTIFICATE_KEY_UNKNOWN",
      expiresAt: EXPIRES_AT,
    });
  });

  it.each([
    [
      "a flipped signature byte",
      (signed: string) => {
        const [header, payload] = signed.split(".");
        const bytes = fromBase64Url(signed.split(".")[2]) as Uint8Array;
        bytes[0] ^= 0xff;
        return `${header}.${payload}.${toBase64Url(bytes)}`;
      },
    ],
    [
      "a 63-byte signature",
      (signed: string) => {
        const [header, payload] = signed.split(".");
        const bytes = (fromBase64Url(signed.split(".")[2]) as Uint8Array).slice(
          0,
          63,
        );
        return `${header}.${payload}.${toBase64Url(bytes)}`;
      },
    ],
    [
      "a 70-byte DER-length signature",
      (signed: string) => {
        const [header, payload] = signed.split(".");
        return `${header}.${payload}.${toBase64Url(new Uint8Array(70).fill(1))}`;
      },
    ],
  ])("rejects %s as a signature failure", async (_, mutate) => {
    const text = await issue(HEADER, payloadText());
    expect(await verify(mutate(text))).toEqual({
      ok: false,
      code: "CERTIFICATE_SIGNATURE_INVALID",
      expiresAt: EXPIRES_AT,
    });
  });

  it("rejects a certificate signed by another key under the same kid", async () => {
    const text = await issue(HEADER, payloadText(), otherPrivateKey);
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_SIGNATURE_INVALID",
      expiresAt: EXPIRES_AT,
    });
  });

  it("rejects a tampered payload as a signature failure, not an account mismatch", async () => {
    const text = await issue(HEADER, payloadText());
    const [header, , signature] = text.split(".");
    const forged = `${header}.${b64(payloadText({ accountIds: [OTHER_ACCOUNT_ID] }))}.${signature}`;
    expect(await verify(forged, { accountId: OTHER_ACCOUNT_ID })).toEqual({
      ok: false,
      code: "CERTIFICATE_SIGNATURE_INVALID",
      expiresAt: EXPIRES_AT,
    });
  });

  it("reports a WebCrypto importKey failure as a signature failure without rejecting", async () => {
    const text = await issue(HEADER, payloadText());
    const subtle = {
      importKey: () => Promise.reject(new Error("unsupported")),
    } as unknown as SubtleCrypto;
    expect(await verify(text, { subtle })).toEqual({
      ok: false,
      code: "CERTIFICATE_SIGNATURE_INVALID",
      expiresAt: EXPIRES_AT,
    });
  });

  it("reports an account not in accountIds", async () => {
    const text = await issue(HEADER, payloadText());
    expect(await verify(text, { accountId: OTHER_ACCOUNT_ID })).toEqual({
      ok: false,
      code: "CERTIFICATE_ACCOUNT_MISMATCH",
      expiresAt: EXPIRES_AT,
    });
  });

  it("reports a certificate without the settings feature", async () => {
    const text = await issue(
      HEADER,
      payloadText({ features: ["other-feature"] }),
    );
    expect(await verify(text)).toEqual({
      ok: false,
      code: "CERTIFICATE_FEATURE_MISSING",
      expiresAt: EXPIRES_AT,
    });
  });

  it("treats expiresAt equal to now as expired, and one millisecond earlier as valid", async () => {
    const text = await issue(HEADER, payloadText());
    expect(await verify(text, { now: EXPIRES_AT })).toEqual({
      ok: false,
      code: "CERTIFICATE_EXPIRED",
      expiresAt: EXPIRES_AT,
    });
    expect(await verify(text, { now: EXPIRES_AT - 1 })).toEqual({
      ok: true,
      expiresAt: EXPIRES_AT,
    });
  });
});
