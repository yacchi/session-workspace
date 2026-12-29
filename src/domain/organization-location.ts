import { hasExactKeys, keysOf } from "./exact-keys";
import {
  parsePortalStartUrl,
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
  formatS3Uri,
  isDnsCompatibleS3Bucket,
  isExactS3Key,
  parseS3Location,
} from "./s3-configuration";

export interface OrganizationLocation {
  startUrl: string;
  region: string;
  accountId: string;
  rolePatterns: string[];
  object?: OrganizationObject;
}

export interface OrganizationObject {
  bucket: string;
  region: string;
  key: string;
}

export const SETUP_LINK_VERSION = 1;
const SETUP_LINK_LATEST_VERSION = 2;

export interface SetupPortal {
  startUrl: string;
  region: string;
}

export type SetupPayloadParse =
  | { ok: true; location: OrganizationLocation }
  | { ok: true; portal: SetupPortal }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

const SETUP_PAYLOAD_MAX_LENGTH = 8192;

const INVALID_SETUP_PAYLOAD: SetupPayloadParse = {
  ok: false,
  code: "SETUP_LINK_INVALID",
};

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

interface SetupPayloadV2Fields {
  v: string;
  sso_start_url: string;
  sso_region?: string;
  sso_account_id?: string;
  sso_role_name?: string;
  sws_s3_url?: string;
  sws_s3_region?: string;
}

const SETUP_PAYLOAD_V2_KEYS = keysOf<SetupPayloadV2Fields>({
  v: "required",
  sso_start_url: "required",
  sso_region: "optional",
  sso_account_id: "optional",
  sso_role_name: "optional",
  sws_s3_url: "optional",
  sws_s3_region: "optional",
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
  object: "optional",
});

const ORGANIZATION_OBJECT_KEYS = keysOf<OrganizationObject>({
  bucket: "required",
  region: "required",
  key: "required",
});

export const ORGANIZATION_BUCKET_PREFIX = "session-workspace";
export const ORGANIZATION_DOCUMENT_KEY = "organization.json";
export const ORGANIZATION_PERMISSION_SET = "SessionWorkspaceReader";

const isOrganizationObject = (value: unknown): value is OrganizationObject => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    hasExactKeys(record, ORGANIZATION_OBJECT_KEYS) &&
    isDnsCompatibleS3Bucket(record.bucket) &&
    validateIdentityCenterRegion(record.region) &&
    isCommercialAwsRegion(record.region) &&
    isExactS3Key(record.key) &&
    !record.key.includes("${")
  );
};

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

const parseVersion1 = (
  fields: Record<string, string | undefined>,
): SetupPayloadParse => {
  if (!hasExactKeys(fields, SETUP_PAYLOAD_KEYS)) return INVALID_SETUP_PAYLOAD;
  const { sso_start_url, sso_region, sso_account_id, sso_role_name } = fields;
  if (
    sso_start_url === undefined ||
    sso_region === undefined ||
    sso_account_id === undefined ||
    sso_role_name === undefined
  )
    return INVALID_SETUP_PAYLOAD;
  const location = locationFromFields(
    sso_start_url,
    sso_region,
    sso_account_id,
    sso_role_name,
  );
  return location === null ? INVALID_SETUP_PAYLOAD : { ok: true, location };
};

const isCommercialRegion = (value: string): boolean =>
  validateIdentityCenterRegion(value) && isCommercialAwsRegion(value);

const parseVersion2 = (
  fields: Record<string, string | undefined>,
): SetupPayloadParse => {
  if (!hasExactKeys(fields, SETUP_PAYLOAD_V2_KEYS))
    return INVALID_SETUP_PAYLOAD;
  const givenUrl = fields.sso_start_url;
  const givenRegion = fields.sso_region;
  const accountId = fields.sso_account_id;
  const roleName = fields.sso_role_name;
  const objectUrl = fields.sws_s3_url;
  const objectRegion = fields.sws_s3_region;
  if (
    givenUrl === undefined ||
    [givenRegion, accountId, roleName, objectUrl, objectRegion].some(
      (value) => value === "",
    )
  )
    return INVALID_SETUP_PAYLOAD;
  const known = parsePortalStartUrl(givenUrl);
  if (
    known !== null &&
    givenRegion !== undefined &&
    givenRegion !== known.region
  )
    return INVALID_SETUP_PAYLOAD;
  const startUrl = known?.origin ?? givenUrl;
  const region = known?.region ?? givenRegion ?? "";

  if (accountId === undefined) {
    if ([roleName, objectUrl, objectRegion].some((v) => v !== undefined))
      return INVALID_SETUP_PAYLOAD;
    if (
      !validateIdentityCenterStartUrl(startUrl) ||
      !isCommercialRegion(region)
    )
      return INVALID_SETUP_PAYLOAD;
    return { ok: true, portal: { startUrl, region } };
  }

  const location = locationFromFields(
    startUrl,
    region,
    accountId,
    roleName ?? ORGANIZATION_PERMISSION_SET,
  );
  if (location === null) return INVALID_SETUP_PAYLOAD;
  if (objectUrl === undefined)
    return objectRegion === undefined
      ? { ok: true, location }
      : INVALID_SETUP_PAYLOAD;
  const target = parseS3Location(objectUrl);
  if (
    target === null ||
    (target.region !== null &&
      objectRegion !== undefined &&
      target.region !== objectRegion)
  )
    return INVALID_SETUP_PAYLOAD;
  const placed = withOrganizationObject(location, {
    bucket: target.bucket,
    region: target.region ?? objectRegion ?? region,
    key: target.key,
  });
  return validateOrganizationLocation(placed)
    ? { ok: true, location: placed }
    : INVALID_SETUP_PAYLOAD;
};

