import {
  boundedAssignmentText,
  IDENTITY_CENTER_PAGE_SIZE,
  MAX_IDENTITY_CENTER_ACCOUNTS,
  MAX_IDENTITY_CENTER_PAGES,
  MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT,
} from "../domain/identity-center-assignments";
import type { AssignmentsAccess } from "../domain/identity-center-access";

type OkAccess = Extract<AssignmentsAccess, { ok: true }>;

export type AssignedRoles =
  | { ok: true; roles: string[] }
  | { ok: false; code: string };

export interface AssignedAccount {
  accountId: string;
  accountName: string;
}

export type AssignedAccounts =
  | { ok: true; accounts: AssignedAccount[] }
  | { ok: false; code: string };

const MAX_ACCOUNT_NAME_LENGTH = 128;

const rolesRefOf = async (
  access: OkAccess,
  accountId: string,
  direct: boolean,
): Promise<
  { ok: true; rolesRef: string | null } | { ok: false; code: string }
> => {
  if (direct) return { ok: true, rolesRef: accountId };
  let nextToken: string | null = null;
  for (let page = 0; page < MAX_IDENTITY_CENTER_PAGES; page += 1) {
    const response = await access.listAccounts({
      maxResults: IDENTITY_CENTER_PAGE_SIZE,
      nextToken,
    });
    if (!response.ok) return { ok: false, code: response.code };
    const found = response.value.accounts.find(
      (account) => account.accountId === accountId,
    );
    if (found !== undefined) return { ok: true, rolesRef: found.rolesRef };
    nextToken = response.value.nextToken;
    if (nextToken === null) break;
  }
  return { ok: true, rolesRef: null };
};

export const listAssignedRoles = async (
  access: OkAccess,
  accountId: string,
  directRolesRef: boolean,
): Promise<AssignedRoles> => {
  const ref = await rolesRefOf(access, accountId, directRolesRef);
  if (!ref.ok) return ref;
  if (ref.rolesRef === null) return { ok: true, roles: [] };
  const roles: string[] = [];
  let nextToken: string | null = null;
  for (let page = 0; page < MAX_IDENTITY_CENTER_PAGES; page += 1) {
    const response = await access.listRoles({
      rolesRef: ref.rolesRef,
      accountId,
      maxResults: IDENTITY_CENTER_PAGE_SIZE,
      nextToken,
    });
    if (!response.ok) return { ok: false, code: response.code };
    for (const roleName of response.value.roleNames) {
      if (!roles.includes(roleName)) roles.push(roleName);
    }
    nextToken = response.value.nextToken;
    if (
      nextToken === null ||
      roles.length >= MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT
    )
      break;
  }
  return { ok: true, roles };
};

export const listAssignedAccounts = async (
  access: OkAccess,
): Promise<AssignedAccounts> => {
  const accounts: AssignedAccount[] = [];
  let nextToken: string | null = null;
  for (let page = 0; page < MAX_IDENTITY_CENTER_PAGES; page += 1) {
    const response = await access.listAccounts({
      maxResults: IDENTITY_CENTER_PAGE_SIZE,
      nextToken,
    });
    if (!response.ok) return { ok: false, code: response.code };
    for (const account of response.value.accounts) {
      if (accounts.some((held) => held.accountId === account.accountId))
        continue;
      if (accounts.length >= MAX_IDENTITY_CENTER_ACCOUNTS)
        return { ok: true, accounts };
      accounts.push({
        accountId: account.accountId,
        accountName: boundedAssignmentText(
          account.accountName ?? "",
          MAX_ACCOUNT_NAME_LENGTH,
        ),
      });
    }
    nextToken = response.value.nextToken;
    if (nextToken === null) break;
  }
  return { ok: true, accounts };
};
