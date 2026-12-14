import type { RoleCredentialsGateway } from "../domain/identity-center-access";
import {
  MAX_ORGANIZATION_CERTIFICATE_BYTES,
  verifyOrganizationCertificate,
} from "../domain/organization-certificate";
import {
  MAX_ORGANIZATION_DOCUMENT_BYTES,
  parseOrganizationDocument,
  type OrganizationDocument,
} from "../domain/organization-document";
import {
  ORGANIZATION_CERTIFICATE_KEY,
  ORGANIZATION_DOCUMENT_KEY,
  organizationObjectUrl,
  type OrganizationLocation,
} from "../domain/organization-location";
import type { OrganizationObjectReader } from "../infrastructure/organization-bucket-reader";

export type OrganizationReadOutcome =
  | {
      status: "valid";
      certificateExpiresAt: number;
      document: OrganizationDocument;
    }
  | {
      status: "certificate-expired";
      certificateExpiresAt: number;
      document: null;
    }
  | {
      status:
        | "waiting-for-sign-in"
        | "not-assigned"
        | "unreadable"
        | "no-certificate"
        | "certificate-invalid"
        | "no-document"
        | "document-invalid"
        | "document-newer";
      certificateExpiresAt: number | null;
      document: null;
    };

export const readOrganization = async ({
  location,
  roles,
  readObject,
  now,
  verify = verifyOrganizationCertificate,
}: {
  location: OrganizationLocation;
  roles: RoleCredentialsGateway | null;
  readObject: OrganizationObjectReader;
  now: number;
  verify?: typeof verifyOrganizationCertificate;
}): Promise<OrganizationReadOutcome> => {
  if (roles === null)
    return {
      status: "waiting-for-sign-in",
      certificateExpiresAt: null,
      document: null,
    };

  const access = await roles.roleCredentialsAccess();
  if (!access.ok)
    return {
      status: "waiting-for-sign-in",
      certificateExpiresAt: null,
      document: null,
    };

  const assignment = await access.read({
    accountId: location.accountId,
    roleName: location.roleName,
  });
  if (!assignment.ok) {
    if (assignment.code === "ACCESS_DENIED")
      return {
        status: "not-assigned",
        certificateExpiresAt: null,
        document: null,
      };
    if (assignment.code === "AUTHORIZATION_EXPIRED")
      return {
        status: "waiting-for-sign-in",
        certificateExpiresAt: null,
        document: null,
      };
    return { status: "unreadable", certificateExpiresAt: null, document: null };
  }

  const { accessKeyId, secretAccessKey, sessionToken } =
    assignment.value.roleCredentials;
  const credentials = { accessKeyId, secretAccessKey, sessionToken };

  const certificate = await readObject({
    url: organizationObjectUrl(location, ORGANIZATION_CERTIFICATE_KEY),
    region: location.region,
    expectedBucketOwner: location.accountId,
    credentials,
    maxBytes: MAX_ORGANIZATION_CERTIFICATE_BYTES,
  });
  if (!certificate.ok) {
    if (certificate.code === "NOT_FOUND")
      return {
        status: "no-certificate",
        certificateExpiresAt: null,
        document: null,
      };
    if (certificate.code === "TOO_LARGE")
      return {
        status: "certificate-invalid",
        certificateExpiresAt: null,
        document: null,
      };
    return { status: "unreadable", certificateExpiresAt: null, document: null };
  }

  const verdict = await verify(certificate.text, {
    accountId: location.accountId,
    now,
  });
  if (!verdict.ok) {
    if (verdict.code === "CERTIFICATE_EXPIRED" && verdict.expiresAt !== null)
      return {
        status: "certificate-expired",
        certificateExpiresAt: verdict.expiresAt,
        document: null,
      };
    return {
      status: "certificate-invalid",
      certificateExpiresAt: verdict.expiresAt,
      document: null,
    };
  }
  const certificateExpiresAt = verdict.expiresAt;

  const documentRead = await readObject({
    url: organizationObjectUrl(location, ORGANIZATION_DOCUMENT_KEY),
    region: location.region,
    expectedBucketOwner: location.accountId,
    credentials,
    maxBytes: MAX_ORGANIZATION_DOCUMENT_BYTES,
  });
  if (!documentRead.ok) {
    if (documentRead.code === "NOT_FOUND")
      return { status: "no-document", certificateExpiresAt, document: null };
    if (documentRead.code === "TOO_LARGE")
      return {
        status: "document-invalid",
        certificateExpiresAt,
        document: null,
      };
    return { status: "unreadable", certificateExpiresAt, document: null };
  }

  const parsed = parseOrganizationDocument(documentRead.text);
  if (!parsed.ok) {
    if (parsed.code === "DOCUMENT_NEWER")
      return { status: "document-newer", certificateExpiresAt, document: null };
    return { status: "document-invalid", certificateExpiresAt, document: null };
  }
  return {
    status: "valid",
    certificateExpiresAt,
    document: parsed.document,
  };
};
