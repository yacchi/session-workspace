import {
  IDENTITY_CENTER_TIMEOUT_MS,
  parsePortalStartUrl,
  type GetRoleCredentialsResponse,
  type IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";
import {
  PORTAL_CREDENTIALS_PATH,
  PORTAL_RESPONSE_MAX_BYTES,
  PORTAL_WHO_AM_I_PATH,
  isPortalApiPath,
  parsePortalRoleCredentials,
  parsePortalWhoAmI,
  portalCredentialsQuery,
  portalStatusFailure,
  type IdentityCenterPortalTransport,
  type PortalGetRequest,
  type PortalWhoAmI,
} from "../domain/identity-center-portal";
import {
  sendIdentityCenterRequest,
  type IdentityCenterFetchGateway,
} from "./identity-center-request";

export class FetchIdentityCenterPortalTransport
  implements IdentityCenterPortalTransport
{
  constructor(
    private readonly fetchGateway: IdentityCenterFetchGateway = (input, init) =>
      fetch(input, init),
    private readonly timeoutMs = IDENTITY_CENTER_TIMEOUT_MS,
  ) {}

  whoAmI(request: {
    origin: string;
    signal?: AbortSignal;
  }): Promise<IdentityCenterTransportResult<PortalWhoAmI>> {
    return this.getJson(
      {
        origin: request.origin,
        path: PORTAL_WHO_AM_I_PATH,
        query: new URLSearchParams(),
        ...(request.signal ? { signal: request.signal } : {}),
      },
      parsePortalWhoAmI,
    );
  }

  roleCredentials(request: {
    origin: string;
    accountId: string;
    roleName: string;
    signal?: AbortSignal;
  }): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    const query = portalCredentialsQuery(request.accountId, request.roleName);
    if (query === null)
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    return this.getJson(
      {
        origin: request.origin,
        path: PORTAL_CREDENTIALS_PATH,
        query,
        ...(request.signal ? { signal: request.signal } : {}),
      },
      parsePortalRoleCredentials,
    );
  }

  getJson<T>(
    request: PortalGetRequest,
    parse: (value: unknown) => T | null,
  ): Promise<IdentityCenterTransportResult<T>> {
    if (
      parsePortalStartUrl(request.origin)?.origin !== request.origin ||
      !isPortalApiPath(request.path)
    )
      return Promise.resolve({ ok: false, code: "CLIENT_REJECTED" });
    const query = request.query.toString();
    return sendIdentityCenterRequest(
      this.fetchGateway,
      this.timeoutMs,
      {
        url: `${request.origin}${request.path}${query === "" ? "" : `?${query}`}`,
        method: "GET",
        headers: { accept: "application/json" },
        body: null,
        credentials: "include",
        maxBytes: PORTAL_RESPONSE_MAX_BYTES,
        ...(request.signal ? { signal: request.signal } : {}),
      },
      { status: portalStatusFailure, parse },
    );
  }
}
