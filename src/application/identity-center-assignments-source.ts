import {
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ProviderFetchResult,
} from "../domain/configuration-provider";
import {
  IDENTITY_CENTER_ASSIGNMENTS_KIND,
  IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
  IDENTITY_CENTER_PAGE_SIZE,
  MAX_IDENTITY_CENTER_ACCOUNTS,
  MAX_IDENTITY_CENTER_PAGES,
  MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT,
  boundedAssignmentText,
  identityCenterAssignmentsText,
  type IdentityCenterAccountAssignment,
  type IdentityCenterAssignments,
} from "../domain/identity-center-assignments";
import type { IdentityCenterProtocolTransport } from "../domain/identity-center-authorization";
import type {
  AssignmentsAccess,
  AssignmentsGateway,
} from "../domain/identity-center-access";
import type { ProviderSourceFetcher } from "./connection-configuration-provider";
import type { IdentityCenterAccessTokenGateway } from "./identity-center-authorization-provider";

const MAX_ACCOUNT_TEXT_LENGTH = 128;

type OkAssignmentsAccess = Extract<AssignmentsAccess, { ok: true }>;

export class IdentityCenterAssignmentsSource implements ProviderSourceFetcher {
  readonly sourceKind = "identity-center" as const;

  constructor(
    private readonly providerId: string,
    private readonly assignments: AssignmentsGateway,
    private readonly now: () => number = Date.now,
    private readonly maxAccounts: number = MAX_IDENTITY_CENTER_ACCOUNTS,
  ) {}

  async fetch(): Promise<ProviderFetchResult> {
    const access = await this.assignments.assignmentsAccess();
    if (!access.ok)
      return access.code === "AUTHORIZATION_EXPIRED"
        ? { kind: "auth-failed" }
        : { kind: "failed", code: access.code };
    const region = access.region;
    const accounts = await this.readAccounts(access);
    if (!accounts.ok) return { kind: "failed", code: accounts.code };
    const assignments: IdentityCenterAccountAssignment[] = [];
    for (const account of accounts.accounts) {
      const roles = await this.readRoles(access, account);
      if (!roles.ok) return { kind: "failed", code: roles.code };
      assignments.push({
        accountId: account.accountId,
        accountName: account.accountName,
        emailAddress: account.emailAddress,
        roles: roles.roles,
        truncated: roles.truncated,
      });
    }
    const fetchedAt = this.now();
    const payload: IdentityCenterAssignments = {
      schemaVersion: IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
      kind: IDENTITY_CENTER_ASSIGNMENTS_KIND,
      startUrl: access.startUrl,
      region,
      fetchedAt,
      truncated: accounts.truncated,
      accounts: assignments,
    };
    const sourceText = identityCenterAssignmentsText(payload);
    const digestSha256 = await sha256Hex(sourceText);
    return {
      kind: "candidate",
      candidate: {
        schemaVersion: PROVIDER_SCHEMA_VERSION,
        providerId: this.providerId,
        candidateId: `ic:${digestSha256.slice(0, 32)}:${fetchedAt}`,
        sourceText,
        digestSha256,
        providerRevision: `assignments:${digestSha256.slice(0, 32)}`,
        fetchedAt,
        sourceIdentity: {
          kind: "identity-center",
          region,
          startUrl: access.startUrl,
        },
      },
    };
  }

  private async readAccounts(access: OkAssignmentsAccess): Promise<
    | {
        ok: true;
        accounts: {
          accountId: string;
          accountName: string;
          emailAddress: string;
          rolesRef: string;
        }[];
        truncated: boolean;
      }
    | { ok: false; code: string }
  > {
    const accounts: {
      accountId: string;
      accountName: string;
      emailAddress: string;
      rolesRef: string;
    }[] = [];
    const seen = new Set<string>();
    let nextToken: string | null = null;
    let truncated = false;
    for (let page = 0; page < MAX_IDENTITY_CENTER_PAGES; page += 1) {
      const response = await access.listAccounts({
        maxResults: IDENTITY_CENTER_PAGE_SIZE,
        nextToken,
      });
      if (!response.ok) return { ok: false, code: response.code };
      for (const account of response.value.accounts) {
        if (seen.has(account.accountId)) continue;
        if (accounts.length >= this.maxAccounts) {
          truncated = true;
          break;
        }
        seen.add(account.accountId);
        accounts.push({
          accountId: account.accountId,
          accountName: boundedAssignmentText(
            account.accountName,
            MAX_ACCOUNT_TEXT_LENGTH,
          ),
          emailAddress: boundedAssignmentText(
            account.emailAddress,
            MAX_ACCOUNT_TEXT_LENGTH,
          ),
          rolesRef: account.rolesRef,
        });
      }
      nextToken = response.value.nextToken;
      if (truncated) return { ok: true, accounts, truncated: true };
      if (nextToken === null) return { ok: true, accounts, truncated: false };
    }
    return { ok: true, accounts, truncated: true };
  }

  private async readRoles(
    access: OkAssignmentsAccess,
    account: { accountId: string; rolesRef: string },
  ): Promise<
    | { ok: true; roles: string[]; truncated: boolean }
    | { ok: false; code: string }
  > {
    const roles: string[] = [];
    let nextToken: string | null = null;
    for (let page = 0; page < MAX_IDENTITY_CENTER_PAGES; page += 1) {
      const response = await access.listRoles({
        rolesRef: account.rolesRef,
        accountId: account.accountId,
        maxResults: IDENTITY_CENTER_PAGE_SIZE,
        nextToken,
      });
      if (!response.ok) return { ok: false, code: response.code };
      for (const roleName of response.value.roleNames) {
        if (roles.includes(roleName)) continue;
        if (roles.length >= MAX_IDENTITY_CENTER_ROLES_PER_ACCOUNT)
          return { ok: true, roles, truncated: true };
        roles.push(roleName);
      }
      nextToken = response.value.nextToken;
      if (nextToken === null) return { ok: true, roles, truncated: false };
    }
    return { ok: true, roles, truncated: true };
  }
}

export const oidcAssignments = (
  accessTokens: IdentityCenterAccessTokenGateway,
  transport: Pick<
    IdentityCenterProtocolTransport,
    "listAccounts" | "listAccountRoles"
  >,
): AssignmentsGateway => ({
  assignmentsAccess: async (): Promise<AssignmentsAccess> => {
    const token = await accessTokens.accessToken();
    if (!token.ok) return { ok: false, code: token.code };
    const { region, accessToken } = token;
    return {
      ok: true,
      region,
      startUrl: token.startUrl,
      listAccounts: async ({ maxResults, nextToken }) => {
        const response = await transport.listAccounts({
          region,
          accessToken,
          maxResults,
          nextToken,
        });
        if (!response.ok) return { ok: false, code: response.code };
        return {
          ok: true,
          value: {
            accounts: response.value.accountList.map((account) => ({
              accountId: account.accountId,
              accountName: account.accountName ?? null,
              emailAddress: account.emailAddress ?? null,
              rolesRef: account.accountId,
            })),
            nextToken: response.value.nextToken ?? null,
          },
        };
      },
      listRoles: async ({ accountId, maxResults, nextToken }) => {
        const response = await transport.listAccountRoles({
          region,
          accessToken,
          accountId,
          maxResults,
          nextToken,
        });
        if (!response.ok) return { ok: false, code: response.code };
        return {
          ok: true,
          value: {
            roleNames: response.value.roleList
              .filter((role) => role.accountId === accountId)
              .map((role) => role.roleName),
            nextToken: response.value.nextToken ?? null,
          },
        };
      },
    };
  },
});