export const parseSetupPayload = (fragment: string): SetupPayloadParse => {
  try {
    const text = fragment.startsWith("#") ? fragment.slice(1) : fragment;
    if (text.length > SETUP_PAYLOAD_MAX_LENGTH) return INVALID_SETUP_PAYLOAD;

    const entries = [...new URLSearchParams(text).entries()];
    const names = entries.map(([name]) => name);
    if (new Set(names).size !== names.length) return INVALID_SETUP_PAYLOAD;

    const fields: Record<string, string | undefined> =
      Object.fromEntries(entries);
    const version = fields.v;
    if (
      version !== undefined &&
      /^\d+$/.test(version) &&
      Number(version) > SETUP_LINK_LATEST_VERSION
    )
      return { ok: false, code: "SETUP_LINK_NEWER" };

    if (version === String(SETUP_LINK_VERSION)) return parseVersion1(fields);
    if (version === String(SETUP_LINK_LATEST_VERSION))
      return parseVersion2(fields);
    return INVALID_SETUP_PAYLOAD;
  } catch {
    return INVALID_SETUP_PAYLOAD;
  }
};

export const formatSetupPayload = (location: OrganizationLocation): string =>
  new URLSearchParams([
    [
      "v",
      String(
        location.object === undefined
          ? SETUP_LINK_VERSION
          : SETUP_LINK_LATEST_VERSION,
      ),
    ],
    ["sso_start_url", location.startUrl],
    ["sso_region", location.region],
    ["sso_account_id", location.accountId],
    ["sso_role_name", formatRolePatterns(location.rolePatterns)],
    ...(location.object === undefined
      ? []
      : [
          ["sws_s3_url", formatS3Uri(location.object)],
          ["sws_s3_region", location.object.region],
        ]),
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
    }) &&
    (record.object === undefined || isOrganizationObject(record.object))
  );
};

const sameObject = (a: OrganizationObject, b: OrganizationObject): boolean =>
  a.bucket === b.bucket && a.region === b.region && a.key === b.key;

export const sameOrganizationBucket = (
  a: OrganizationLocation,
  b: OrganizationLocation,
): boolean =>
  a.startUrl === b.startUrl &&
  a.region === b.region &&
  a.accountId === b.accountId &&
  sameObject(organizationObject(a), organizationObject(b));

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

const defaultOrganizationObject = (
  location: OrganizationLocation,
): OrganizationObject => ({
  bucket: organizationBucketName(location),
  region: location.region,
  key: ORGANIZATION_DOCUMENT_KEY,
});

export const organizationObject = (
  location: OrganizationLocation,
): OrganizationObject => location.object ?? defaultOrganizationObject(location);

export const withOrganizationObject = (
  location: OrganizationLocation,
  object: OrganizationObject,
): OrganizationLocation =>
  sameObject(object, defaultOrganizationObject(location))
    ? location
    : { ...location, object };

export const organizationObjectUrl = (location: OrganizationLocation): URL =>
  exactS3ObjectUrl({
    ...organizationObject(location),
    expectedVersionId: null,
  });

export const organizationBucketOrigin = (
  location: OrganizationLocation,
): string => exactS3PermissionOrigin(organizationObject(location));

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

export const describeOrganizationObject = (
  location: OrganizationLocation,
): string => {
  const object = organizationObject(location);
  const uri = formatS3Uri(object);
  return object.region === location.region ? uri : `${uri} (${object.region})`;
};
