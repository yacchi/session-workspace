import type {
  GetRoleCredentialsResponse,
  IdentityCenterTransportResult,
} from "./identity-center-authorization";

export interface RoleCredentialsRequest {
  accountId: string;
  roleName: string;
  signal?: AbortSignal;
}

export type RoleCredentialsAccess =
  | {
      ok: true;
      region: string;
      read(
        request: RoleCredentialsRequest,
      ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>>;
    }
  | { ok: false; code: string };

export interface RoleCredentialsGateway {
  roleCredentialsAccess(): Promise<RoleCredentialsAccess>;
}

export interface AssignmentAccount {
  accountId: string;
  accountName: string | null;
  emailAddress: string | null;
  rolesRef: string;
}

export interface AssignmentAccountPage {
  accounts: AssignmentAccount[];
  nextToken: string | null;
}

export interface AssignmentRolePage {
  roleNames: string[];
  nextToken: string | null;
}

export type AssignmentsResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: string };

export type AssignmentsAccess =
  | {
      ok: true;
      region: string;
      startUrl: string;
      listAccounts(page: {
        maxResults: number;
        nextToken: string | null;
      }): Promise<AssignmentsResult<AssignmentAccountPage>>;
      listRoles(request: {
        rolesRef: string;
        accountId: string;
        maxResults: number;
        nextToken: string | null;
      }): Promise<AssignmentsResult<AssignmentRolePage>>;
    }
  | { ok: false; code: string };

export interface AssignmentsGateway {
  assignmentsAccess(): Promise<AssignmentsAccess>;
}
