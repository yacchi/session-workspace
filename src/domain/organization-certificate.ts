import { type Bytes, fromBase64Url } from "./base64url";
import { hasExactKeys, keysOf } from "./exact-keys";

export const MAX_ORGANIZATION_CERTIFICATE_BYTES = 8192;
export const ORGANIZATION_SETTINGS_FEATURE = "organization-settings";

export interface CertificateKey {
  kid: string;
  jwk: { kty: "EC"; crv: "P-256"; x: string; y: string };
}

export const ORGANIZATION_CERTIFICATE_KEYS: readonly CertificateKey[] = [
  {
    kid: "ZzO8VZO6uERWVsvZ",
    jwk: {
      kty: "EC",
      crv: "P-256",
      x: "3MJORws4sM6QahjIG8Yf0EHrKbfz_qUHkkdCR8roHic",
      y: "9MPLAuf9UzW8x8q3mz3w5lZLH0_weSDZZmo8U4EnaRU",
    },
  },
];

export type CertificateFailureCode =
  | "CERTIFICATE_MALFORMED"
  | "CERTIFICATE_KEY_UNKNOWN"
  | "CERTIFICATE_SIGNATURE_INVALID"
  | "CERTIFICATE_ACCOUNT_MISMATCH"
  | "CERTIFICATE_FEATURE_MISSING"
  | "CERTIFICATE_EXPIRED";

export type CertificateVerdict =
  | { ok: true; expiresAt: number }
  | { ok: false; code: CertificateFailureCode; expiresAt: number | null };

interface CertificateHeader {
  alg: string;
  kid: string;
}

interface CertificatePayload {
  version: number;
  accountIds: string[];
  expiresAt: string;
  features: string[];
}

interface ParsedCertificate {
  kid: string;
  accountIds: string[];
  features: string[];
  expiresAt: number;
  signingInput: Bytes;
  signature: Bytes;
}

const HEADER_KEYS = keysOf<CertificateHeader>({
  alg: "required",
  kid: "required",
});

const PAYLOAD_KEYS = keysOf<CertificatePayload>({
  version: "required",
  accountIds: "required",
  expiresAt: "required",
  features: "required",
});

const EXPIRES_AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const ACCOUNT_ID_PATTERN = /^\d{12}$/;
const FEATURE_NAME_PATTERN = /^[a-z][a-z0-9-]{0,63}$/;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isUniqueList = (
  value: unknown,
  min: number,
  max: number,
  isItem: (item: unknown) => boolean,
): value is string[] =>
  Array.isArray(value) &&
  value.length >= min &&
  value.length <= max &&
  value.every(isItem) &&
  new Set(value).size === value.length;

const isAccountId = (item: unknown): boolean =>
  typeof item === "string" && ACCOUNT_ID_PATTERN.test(item);

const isFeatureName = (item: unknown): boolean =>
  typeof item === "string" && FEATURE_NAME_PATTERN.test(item);

const isHeader = (value: unknown): value is CertificateHeader =>
  isRecord(value) &&
  hasExactKeys(value, HEADER_KEYS) &&
  value.alg === "ES256" &&
  typeof value.kid === "string" &&
  value.kid.length > 0;

const isPayload = (value: unknown): value is CertificatePayload =>
  isRecord(value) &&
  hasExactKeys(value, PAYLOAD_KEYS) &&
  value.version === 1 &&
  isUniqueList(value.accountIds, 1, 100, isAccountId) &&
  typeof value.expiresAt === "string" &&
  EXPIRES_AT_PATTERN.test(value.expiresAt) &&
  Number.isFinite(Date.parse(value.expiresAt)) &&
  isUniqueList(value.features, 1, 16, isFeatureName);

const parseCertificate = (text: unknown): ParsedCertificate | null => {
  try {
    if (typeof text !== "string") return null;
    if (
      new TextEncoder().encode(text).byteLength >
      MAX_ORGANIZATION_CERTIFICATE_BYTES
    )
      return null;
    const parts = text.trim().split(".");
    if (parts.length !== 3 || parts.some((part) => part === "")) return null;
    const [headerPart, payloadPart, signaturePart] = parts as [
      string,
      string,
      string,
    ];
    const headerBytes = fromBase64Url(headerPart);
    const payloadBytes = fromBase64Url(payloadPart);
    const signature = fromBase64Url(signaturePart);
    if (headerBytes === null || payloadBytes === null || signature === null)
      return null;
    const decoder = new TextDecoder("utf-8", { fatal: true });
    const header: unknown = JSON.parse(decoder.decode(headerBytes));
    const payload: unknown = JSON.parse(decoder.decode(payloadBytes));
    if (!isHeader(header) || !isPayload(payload)) return null;
    return {
      kid: header.kid,
      accountIds: payload.accountIds,
      features: payload.features,
      expiresAt: Date.parse(payload.expiresAt),
      signingInput: new TextEncoder().encode(`${headerPart}.${payloadPart}`),
      signature,
    };
  } catch {
    return null;
  }
};

const isSignatureValid = async (
  key: CertificateKey,
  certificate: ParsedCertificate,
  subtle: SubtleCrypto,
): Promise<boolean> => {
  if (certificate.signature.byteLength !== 64) return false;
  try {
    const publicKey = await subtle.importKey(
      "jwk",
      { ...key.jwk, ext: true },
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    return await subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      certificate.signature,
      certificate.signingInput,
    );
  } catch {
    return false;
  }
};

export const verifyOrganizationCertificate = async (
  text: string,
  input: {
    accountId: string;
    now: number;
    keys?: readonly CertificateKey[];
    subtle?: SubtleCrypto;
  },
): Promise<CertificateVerdict> => {
  const certificate = parseCertificate(text);
  if (certificate === null)
    return { ok: false, code: "CERTIFICATE_MALFORMED", expiresAt: null };
  const { expiresAt } = certificate;
  const key = (input.keys ?? ORGANIZATION_CERTIFICATE_KEYS).find(
    (candidate) => candidate.kid === certificate.kid,
  );
  if (key === undefined)
    return { ok: false, code: "CERTIFICATE_KEY_UNKNOWN", expiresAt };
  const subtle = input.subtle ?? crypto.subtle;
  if (!(await isSignatureValid(key, certificate, subtle)))
    return { ok: false, code: "CERTIFICATE_SIGNATURE_INVALID", expiresAt };
  if (!certificate.accountIds.includes(input.accountId))
    return { ok: false, code: "CERTIFICATE_ACCOUNT_MISMATCH", expiresAt };
  if (!certificate.features.includes(ORGANIZATION_SETTINGS_FEATURE))
    return { ok: false, code: "CERTIFICATE_FEATURE_MISSING", expiresAt };
  if (expiresAt <= input.now)
    return { ok: false, code: "CERTIFICATE_EXPIRED", expiresAt };
  return { ok: true, expiresAt };
};
