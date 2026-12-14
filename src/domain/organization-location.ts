import { hasExactKeys, keysOf } from "./exact-keys";
import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
} from "./identity-center-authorization";
import {
  exactS3ObjectUrl,
  exactS3PermissionOrigin,
  isCommercialAwsRegion,
  isDnsCompatibleS3Bucket,
} from "./s3-configuration";

export interface OrganizationLocation {
  startUrl: string;
  region: string;
  accountId: string;
  roleName: string;
}

export const SETUP_LINK_VERSION = 1;

export type SetupPayloadParse =
  | { ok: true; location: OrganizationLocation }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

const SETUP_PAYLOAD_MAX_LENGTH = 2048;

interface SetupPayloadFields {
  v: string;
  sso_start_url: string;
  sso_region: string;
  sso_account_id: string;
  sso_role_name: string;
}

const SETUP_PAYLOAD_KEYS = keysOf<SetupPayloadFields>({
  v: "required",
  sso_start_url: "required",
  sso_region: "required",
  sso_account_id: "required",
  sso_role_name: "required",
});

const ORGANIZATION_LOCATION_KEYS = keysOf<OrganizationLocation>({
  startUrl: "required",
  region: "required",
  accountId: "required",
  roleName: "required",
});

export const ORGANIZATION_BUCKET_PREFIX = "session-workspace";
export const ORGANIZATION_DOCUMENT_KEY = "organization.json";
export const ORGANIZATION_CERTIFICATE_KEY = "certificate.jws";

const isValidLocationFields = (value: {
  startUrl: unknown;
  region: unknown;
  accountId: unknown;
  roleName: unknown;
}): value is OrganizationLocation =>
  validateIdentityCenterStartUrl(value.startUrl) &&
  validateIdentityCenterRegion(value.region) &&
  isCommercialAwsRegion(value.region) &&
  validateIdentityCenterAccountId(value.accountId) &&
  validateIdentityCenterRoleName(value.roleName) &&
  isDnsCompatibleS3Bucket(
    organizationBucketName({
      startUrl: value.startUrl,
      region: value.region,
      accountId: value.accountId,
      roleName: value.roleName,
    }),
  );

export const parseSetupPayload = (fragment: string): SetupPayloadParse => {
  const invalid: SetupPayloadParse = { ok: false, code: "SETUP_LINK_INVALID" };
  try {
    const text = fragment.startsWith("#") ? fragment.slice(1) : fragment;
    if (text.length > SETUP_PAYLOAD_MAX_LENGTH) return invalid;

    const entries = [...new URLSearchParams(text).entries()];
    const names = entries.map(([name]) => name);
    if (new Set(names).size !== names.length) return invalid;

    const fields: Record<string, string> = Object.fromEntries(entries);
    const version = fields.v;
    if (
      version !== undefined &&
      /^\d+$/.test(version) &&
      Number(version) > SETUP_LINK_VERSION
    )
      return { ok: false, code: "SETUP_LINK_NEWER" };

    if (version !== String(SETUP_LINK_VERSION)) return invalid;
    if (!hasExactKeys(fields, SETUP_PAYLOAD_KEYS)) return invalid;

    const location = {
      startUrl: fields.sso_start_url,
      region: fields.sso_region,
      accountId: fields.sso_account_id,
      roleName: fields.sso_role_name,
    };
    if (!isValidLocationFields(location)) return invalid;
    return { ok: true, location };
  } catch {
    return invalid;
  }
};

export const validateOrganizationLocation = (
  value: unknown,
): value is OrganizationLocation => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    hasExactKeys(record, ORGANIZATION_LOCATION_KEYS) &&
    isValidLocationFields({
      startUrl: record.startUrl,
      region: record.region,
      accountId: record.accountId,
      roleName: record.roleName,
    })
  );
};

export const sameOrganizationLocation = (
  a: OrganizationLocation,
  b: OrganizationLocation,
): boolean =>
  a.startUrl === b.startUrl &&
  a.region === b.region &&
  a.accountId === b.accountId &&
  a.roleName === b.roleName;

export const organizationBucketName = (
  location: OrganizationLocation,
): string =>
  `${ORGANIZATION_BUCKET_PREFIX}-${location.accountId}-${location.region}-an`;

export const organizationObjectUrl = (
  location: OrganizationLocation,
  key: string,
): URL =>
  exactS3ObjectUrl({
    bucket: organizationBucketName(location),
    region: location.region,
    key,
    expectedVersionId: null,
  });

export const organizationBucketOrigin = (
  location: OrganizationLocation,
): string =>
  exactS3PermissionOrigin({
    bucket: organizationBucketName(location),
    region: location.region,
  });
