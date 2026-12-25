import { hasExactKeys } from "./exact-keys";
import { MAX_ROLE_PATTERNS } from "./fetch-identity-pattern";

export const S3_PROVIDER_SCHEMA_VERSION = 1 as const;
export const MAX_S3_SOURCE_BYTES = 4 * 1024 * 1024;
export const DEFAULT_S3_TIMEOUT_MS = 15_000;

export type S3ObjectKey = string | string[];

export interface S3ProviderSettings {
  schemaVersion: typeof S3_PROVIDER_SCHEMA_VERSION;
  providerId: string;
  region: string;
  bucket: string;
  key: S3ObjectKey;
  expectedETag: string | null;
  expectedVersionId: string | null;
  expectedSchema: string | null;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const clean = (value: string): boolean =>
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });

export const isCommercialAwsRegion = (value: unknown): value is string =>
  typeof value === "string" &&
  /^(?:af|ap|ca|eu|il|me|mx|sa|us)-(?!(?:gov|iso|isob|isoe|isof)-)[a-z]+(?:-[a-z]+)*-\d+$/.test(
    value,
  ) &&
  value.length <= 32;

export const KNOWN_COMMERCIAL_AWS_REGIONS: readonly string[] = [
  "us-east-1",
  "us-east-2",
  "us-west-1",
  "us-west-2",
  "af-south-1",
  "ap-east-1",
  "ap-east-2",
  "ap-south-1",
  "ap-south-2",
  "ap-northeast-1",
  "ap-northeast-2",
  "ap-northeast-3",
  "ap-southeast-1",
  "ap-southeast-2",
  "ap-southeast-3",
  "ap-southeast-4",
  "ap-southeast-5",
  "ap-southeast-6",
  "ap-southeast-7",
  "ca-central-1",
  "ca-west-1",
  "eu-central-1",
  "eu-central-2",
  "eu-west-1",
  "eu-west-2",
  "eu-west-3",
  "eu-south-1",
  "eu-south-2",
  "eu-north-1",
  "il-central-1",
  "me-south-1",
  "me-central-1",
  "mx-central-1",
  "sa-east-1",
];

export const isDnsCompatibleS3Bucket = (value: unknown): value is string => {
  if (
    typeof value !== "string" ||
    value.length < 3 ||
    value.length > 63 ||
    !/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(value) ||
    value.includes("..") ||
    value.includes(".-") ||
    value.includes("-.") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(value) ||
    value.startsWith("xn--") ||
    value.endsWith("-s3alias") ||
    value.endsWith("--ol-s3") ||
    value.endsWith(".mrap") ||
    value.endsWith("--x-s3") ||
    value.endsWith("--table-s3")
  )
    return false;
  return true;
};

export const isExactS3Key = (value: unknown): value is string => {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    !clean(value) ||
    value.includes("*") ||
    value.includes("?") ||
    value.split("/").some((segment) => segment === "." || segment === "..")
  )
    return false;
  try {
    encodeURIComponent(value);
    return new TextEncoder().encode(value).byteLength <= 1_024;
  } catch {
    return false;
  }
};

export const isS3ObjectKey = (value: unknown): value is S3ObjectKey =>
  Array.isArray(value)
    ? value.length >= 2 &&
      value.length <= MAX_ROLE_PATTERNS &&
      value.every(isExactS3Key) &&
      value.some((key) => key !== value[0])
    : isExactS3Key(value);

export const s3ObjectKeyList = (key: S3ObjectKey): string[] =>
  typeof key === "string" ? [key] : [...key];

export const s3ObjectKeyOf = (keys: readonly string[]): S3ObjectKey =>
  keys.every((key) => key === keys[0]) ? keys[0] : [...keys];

export const s3ObjectKeyAt = (
  key: S3ObjectKey,
  patternIndex: number,
): string | null =>
  typeof key === "string" ? key : (key[patternIndex] ?? null);

export const sameS3ObjectKey = (
  left: S3ObjectKey,
  right: S3ObjectKey,
): boolean => {
  const [a, b] = [s3ObjectKeyList(left), s3ObjectKeyList(right)];
  return a.length === b.length && a.every((key, index) => key === b[index]);
};

const isExpectedETag = (value: unknown): value is string =>
  typeof value === "string" && /^"[a-fA-F0-9]{32}(?:-\d{1,10})?"$/.test(value);
const isExpectedVersion = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 180 &&
  /^[A-Za-z0-9][A-Za-z0-9._~+=/-]*$/.test(value);
const isExpectedSchema = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);

