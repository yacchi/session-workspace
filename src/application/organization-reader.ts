import type { RoleCredentialsGateway } from "../domain/identity-center-access";
import {
  literalRolePatternName,
  resolveRolePatterns,
} from "../domain/fetch-identity-pattern";
import {
  MAX_ORGANIZATION_DOCUMENT_BYTES,
  parseOrganizationDocument,
  type OrganizationDocument,
} from "../domain/organization-document";
import {
  ORGANIZATION_DOCUMENT_KEY,
  organizationObjectUrl,
  type OrganizationLocation,
} from "../domain/organization-location";
import type { OrganizationObjectReader } from "../infrastructure/organization-bucket-reader";

export type OrganizationReadOutcome =
  | { status: "valid"; document: OrganizationDocument }
  | {
      status:
        | "waiting-for-sign-in"
        | "not-assigned"
        | "permission-set-ambiguous"
        | "unreadable"
        | "no-document"
        | "document-invalid"
        | "document-newer";
      document: null;
    };

const outcome = (
  status: Exclude<OrganizationReadOutcome["status"], "valid">,
): OrganizationReadOutcome => ({ status, document: null });

export const readOrganization = async ({
  location,
  roles,
  assignedRoles,
  readObject,
}: {
  location: OrganizationLocation;
  roles: RoleCredentialsGateway | null;
  assignedRoles: (accountId: string) => Promise<string[] | null>;
  readObject: OrganizationObjectReader;
}): Promise<OrganizationReadOutcome> => {
  if (roles === null) return outcome("waiting-for-sign-in");

  const access = await roles.roleCredentialsAccess();
  if (!access.ok) return outcome("waiting-for-sign-in");

  let roleName = literalRolePatternName(location.rolePatterns);
  if (roleName === null) {
    const assigned = await assignedRoles(location.accountId);
    if (assigned === null) return outcome("unreadable");
    const resolution = resolveRolePatterns(location.rolePatterns, assigned);
    if (resolution.kind === "no-match") return outcome("not-assigned");
    if (resolution.kind === "ambiguous")
      return outcome("permission-set-ambiguous");
    roleName = resolution.roleName;
  }

  const assignment = await access.read({
    accountId: location.accountId,
    roleName,
  });
  if (!assignment.ok) {
    if (assignment.code === "ACCESS_DENIED") return outcome("not-assigned");
    if (assignment.code === "AUTHORIZATION_EXPIRED")
      return outcome("waiting-for-sign-in");
    return outcome("unreadable");
  }

  const { accessKeyId, secretAccessKey, sessionToken } =
    assignment.value.roleCredentials;

  const documentRead = await readObject({
    url: organizationObjectUrl(location, ORGANIZATION_DOCUMENT_KEY),
    region: location.region,
    expectedBucketOwner: location.accountId,
    credentials: { accessKeyId, secretAccessKey, sessionToken },
    maxBytes: MAX_ORGANIZATION_DOCUMENT_BYTES,
  });
  if (!documentRead.ok) {
    if (documentRead.code === "NOT_FOUND") return outcome("no-document");
    if (documentRead.code === "TOO_LARGE") return outcome("document-invalid");
    return outcome("unreadable");
  }

  const parsed = parseOrganizationDocument(documentRead.text);
  if (!parsed.ok) {
    if (parsed.code === "DOCUMENT_NEWER") return outcome("document-newer");
    return outcome("document-invalid");
  }
  return { status: "valid", document: parsed.document };
};
