import {
  buildFederationLoginUrl,
  boundedFederationSeconds,
  buildSigninTokenUrl,
  readSigninToken,
  DEFAULT_FEDERATION_SESSION_SECONDS,
} from "../domain/console-federation";
import {
  boundedSessionName,
  type AssumedCredentials,
} from "../domain/sts-assume-role";
import type { FederationCredentials } from "../domain/console-federation";
import type { IdentityCenterProtocolTransport } from "../domain/identity-center-authorization";
import type { RoleCredentialsGateway } from "../domain/identity-center-access";
import type { IdentityCenterAccessTokenGateway } from "./identity-center-authorization-provider";
import { roleSessionNameOf } from "../domain/session";

export const SESSION_ISSUE_FAILURE_CODES = [
  "SESSION_ISSUE_ROLE_REFUSED",
  "SESSION_ISSUE_UNAUTHORIZED",
  "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
  "SESSION_ISSUE_NOT_ASSIGNED",
  "SESSION_ISSUE_CREDENTIALS_UNREACHABLE",
  "SESSION_ISSUE_ASSUME_UNREACHABLE",
  "SESSION_ISSUE_TOKEN_UNREACHABLE",
  "SESSION_ISSUE_TOKEN_MISSING",
  "SESSION_ISSUE_UNANSWERED",
  "SESSION_ISSUE_DESTINATION_INVALID",
] as const;
export type SessionIssueFailureCode =
  (typeof SESSION_ISSUE_FAILURE_CODES)[number];
export const sessionIssueRoleUnavailable = (
  code: SessionIssueFailureCode,
): boolean =>
  code === "SESSION_ISSUE_NOT_ASSIGNED" ||
  code === "SESSION_ISSUE_ROLE_REFUSED";

export type SessionIssueResult =
  | { ok: true; loginUrl: string; expiresAt: number }
  | {
      ok: false;
      code: SessionIssueFailureCode;
      status?: string;
    }
  | { ok: false; aborted: true };

export interface SessionIssueRequest {
  accountId: string;
  roleName: string;
  assumeRoleArn?: string | null;
  roleSessionName?: string | null | Promise<string | null>;
  destination: string | Promise<string | null>;
  sessionSeconds?: number;
}

export interface AssumeRoleGateway {
  callerIdentity(input: {
    region: string;
    credentials: FederationCredentials;
    signal?: AbortSignal;
  }): Promise<string | null>;
  assume(input: {
    region: string;
    credentials: FederationCredentials;
    roleArn: string;
    roleSessionName: string;
    durationSeconds: number;
    signal?: AbortSignal;
  }): Promise<
    { ok: true; credentials: AssumedCredentials } | { ok: false; code: string }
  >;
}

export interface ConsoleSessionIssuer {
  issue(
    request: SessionIssueRequest | PromiseLike<SessionIssueRequest | null>,
    options?: { signal?: AbortSignal },
  ): Promise<SessionIssueResult>;
}

const ABORTED = { ok: false, aborted: true } as const;

const remainingSessionSeconds = (expiration: number, now: number): number => {
  const seconds = Math.floor((expiration - now) / 1000);
  return Number.isFinite(seconds) && seconds > 0
    ? boundedFederationSeconds(seconds)
    : DEFAULT_FEDERATION_SESSION_SECONDS;
};

export class IdentityCenterSessionIssuer implements ConsoleSessionIssuer {
  constructor(
    private readonly roles: RoleCredentialsGateway,
    private readonly fetchJson: (
      url: string,
      signal?: AbortSignal,
    ) => Promise<unknown>,
    private readonly assumeRole: AssumeRoleGateway | null = null,
    private readonly issuerName = "session-workspace",
    private readonly now: () => number = Date.now,
  ) {}

