import { hasExactKeys, keysOf } from "./exact-keys";
import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterStartUrl,
} from "./identity-center-authorization";
import {
  formatRolePatterns,
  parseRolePatterns,
  validateRolePatterns,
} from "./fetch-identity-pattern";
import type { IdentityCenterAssignments } from "./identity-center-assignments";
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
  rolePatterns: string[];
}

export const SETUP_LINK_VERSION = 1;

export type SetupPayloadParse =
  | { ok: true; location: OrganizationLocation }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

const SETUP_PAYLOAD_MAX_LENGTH = 8192;

interface LocationFields {
  sso_start_url: string;
  sso_region: string;
  sso_account_id: string;
  sso_role_name: string;
}

interface SetupPayloadFields extends LocationFields {
  v: string;
}

const SETUP_PAYLOAD_KEYS = keysOf<SetupPayloadFields>({
  v: "required",
  sso_start_url: "required",
  sso_region: "required",
  sso_account_id: "required",
  sso_role_name: "required",
});

const MANAGED_LOCATION_KEYS = keysOf<LocationFields>({
  sso_start_url: "required",
  sso_region: "required",
  sso_account_id: "required",
  sso_role_name: "required",
});

const ORGANIZATION_LOCATION_KEYS = keysOf<OrganizationLocation>({
  startUrl: "required",
  region: "required",
  accountId: "required",
  rolePatterns: "required",
});

export const ORGANIZATION_BUCKET_PREFIX = "session-workspace";
export const ORGANIZATION_DOCUMENT_KEY = "organization.json";
export const ORGANIZATION_PERMISSION_SET = "SessionWorkspaceReader";

const isValidLocationFields = (value: {
  startUrl: unknown;
  region: unknown;
  accountId: unknown;
  rolePatterns: unknown;
}): value is OrganizationLocation =>
  validateIdentityCenterStartUrl(value.startUrl) &&
  validateIdentityCenterRegion(value.region) &&
  isCommercialAwsRegion(value.region) &&
  validateIdentityCenterAccountId(value.accountId) &&
  validateRolePatterns(value.rolePatterns) &&
  isDnsCompatibleS3Bucket(
    organizationBucketName({
      startUrl: value.startUrl,
      region: value.region,
      accountId: value.accountId,
      rolePatterns: value.rolePatterns,
    }),
  );

const locationFromFields = (
  startUrl: string,
  region: string,
  accountId: string,
  rolePatternText: string,
): OrganizationLocation | null => {
  const rolePatterns = parseRolePatterns(rolePatternText);
  if (rolePatterns === null) return null;
  const location = { startUrl, region, accountId, rolePatterns };
  return isValidLocationFields(location) ? location : null;
};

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

    const location = locationFromFields(
      fields.sso_start_url,
      fields.sso_region,
      fields.sso_account_id,
      fields.sso_role_name,
    );
    if (location === null) return invalid;
    return { ok: true, location };
  } catch {
    return invalid;
  }
};

export const formatSetupPayload = (location: OrganizationLocation): string =>
  new URLSearchParams([
    ["v", String(SETUP_LINK_VERSION)],
    ["sso_start_url", location.startUrl],
    ["sso_region", location.region],
    ["sso_account_id", location.accountId],
    ["sso_role_name", formatRolePatterns(location.rolePatterns)],
  ]).toString();

export const parseManagedLocation = (
  value: unknown,
): OrganizationLocation | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!hasExactKeys(record, MANAGED_LOCATION_KEYS)) return null;
  const { sso_start_url, sso_region, sso_account_id, sso_role_name } = record;
  if (
    typeof sso_start_url !== "string" ||
    typeof sso_region !== "string" ||
    typeof sso_account_id !== "string" ||
    typeof sso_role_name !== "string"
  )
    return null;
  return locationFromFields(
    sso_start_url,
    sso_region,
    sso_account_id,
    sso_role_name,
  );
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
      rolePatterns: record.rolePatterns,
    })
  );
};

export const sameOrganizationBucket = (
  a: OrganizationLocation,
  b: OrganizationLocation,
): boolean =>
  a.startUrl === b.startUrl &&
  a.region === b.region &&
  a.accountId === b.accountId;

export const sameOrganizationLocation = (
  a: OrganizationLocation,
  b: OrganizationLocation,
): boolean =>
  sameOrganizationBucket(a, b) &&
  a.rolePatterns.length === b.rolePatterns.length &&
  a.rolePatterns.every((pattern, index) => pattern === b.rolePatterns[index]);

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

export const discoveredOrganizationLocation = (
  assignments: IdentityCenterAssignments,
  deployment: { startUrl: string; oidcRegion: string },
): OrganizationLocation | null => {
  if (
    assignments.truncated ||
    assignments.accounts.some((account) => account.truncated)
  )
    return null;
  const holders = assignments.accounts.filter((account) =>
    account.roles.includes(ORGANIZATION_PERMISSION_SET),
  );
  if (holders.length !== 1) return null;
  const location = {
    startUrl: deployment.startUrl,
    region: deployment.oidcRegion,
    accountId: holders[0].accountId,
    rolePatterns: [ORGANIZATION_PERMISSION_SET],
  };
  return validateOrganizationLocation(location) ? location : null;
};
