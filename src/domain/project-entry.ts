import type { ResolvedRoleProfile } from "./configuration";
import { parseIamName } from "./iam-names";

export interface ProjectEntryMaterial {
  iamRoleArn: string;
  idcInstanceArn: string;
}

export interface ConnectedRole {
  accountId: string;
  accountName: string;
  roleArn: string;
  idcInstanceArn: string;
  isProject: boolean;
}

export type ProjectEntryLookup =
  | { kind: "listed"; material: ProjectEntryMaterial }
  | { kind: "not-listed" }
  | { kind: "unavailable"; status: string };

export const CONNECTED_ACCOUNTS_URL =
  "https://signin.aws.amazon.com/sessions/v1/connected-accounts";
export const PROJECT_PROVIDER_ID = "projects";
export const PROJECT_SIGNED_OUT_CODE = "PROJECT_SIGNED_OUT";
export const PROJECT_SIGN_IN_URL = "https://settings.aws.com/projects";
export const PROJECT_PORTAL_URL = "https://console.aws.amazon.com/";
export const PROJECT_PROVIDER_NAME = "AWS projects";

const ACCOUNT_ID = /^\d{12}$/;
const IDC_INSTANCE_ARN =
  /^arn:aws:sso:::instance\/(?:sso)?ins-[A-Za-z0-9.-]{16}$/;
const PROJECT_ENTRY_ENDPOINT = "https://signin.aws.amazon.com/v1/authenticate";

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isHttpsUrl = (text: string): boolean => {
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
};

const connectedRoleOf = (value: unknown): ConnectedRole | null => {
  if (!isPlainObject(value)) return null;
  const { accountId, accountName, roleArn, idcInstanceArn, isProject } = value;
  return typeof accountId === "string" &&
    ACCOUNT_ID.test(accountId) &&
    typeof roleArn === "string" &&
    typeof idcInstanceArn === "string" &&
    typeof isProject === "boolean"
    ? {
        accountId,
        accountName: typeof accountName === "string" ? accountName : "",
        roleArn,
        idcInstanceArn,
        isProject,
      }
    : null;
};

export const connectedRolesOf = (body: unknown): ConnectedRole[] | null => {
  if (!isPlainObject(body) || !Array.isArray(body.roles)) return null;
  return body.roles
    .map(connectedRoleOf)
    .filter((role): role is ConnectedRole => role !== null);
};

export const isProjectSignedOut = (
  refresh:
    | { lastOutcome: string | null; lastFailureCode: string | null }
    | null
    | undefined,
): boolean =>
  refresh?.lastOutcome === "failed" &&
  refresh.lastFailureCode === PROJECT_SIGNED_OUT_CODE;

export const projectEntryMaterialFor = (
  roles: readonly ConnectedRole[],
  target: { accountRef: string; roleName: string },
): ProjectEntryMaterial | null => {
  const role = roles.find((candidate) => {
    if (!candidate.isProject || candidate.accountId !== target.accountRef)
      return false;
    const parsed = parseIamName(candidate.roleArn);
    return (
      parsed?.kind === "role-arn" &&
      parsed.partition === "aws" &&
      parsed.accountId === target.accountRef &&
      parsed.roleName === target.roleName
    );
  });
  return role
    ? { iamRoleArn: role.roleArn, idcInstanceArn: role.idcInstanceArn }
    : null;
};

export const projectEntryUrl = (input: {
  iamRoleArn: string;
  idcInstanceArn: string;
  redirectUrl: string;
}): string | null => {
  const iamRole = parseIamName(input.iamRoleArn);
  if (
    iamRole?.kind !== "role-arn" ||
    iamRole.partition !== "aws" ||
    !IDC_INSTANCE_ARN.test(input.idcInstanceArn) ||
    !isHttpsUrl(input.redirectUrl)
  )
    return null;
  const url = new URL(PROJECT_ENTRY_ENDPOINT);
  url.searchParams.set("iamRoleArn", input.iamRoleArn);
  url.searchParams.set("redirectUrl", input.redirectUrl);
  url.searchParams.set("idcInstanceArn", input.idcInstanceArn);
  return url.toString();
};

export const opensByProjectEntry = (
  profile: Pick<
    ResolvedRoleProfile,
    | "usable"
    | "sourceProfileName"
    | "identityCenter"
    | "targetRoleName"
    | "accountRef"
    | "roleName"
  >,
): boolean =>
  profile.usable &&
  profile.sourceProfileName === null &&
  !profile.identityCenter &&
  profile.targetRoleName === null &&
  ACCOUNT_ID.test(profile.accountRef) &&
  profile.roleName !== "";