  async issue(
    requested: SessionIssueRequest | PromiseLike<SessionIssueRequest | null>,
    options: { signal?: AbortSignal } = {},
  ): Promise<SessionIssueResult> {
    const { signal } = options;
    const carried = signal ? { signal } : {};
    if (signal?.aborted) return ABORTED;
    const pendingAccess = this.roles.roleCredentialsAccess();
    pendingAccess.catch(() => undefined);
    const request = await requested;
    if (request === null || signal?.aborted) return ABORTED;
    const access = await pendingAccess;
    if (signal?.aborted) return ABORTED;
    if (!access.ok)
      return {
        ok: false,
        code:
          access.code === "AUTHORIZATION_EXPIRED"
            ? "SESSION_ISSUE_UNAUTHORIZED"
            : "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
        status: access.code,
      };

    const credentials = await access.read({
      accountId: request.accountId,
      roleName: request.roleName,
      ...carried,
    });
    if (signal?.aborted) return ABORTED;
    if (!credentials.ok)
      return {
        ok: false,
        code:
          credentials.code === "AUTHORIZATION_EXPIRED"
            ? "SESSION_ISSUE_UNAUTHORIZED"
            : credentials.code === "ACCESS_DENIED"
              ? "SESSION_ISSUE_NOT_ASSIGNED"
              : "SESSION_ISSUE_CREDENTIALS_UNREACHABLE",
        status: credentials.code,
      };

    let role: FederationCredentials & { expiration: number } =
      credentials.value.roleCredentials;
    let requestedSeconds: number | null =
      request.sessionSeconds ??
      remainingSessionSeconds(role.expiration, this.now());

    if (request.assumeRoleArn) {
      if (!this.assumeRole)
        return { ok: false, code: "SESSION_ISSUE_NOT_ASSIGNED" };
      const named = await request.roleSessionName;
      if (signal?.aborted) return ABORTED;
      const identified =
        named ??
        roleSessionNameOf(
          await this.assumeRole.callerIdentity({
            region: access.region,
            credentials: role,
            ...carried,
          }),
        );
      if (signal?.aborted) return ABORTED;
      const assumed = await this.assumeRole.assume({
        region: access.region,
        credentials: role,
        roleArn: request.assumeRoleArn,
        roleSessionName: boundedSessionName(identified),
        durationSeconds:
          request.sessionSeconds ?? DEFAULT_FEDERATION_SESSION_SECONDS,
        ...carried,
      });
      if (signal?.aborted) return ABORTED;
      if (!assumed.ok)
        return {
          ok: false,
          code:
            assumed.code === "unreachable"
              ? "SESSION_ISSUE_ASSUME_UNREACHABLE"
              : "SESSION_ISSUE_ROLE_REFUSED",
          status: assumed.code,
        };
      role = {
        ...assumed.credentials,
        expiration: assumed.credentials.expiresAt,
      };
      requestedSeconds = null;
    }

    const destination = await request.destination;
    if (destination === null || signal?.aborted) return ABORTED;
    let answer: unknown;
    try {
      answer = await this.fetchJson(
        buildSigninTokenUrl(role, requestedSeconds),
        signal,
      );
    } catch {
      if (signal?.aborted) return ABORTED;
      return { ok: false, code: "SESSION_ISSUE_TOKEN_UNREACHABLE" };
    }
    if (signal?.aborted) return ABORTED;
    const signinToken = readSigninToken(answer);
    if (signinToken === null)
      return { ok: false, code: "SESSION_ISSUE_TOKEN_MISSING" };

    const loginUrl = buildFederationLoginUrl({
      signinToken,
      destination,
      issuer: this.issuerName,
    });
    return loginUrl === null
      ? { ok: false, code: "SESSION_ISSUE_DESTINATION_INVALID" }
      : { ok: true, loginUrl, expiresAt: role.expiration };
  }
}

export const oidcRoleCredentials = (
  accessTokens: IdentityCenterAccessTokenGateway,
  transport: Pick<IdentityCenterProtocolTransport, "getRoleCredentials">,
): RoleCredentialsGateway => ({
  async roleCredentialsAccess() {
    const token = await accessTokens.accessToken();
    if (!token.ok) return { ok: false, code: token.code };
    return {
      ok: true,
      region: token.region,
      read: (request) =>
        transport.getRoleCredentials({
          region: token.region,
          accessToken: token.accessToken,
          accountId: request.accountId,
          roleName: request.roleName,
          ...(request.signal ? { signal: request.signal } : {}),
        }),
    };
  },
});
