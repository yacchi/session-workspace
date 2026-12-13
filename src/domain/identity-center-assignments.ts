export const IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION = 1 as const;
export const IDENTITY_CENTER_ASSIGNMENTS_KIND =
  "identity-center-assignments" as const;

export const MAX_IDENTITY_CENTER_ACCOUNTS = 400;
export const MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT = 100;
export const IDENTITY_CENTER_PAGE_SIZE = 100;
export const MAX_IDENTITY_CENTER_PAGES = 20;

export interface IdentityCenterAccountAssignment {
  accountId: string;
  accountName: string;
  emailAddress: string;
  roles: string[];
  truncated: boolean;
}

export interface IdentityCenterAssignments {
  schemaVersion: typeof IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION;
  kind: typeof IDENTITY_CENTER_ASSIGNMENTS_KIND;
  startUrl: string;
  region: string;
  fetchedAt: number;
  truncated: boolean;
  accounts: IdentityCenterAccountAssignment[];
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const boundedAssignmentText = (
  value: unknown,
  maximum: number,
): string => {
  if (typeof value !== "string") return "";
  return [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("")
    .slice(0, maximum);
};

export const validateIdentityCenterAccountAssignment = (
  value: unknown,
): value is IdentityCenterAccountAssignment =>
  plain(value) &&
  typeof value.accountId === "string" &&
  /^\d{12}$/.test(value.accountId) &&
  typeof value.accountName === "string" &&
  typeof value.emailAddress === "string" &&
  Array.isArray(value.roles) &&
  value.roles.length <= MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT &&
  value.roles.every((role) => typeof role === "string" && role.length > 0) &&
  typeof value.truncated === "boolean";

export const validateIdentityCenterAssignments = (
  value: unknown,
): value is IdentityCenterAssignments =>
  plain(value) &&
  value.schemaVersion === IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION &&
  value.kind === IDENTITY_CENTER_ASSIGNMENTS_KIND &&
  typeof value.startUrl === "string" &&
  typeof value.region === "string" &&
  Number.isSafeInteger(value.fetchedAt) &&
  (value.fetchedAt as number) > 0 &&
  typeof value.truncated === "boolean" &&
  Array.isArray(value.accounts) &&
  value.accounts.length <= MAX_IDENTITY_CENTER_ACCOUNTS &&
  value.accounts.every(validateIdentityCenterAccountAssignment);

export const identityCenterAssignmentsText = (
  assignments: IdentityCenterAssignments,
): string => JSON.stringify(assignments);
