import { beforeEach, describe, expect, it, vi } from "vitest";
import { FetchIdentityCenterPortalTransport } from "../src/infrastructure/identity-center-portal-transport";
import {
  sendIdentityCenterRequest,
  type IdentityCenterFetchGateway,
} from "../src/infrastructure/identity-center-request";
import { IDENTITY_CENTER_TIMEOUT_MS } from "../src/domain/identity-center-authorization";
import {
  PORTAL_RESPONSE_MAX_BYTES,
  parsePortalRoleCredentials,
} from "../src/domain/identity-center-portal";

vi.mock(
  "../src/infrastructure/identity-center-request",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../src/infrastructure/identity-center-request")
      >();
    return {
      ...actual,
      sendIdentityCenterRequest: vi.fn(actual.sendIdentityCenterRequest),
    };
  },
);

const ORIGIN = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const ACCOUNT_ID = "210987654321";
const ROLE_NAME = "ExampleRole";
const CREDENTIALS_BODY = {
  roleCredentials: {
    accessKeyId: "EXAMPLEACCESSKEY",
    secretAccessKey: "EXAMPLESECRETKEY",
    sessionToken: "EXAMPLESESSIONTOKEN",
    expiration: 1767225600000,
  },
};

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const gatewayReturning = (response: Response) =>
  vi.fn<IdentityCenterFetchGateway>(async () => response);

const lastCall = (gateway: ReturnType<typeof gatewayReturning>) => {
  const call = gateway.mock.calls.at(-1);
  if (call === undefined) throw new Error("gateway was not called");
  return call;
};

const spiedRequest = () =>
  vi.mocked(sendIdentityCenterRequest).mock.calls.at(-1);

beforeEach(() => {
  vi.mocked(sendIdentityCenterRequest).mockClear();
});

