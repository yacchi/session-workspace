import {
  IDENTITY_CENTER_AUTHORIZATION_CODE_GRANT_TYPE,
  IDENTITY_CENTER_GRANT_TYPES,
  IDENTITY_CENTER_RESPONSE_MAX_BYTES,
  IDENTITY_CENTER_SCOPES,
  IDENTITY_CENTER_TIMEOUT_MS,
  oidcEndpoint,
  parseSignedInUser,
  ssoPortalEndpoint,
  validateCreateTokenResponse,
  validateGetRoleCredentialsResponse,
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
  validateListAccountRolesResponse,
  validateListAccountsResponse,
  validateSignedInUserResponse,
  validateRegisterClientResponse,
  type AuthorizationCodeTokenRequest,
  type CreateTokenResponse,
  type GetSignedInUserRequest,
  type SignedInUser,
  type GetRoleCredentialsRequest,
  type GetRoleCredentialsResponse,
  type IdentityCenterProtocolTransport,
  type IdentityCenterTransportCode,
  type IdentityCenterTransportResult,
  type ListAccountRolesRequest,
  type ListAccountRolesResponse,
  type ListAccountsRequest,
  type ListAccountsResponse,
  type RegisterClientRequest,
  type RegisterClientResponse,
} from "../domain/identity-center-authorization";
import {
  sendIdentityCenterRequest,
  type IdentityCenterFetchGateway,
} from "./identity-center-request";

const oidcFailure = (value: unknown): IdentityCenterTransportResult<never> => {
  const field =
    Boolean(value) && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>).error
      : null;
  const error = typeof field === "string" ? field : "";
  switch (error) {
    case "expired_token":
      return { ok: false, code: "AUTHORIZATION_EXPIRED" };
    case "access_denied":
      return { ok: false, code: "ACCESS_DENIED" };
    case "invalid_grant":
    case "invalid_client":
    case "invalid_request":
    case "unauthorized_client":
      return { ok: false, code: "CLIENT_REJECTED", oidcError: error };
    default:
      return { ok: false, code: "STATUS_REJECTED" };
  }
};

const oidcStatus = (
  status: number,
): IdentityCenterTransportCode | "error-body" | null => {
  switch (status) {
    case 200:
      return null;
    case 400:
      return "error-body";
    case 401:
      return "AUTHORIZATION_EXPIRED";
    case 403:
    case 404:
      return "ACCESS_DENIED";
    default:
      return "STATUS_REJECTED";
  }
};

type ResponseValidator<T> = (value: unknown) => value is T;

export class FetchIdentityCenterProtocolTransport
  implements IdentityCenterProtocolTransport
{
  constructor(
    private readonly fetchGateway: IdentityCenterFetchGateway = (input, init) =>
      fetch(input, init),
    private readonly timeoutMs = IDENTITY_CENTER_TIMEOUT_MS,
  ) {}

  registerClient(
    request: RegisterClientRequest,
  ): Promise<IdentityCenterTransportResult<RegisterClientResponse>> {
    if (
      !validateIdentityCenterRegion(request.region) ||
      !validateIdentityCenterStartUrl(request.issuerUrl)
    )
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    return this.send(
      `${oidcEndpoint(request.region)}/client/register`,
      {
        method: "POST",
        body: {
          clientName: request.clientName,
          clientType: "public",
          scopes: [...IDENTITY_CENTER_SCOPES],
          grantTypes: [...IDENTITY_CENTER_GRANT_TYPES],
          redirectUris: [request.redirectUri],
          issuerUrl: request.issuerUrl,
        },
      },
      validateRegisterClientResponse,
    );
  }

  createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>> {
    if (!validateIdentityCenterRegion(request.region))
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    return this.send(
      `${oidcEndpoint(request.region)}/token`,
      {
        method: "POST",
        body: {
          clientId: request.clientId,
          clientSecret: request.clientSecret,
          grantType: IDENTITY_CENTER_AUTHORIZATION_CODE_GRANT_TYPE,
          code: request.code,
          redirectUri: request.redirectUri,
          codeVerifier: request.codeVerifier,
        },
      },
      validateCreateTokenResponse,
    );
  }

  getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    if (
      !validateIdentityCenterRegion(request.region) ||
      !validateIdentityCenterAccountId(request.accountId) ||
      !validateIdentityCenterRoleName(request.roleName)
    )
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    const url = new URL(
      `${ssoPortalEndpoint(request.region)}/federation/credentials`,
    );
    url.searchParams.set("account_id", request.accountId);
    url.searchParams.set("role_name", request.roleName);
    return this.send(
      url.href,
      {
        method: "GET",
        bearerToken: request.accessToken,
        ...(request.signal ? { signal: request.signal } : {}),
      },
      validateGetRoleCredentialsResponse,
    );
  }

  listAccounts(
    request: ListAccountsRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountsResponse>> {
    if (!validateIdentityCenterRegion(request.region))
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    const url = new URL(
      `${ssoPortalEndpoint(request.region)}/assignment/accounts`,
    );
    url.searchParams.set("max_result", String(request.maxResults));
    if (request.nextToken)
      url.searchParams.set("next_token", request.nextToken);
    return this.send(
      url.href,
      { method: "GET", bearerToken: request.accessToken },
      validateListAccountsResponse,
    );
  }

  listAccountRoles(
    request: ListAccountRolesRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountRolesResponse>> {
    if (
      !validateIdentityCenterRegion(request.region) ||
      !validateIdentityCenterAccountId(request.accountId)
    )
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    const url = new URL(
      `${ssoPortalEndpoint(request.region)}/assignment/roles`,
    );
    url.searchParams.set("account_id", request.accountId);
    url.searchParams.set("max_result", String(request.maxResults));
    if (request.nextToken)
      url.searchParams.set("next_token", request.nextToken);
    return this.send(
      url.href,
      { method: "GET", bearerToken: request.accessToken },
      validateListAccountRolesResponse,
    );
  }

  async getSignedInUser(
    request: GetSignedInUserRequest,
  ): Promise<SignedInUser | null> {
    if (!validateIdentityCenterRegion(request.region)) return null;
    const result = await this.send(
      `${ssoPortalEndpoint(request.region)}/user`,
      { method: "GET", bearerToken: request.accessToken },
      validateSignedInUserResponse,
    );
    return result.ok ? parseSignedInUser(result.value) : null;
  }

  private send<T>(
    endpoint: string,
    options: {
      method: "GET" | "POST";
      body?: unknown;
      bearerToken?: string;
      signal?: AbortSignal;
    },
    validate: ResponseValidator<T>,
  ): Promise<IdentityCenterTransportResult<T>> {
    const headers: Record<string, string> = { accept: "application/json" };
    if (options.method === "POST") headers["content-type"] = "application/json";
    if (options.bearerToken !== undefined)
      headers["x-amz-sso_bearer_token"] = options.bearerToken;
    return sendIdentityCenterRequest<T>(
      this.fetchGateway,
      this.timeoutMs,
      {
        url: endpoint,
        method: options.method,
        headers,
        body: options.method === "POST" ? JSON.stringify(options.body) : null,
        credentials: "omit",
        maxBytes: IDENTITY_CENTER_RESPONSE_MAX_BYTES,
        ...(options.signal ? { signal: options.signal } : {}),
      },
      {
        status: oidcStatus,
        parse: (value) => (validate(value) ? value : null),
        errorBody: oidcFailure,
      },
    );
  }
}