export const validateS3ProviderSettings = (
  value: unknown,
): value is S3ProviderSettings => {
  if (!plain(value)) return false;
  const keys = [
    "schemaVersion",
    "providerId",
    "region",
    "bucket",
    "key",
    "expectedETag",
    "expectedVersionId",
    "expectedSchema",
  ];
  return (
    hasExactKeys(value, { required: keys, optional: [] }) &&
    value.schemaVersion === S3_PROVIDER_SCHEMA_VERSION &&
    typeof value.providerId === "string" &&
    /^[a-z][a-z0-9-]{0,79}$/.test(value.providerId) &&
    isCommercialAwsRegion(value.region) &&
    isDnsCompatibleS3Bucket(value.bucket) &&
    isS3ObjectKey(value.key) &&
    (value.expectedETag === null || isExpectedETag(value.expectedETag)) &&
    (value.expectedVersionId === null ||
      isExpectedVersion(value.expectedVersionId)) &&
    (value.expectedSchema === null || isExpectedSchema(value.expectedSchema))
  );
};

export const awsPercentEncode = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export const canonicalS3Path = (key: string): string =>
  `/${key.split("/").map(awsPercentEncode).join("/")}`;

export const exactS3ObjectUrl = (target: {
  bucket: string;
  region: string;
  key: string;
  expectedVersionId: string | null;
}): URL => {
  const url = new URL(
    `https://${target.bucket}.s3.${target.region}.amazonaws.com`,
  );
  url.pathname = canonicalS3Path(target.key);
  if (target.expectedVersionId !== null)
    url.search = `versionId=${awsPercentEncode(target.expectedVersionId)}`;
  return url;
};

export const exactS3PermissionOrigin = (target: {
  bucket: string;
  region: string;
}): string => `https://${target.bucket}.s3.${target.region}.amazonaws.com/*`;

export const requiredProviderPermissionOrigins = (
  settings: S3ProviderSettings,
): string[] => [
  ...(settings.bucket.length > 0 ? [exactS3PermissionOrigin(settings)] : []),
];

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

const S3_URL_SEPARATOR = /\s*,\s*(?=(?:s3|https):\/\/)/;

export const formatS3Uri = (target: { bucket: string; key: string }): string =>
  `s3://${target.bucket}/${target.key
    .replace(/%/g, "%25")
    .replace(/#/g, "%23")
    .replace(/ /g, "%20")
    .replace(/,(?=\s*(?:s3|https):\/\/)/g, "%2C")}`;

export const formatS3Urls = (target: {
  bucket: string;
  key: S3ObjectKey;
}): string =>
  typeof target.key === "string"
    ? formatS3Uri({ bucket: target.bucket, key: target.key })
    : target.key
        .map((key) =>
          formatS3Uri({ bucket: target.bucket, key }).replace(
            /[\s,]+$/,
            (tail) => encodeURIComponent(tail),
          ),
        )
        .join(", ");

export type S3LocationsProblem = "url-invalid" | "urls-differ";
export type S3Locations =
  | { ok: true; bucket: string; region: string | null; keys: string[] }
  | { ok: false; problem: S3LocationsProblem; index: number };

export const readS3Locations = (values: readonly string[]): S3Locations => {
  const keys: string[] = [];
  let bucket = "";
  let region: string | null = null;
  for (const [index, value] of values.entries()) {
    const location = S3_URL_SEPARATOR.test(value)
      ? null
      : parseS3Location(value);
    if (location === null) return { ok: false, problem: "url-invalid", index };
    if (
      (index > 0 && location.bucket !== bucket) ||
      (region !== null &&
        location.region !== null &&
        location.region !== region)
    )
      return { ok: false, problem: "urls-differ", index };
    bucket = location.bucket;
    region = region ?? location.region;
    keys.push(location.key);
  }
  return keys.length === 0
    ? { ok: false, problem: "url-invalid", index: 0 }
    : { ok: true, bucket, region, keys };
};

export const parseS3Urls = (value: string): S3Locations => {
  const urls = value.split(S3_URL_SEPARATOR);
  const open =
    urls.length > 1 ? urls.findIndex((url) => url.endsWith(",")) : -1;
  return open >= 0
    ? { ok: false, problem: "url-invalid", index: open }
    : readS3Locations(urls);
};

export const S3_SOURCE_INI_KEYS = {
  url: "sws_s3_url",
  region: "sws_s3_region",
  accountId: "sws_s3_account_id",
  roleName: "sws_s3_role_name",
} as const;
export const RETIRED_S3_PROFILE_KEY = "sws_s3_profile";
export const S3_SOURCE_INI_KEY_PREFIX = "sws_s3_";