describe("FetchIdentityCenterPortalTransport", () => {
  it("reads whoAmI without a query string and parses the expiry", async () => {
    const gateway = gatewayReturning(jsonResponse({ expireDate: 1767225600 }));
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    const result = await transport.whoAmI({ origin: ORIGIN });

    expect(result).toEqual({ ok: true, value: { expiresAt: 1767225600000 } });
    expect(lastCall(gateway)[0]).toBe(`${ORIGIN}/api/portal/token/whoAmI`);
  });

  it("sends the GET request with only the allowed fields", async () => {
    const gateway = gatewayReturning(jsonResponse({ expireDate: 1767225600 }));
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    await transport.whoAmI({ origin: ORIGIN });

    const [, init] = lastCall(gateway);
    expect(init).toMatchObject({
      method: "GET",
      body: null,
      credentials: "include",
      redirect: "error",
      cache: "no-store",
    });
    expect(init?.headers).toEqual({ accept: "application/json" });
  });

  it("reads role credentials from the credentials path with the account and role query", async () => {
    const gateway = gatewayReturning(jsonResponse(CREDENTIALS_BODY));
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    const result = await transport.roleCredentials({
      origin: ORIGIN,
      accountId: ACCOUNT_ID,
      roleName: ROLE_NAME,
    });

    expect(result).toEqual({
      ok: true,
      value: parsePortalRoleCredentials(CREDENTIALS_BODY),
    });
    expect(lastCall(gateway)[0]).toBe(
      `${ORIGIN}/api/portal/federation/credentials?account_id=${ACCOUNT_ID}&role_name=${ROLE_NAME}`,
    );
  });

  it("maps a 401 to AUTHORIZATION_EXPIRED", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({}, 401)),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "AUTHORIZATION_EXPIRED",
    });
  });

  it.each([403, 404])("maps a %i to ACCESS_DENIED", async (status) => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({}, status)),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "ACCESS_DENIED",
    });
  });

  it("maps a 400 to STATUS_REJECTED without an OIDC error body", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({ error: "invalid_grant" }, 400)),
    );

    const result = await transport.whoAmI({ origin: ORIGIN });

    expect(result).toEqual({ ok: false, code: "STATUS_REJECTED" });
    expect("oidcError" in result).toBe(false);
    const rules = spiedRequest()?.[3];
    expect(rules).not.toHaveProperty("errorBody");
    expect(rules?.status(400)).toBe("STATUS_REJECTED");
  });

  it("maps a 500 to PROVIDER_UNAVAILABLE, an outage rather than a changed API", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({}, 500)),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
  });

  it("rejects a 200 whose body fails the parser as RESPONSE_INVALID", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({})),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "RESPONSE_INVALID",
    });
  });

  it("rejects a 200 served as text/html as CONTENT_TYPE_REJECTED", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(
        new Response("<html></html>", {
          status: 200,
          headers: { "content-type": "text/html" },
        }),
      ),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "CONTENT_TYPE_REJECTED",
    });
  });

  it("builds the query string for a generic getJson call", async () => {
    const gateway = gatewayReturning(jsonResponse({ items: [] }));
    const transport = new FetchIdentityCenterPortalTransport(gateway);
    const parse = vi.fn((value: unknown) => value);

    const result = await transport.getJson(
      {
        origin: ORIGIN,
        path: "/api/portal/instance/appinstances",
        query: new URLSearchParams({ max_result: "20" }),
      },
      parse,
    );

    expect(lastCall(gateway)[0]).toBe(
      `${ORIGIN}/api/portal/instance/appinstances?max_result=20`,
    );
    expect(parse).toHaveBeenCalledWith({ items: [] });
    expect(result).toEqual({ ok: true, value: { items: [] } });
  });

  it.each([
    `${ORIGIN}/`,
    `${ORIGIN}/start`,
    `${ORIGIN}:8443`,
    "http://ssoins-example000000000.portal.us-east-1.app.aws",
    "https://example.awsapps.com",
  ])("refuses origin %s without calling the gateway", async (origin) => {
    const gateway = gatewayReturning(jsonResponse({ expireDate: 1 }));
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    expect(await transport.whoAmI({ origin })).toEqual({
      ok: false,
      code: "CLIENT_REJECTED",
    });
    expect(gateway).not.toHaveBeenCalled();
  });

  it.each([
    "/api/portal/../x",
    "/api/portal/a?b=1",
    "/api/portal/a%2F",
    "/other/path",
  ])("refuses path %s without calling the gateway", async (path) => {
    const gateway = gatewayReturning(jsonResponse({}));
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    expect(
      await transport.getJson(
        { origin: ORIGIN, path, query: new URLSearchParams() },
        (v) => v,
      ),
    ).toEqual({ ok: false, code: "CLIENT_REJECTED" });
    expect(gateway).not.toHaveBeenCalled();
  });

  it.each([
    ["account", "21098765432", ROLE_NAME],
    ["role", ACCOUNT_ID, "bad role"],
  ])(
    "refuses an invalid %s without calling the gateway",
    async (_label, accountId, roleName) => {
      const gateway = gatewayReturning(jsonResponse(CREDENTIALS_BODY));
      const transport = new FetchIdentityCenterPortalTransport(gateway);

      expect(
        await transport.roleCredentials({
          origin: ORIGIN,
          accountId,
          roleName,
        }),
      ).toEqual({ ok: false, code: "CLIENT_REJECTED" });
      expect(gateway).not.toHaveBeenCalled();
    },
  );

  it("passes no signal key when the caller gave none, and the caller's signal when given", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({ expireDate: 1767225600 })),
    );

    await transport.whoAmI({ origin: ORIGIN });
    const request = spiedRequest()?.[2];
    expect(request).toBeDefined();
    expect("signal" in (request ?? {})).toBe(false);
    expect(request?.maxBytes).toBe(PORTAL_RESPONSE_MAX_BYTES);

    vi.mocked(sendIdentityCenterRequest).mockClear();
    const controller = new AbortController();
    await transport.whoAmI({ origin: ORIGIN, signal: controller.signal });
    expect(spiedRequest()?.[2].signal).toBe(controller.signal);
  });

  it("forwards the constructor timeout to the core", async () => {
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(jsonResponse({ expireDate: 1767225600 })),
    );

    await transport.whoAmI({ origin: ORIGIN });

    expect(spiedRequest()?.[1]).toBe(IDENTITY_CENTER_TIMEOUT_MS);
  });

  it("rejects an out-of-range timeout as CLIENT_REJECTED without calling the gateway", async () => {
    const gateway = gatewayReturning(jsonResponse({ expireDate: 1767225600 }));
    const transport = new FetchIdentityCenterPortalTransport(gateway, 500);

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "CLIENT_REJECTED",
    });
    expect(gateway).not.toHaveBeenCalled();
  });

  it("returns PROVIDER_UNAVAILABLE without calling the gateway when the caller signal is already aborted", async () => {
    const gateway = gatewayReturning(jsonResponse({ expireDate: 1767225600 }));
    const transport = new FetchIdentityCenterPortalTransport(gateway);
    const controller = new AbortController();
    controller.abort();

    expect(
      await transport.whoAmI({ origin: ORIGIN, signal: controller.signal }),
    ).toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
    expect(gateway).not.toHaveBeenCalled();
  });

  it("returns PROVIDER_UNAVAILABLE when the caller aborts while the gateway is pending", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      () => new Promise<Response>(() => undefined),
    );
    const transport = new FetchIdentityCenterPortalTransport(gateway);
    const controller = new AbortController();

    const pending = transport.whoAmI({
      origin: ORIGIN,
      signal: controller.signal,
    });
    controller.abort();

    expect(await pending).toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
  });

  it("maps a network failure (gateway throws TypeError) to PROVIDER_UNAVAILABLE", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(async () => {
      throw new TypeError("Failed to fetch");
    });
    const transport = new FetchIdentityCenterPortalTransport(gateway);

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
  });

  it("maps a redirected response to REDIRECT_REJECTED", async () => {
    const response = jsonResponse({ expireDate: 1767225600 });
    Object.defineProperty(response, "redirected", { value: true });
    const transport = new FetchIdentityCenterPortalTransport(
      gatewayReturning(response),
    );

    expect(await transport.whoAmI({ origin: ORIGIN })).toEqual({
      ok: false,
      code: "REDIRECT_REJECTED",
    });
  });
});
