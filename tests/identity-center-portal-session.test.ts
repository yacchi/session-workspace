import { describe, expect, it } from "vitest";
import { IdentityCenterPortalSessionProvider } from "../src/application/identity-center-portal-session";
import {
  MAX_PROVIDER_AUTH_LIFETIME_MS,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import type {
  AssignmentAccountPage,
  AssignmentRolePage,
} from "../src/domain/identity-center-access";
import type {
  AwsCredentialDeployment,
  GetRoleCredentialsResponse,
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
  SignedInUser,
} from "../src/domain/identity-center-authorization";
import type { ResolvedFetchIdentity } from "../src/domain/identity-center-from-config";
import type {
  IdentityCenterPortalTransport,
  PortalAssignmentsListing,
  PortalGetRequest,
  PortalWhoAmI,
} from "../src/domain/identity-center-portal";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import type { ProviderAuthLastFailure } from "../src/infrastructure/provider-auth-runtime-repository";

const O = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const NOW = 1_000_000;
const MAX = MAX_PROVIDER_AUTH_LIFETIME_MS;
const DEPLOYMENT: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: O + "/start",
  oidcRegion: "us-east-1",
  method: "portal-session",
};
const IDENTITY: ResolvedFetchIdentity = {
  accountId: "210987654321",
  roleName: "ExampleRole",
  patternIndex: 0,
};
const ROLE_CREDENTIALS: GetRoleCredentialsResponse = {
  roleCredentials: {
    accessKeyId: "a",
    secretAccessKey: "s",
    sessionToken: "t",
    expiration: 2_000_000,
  },
};
const ACCOUNT_PAGE: AssignmentAccountPage = {
  accounts: [
    {
      accountId: "123456789012",
      accountName: null,
      emailAddress: null,
      rolesRef: "ins-example0000000001",
    },
  ],
  nextToken: null,
};
const ROLE_PAGE: AssignmentRolePage = {
  roleNames: ["ExampleRole"],
  nextToken: null,
};
const LIVE_RECORD: ProviderAuthRuntime = {
  schemaVersion: 1,
  providerId: "portal-a",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: NOW - 1,
  expiresAt: NOW + 1,
};

type Result<T> = IdentityCenterTransportResult<T>;
type Impl<R, T> = (request: R) => Promise<Result<T>>;

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const no = <T>(code: IdentityCenterTransportCode): Result<T> => ({
  ok: false,
  code,
});

const refuse = (name: string) => (): never => {
  throw new Error(`unexpected ${name}`);
};

const answers =
  <R, T>(...items: Array<Result<T> | Promise<Result<T>>>): Impl<R, T> =>
  () => {
    const next = items.length > 1 ? items.shift() : items[0];
    if (next === undefined) {
      throw new Error("no answer");
    }
    return Promise.resolve(next);
  };

const deferred = <T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} => {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
};

const settle = async (): Promise<void> => {
  for (let index = 0; index < 20; index += 1) {
    await Promise.resolve();
  }
};

const USER_BODY = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: "example-user-id",
};
const USER: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: "example-user-id",
};
const USER_REQUEST = { origin: O, path: "/api/portal/user", query: "" };

const body =
  (value: unknown) =>
  (_request: PortalGetRequest, parse: (value: unknown) => unknown) => {
    const parsed = parse(value);
    return Promise.resolve(
      parsed === null ? no<unknown>("RESPONSE_INVALID") : ok(parsed),
    );
  };

class FakeTransport implements IdentityCenterPortalTransport {
  whoAmICalls: unknown[] = [];
  credentialCalls: unknown[] = [];
  getJsonCalls: Array<{ origin: string; path: string; query: string }> = [];
  whoAmIImpl: Impl<unknown, PortalWhoAmI> = refuse("whoAmI");
  credentialsImpl: Impl<unknown, GetRoleCredentialsResponse> =
    refuse("roleCredentials");
  getJsonImpl: (
    request: PortalGetRequest,
    parse: (value: unknown) => unknown,
  ) => Promise<Result<unknown>> = refuse("getJson");

  whoAmI(request: {
    origin: string;
    signal?: AbortSignal;
  }): Promise<Result<PortalWhoAmI>> {
    this.whoAmICalls.push(request);
    return this.whoAmIImpl(request);
  }

  roleCredentials(request: {
    origin: string;
    accountId: string;
    roleName: string;
    signal?: AbortSignal;
  }): Promise<Result<GetRoleCredentialsResponse>> {
    this.credentialCalls.push(request);
    return this.credentialsImpl(request);
  }

  getJson<T>(
    request: PortalGetRequest,
    parse: (value: unknown) => T | null,
  ): Promise<Result<T>> {
    this.getJsonCalls.push({
      origin: request.origin,
      path: request.path,
      query: request.query.toString(),
    });
    return this.getJsonImpl(request, parse) as Promise<Result<T>>;
  }
}

class FakeListing implements PortalAssignmentsListing {
  accountCalls: unknown[] = [];
  roleCalls: unknown[] = [];
  accountsImpl: Impl<unknown, AssignmentAccountPage> = refuse("accounts");
  rolesImpl: Impl<unknown, AssignmentRolePage> = refuse("roles");

  accounts(request: {
    origin: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<Result<AssignmentAccountPage>> {
    this.accountCalls.push(request);
    return this.accountsImpl(request);
  }

  roles(request: {
    origin: string;
    rolesRef: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<Result<AssignmentRolePage>> {
    this.roleCalls.push(request);
    return this.rolesImpl(request);
  }
}

class FakeBrowser {
  urls: string[] = [];
  impl: () => Promise<boolean> = refuse("openApproval");

  openApproval(url: string): Promise<boolean> {
    this.urls.push(url);
    return this.impl();
  }
}

class FakeAuthRuntime {
  reads = 0;
  clears = 0;
  failures: ProviderAuthLastFailure[] = [];
  signedIn: SignedInUser | null = null;
  signedInReads = 0;
  signedInWrites: Array<SignedInUser | null> = [];
  readImpl: () => Promise<ProviderAuthRuntime | null> = refuse("read");
  clearImpl: () => Promise<void> = () => Promise.resolve();

  read(): Promise<ProviderAuthRuntime | null> {
    this.reads += 1;
    return this.readImpl();
  }

  clear(): Promise<void> {
    this.clears += 1;
    return this.clearImpl();
  }

  writeLastFailure(value: ProviderAuthLastFailure): Promise<void> {
    this.failures.push(value);
    return Promise.resolve();
  }

  readSignedIn(): Promise<SignedInUser | null> {
    this.signedInReads += 1;
    return Promise.resolve(this.signedIn);
  }

  writeSignedIn(value: SignedInUser | null): Promise<void> {
    this.signedInWrites.push(value);
    this.signedIn = value;
    return Promise.resolve();
  }
}

class FakeDiagnostics {
  events: ProviderDiagnosticEvent[] = [];

  append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
    return Promise.resolve();
  }
}

class FakeClock {
  t = NOW;
  step = 0;
  waits: number[] = [];
  onWait: (() => Promise<void>) | null = null;

  now(): number {
    const current = this.t;
    this.t += this.step;
    return current;
  }

  wait(ms: number): Promise<void> {
    this.waits.push(ms);
    this.t += ms;
    return this.onWait === null ? Promise.resolve() : this.onWait();
  }
}

class FakeIdentity {
  calls = 0;
  value: ResolvedFetchIdentity | null = IDENTITY;

  get(): Promise<ResolvedFetchIdentity | null> {
    this.calls += 1;
    return Promise.resolve(this.value);
  }
}

const setup = (
  options: {
    deployment?: AwsCredentialDeployment;
    listsAssignments?: boolean;
  } = {},
) => {
  const transport = new FakeTransport();
  const listing = new FakeListing();
  const browser = new FakeBrowser();
  const authRuntime = new FakeAuthRuntime();
  const diagnostics = new FakeDiagnostics();
  const clock = new FakeClock();
  const identity = new FakeIdentity();
  const provider = new IdentityCenterPortalSessionProvider(
    "portal-a",
    options.deployment ?? DEPLOYMENT,
    {
      transport,
      listing,
      browser,
      authRuntime,
      diagnostics,
      fetchIdentity: () => identity.get(),
      listsAssignments: options.listsAssignments ?? false,
      now: () => clock.now(),
      wait: (ms) => clock.wait(ms),
    },
  );
  return {
    provider,
    transport,
    listing,
    browser,
    authRuntime,
    diagnostics,
    clock,
    identity,
  };
};

const record = (issuedAt: number, expiresAt: number) => ({
  schemaVersion: 1,
  providerId: "portal-a",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt,
  expiresAt,
});

const status = (phase: string) => ({
  schemaVersion: 1,
  phase,
  providerId: "portal-a",
  approval: null,
  failureCode: null,
});

const failureStatus = (failureCode: string) => ({
  schemaVersion: 1,
  phase: "failure",
  providerId: "portal-a",
  approval: null,
  failureCode,
});

describe("IdentityCenterPortalSessionProvider.connect", () => {
  it("connects from whoAmI without opening a window", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: record(NOW, 5_000_000),
    });
    expect(h.provider.status()).toEqual(status("success"));
    expect(h.browser.urls).toEqual([]);
    expect(h.transport.whoAmICalls).toEqual([{ origin: O }]);
    expect(h.authRuntime.reads).toBe(0);
    expect(h.authRuntime.failures).toEqual([]);
    expect(h.diagnostics.events).toEqual([]);
  });

  it("caps the record at the provider lifetime", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(ok({ expiresAt: NOW + MAX + 1 }));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: record(NOW, NOW + MAX),
    });
  });

  it("records the cap and warns when whoAmI is unavailable", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(no("TIMEOUT"));
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: record(NOW, NOW + MAX),
    });
    expect(h.diagnostics.events).toEqual([
      {
        at: NOW,
        providerId: "portal-a",
        area: "auth",
        level: "warn",
        code: "PORTAL_WHO_AM_I_UNAVAILABLE",
        detail: "operation=connect",
      },
    ]);
  });

  it("opens the portal when there is no session and connects once signed in", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(
      no("AUTHORIZATION_EXPIRED"),
      ok({ expiresAt: 5_000_000 }),
    );
    h.browser.impl = () => Promise.resolve(true);
    const seen: unknown[] = [];
    h.clock.onWait = () => {
      seen.push(h.provider.status());
      return Promise.resolve();
    };

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: record(NOW + 3_000, 5_000_000),
    });
    expect(h.browser.urls).toEqual([O + "/"]);
    expect(seen).toEqual([
      {
        schemaVersion: 1,
        phase: "awaiting-approval",
        providerId: "portal-a",
        approval: { authorizeUrl: O + "/", deadline: 1_600_000 },
        failureCode: null,
      },
    ]);
    expect(h.authRuntime.reads).toBe(0);
    expect(h.authRuntime.clears).toBe(0);
    expect(h.authRuntime.failures).toEqual([]);
  });

  it("fails when the window is refused", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.browser.impl = () => Promise.resolve(false);

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "PORTAL_WINDOW_REFUSED",
    });
    expect(h.provider.status()).toEqual(failureStatus("PORTAL_WINDOW_REFUSED"));
    expect(h.authRuntime.failures).toEqual([
      {
        schemaVersion: 1,
        providerId: "portal-a",
        code: "PORTAL_WINDOW_REFUSED",
        at: NOW,
      },
    ]);
    expect(h.diagnostics.events).toEqual([
      {
        at: NOW,
        providerId: "portal-a",
        area: "auth",
        level: "error",
        code: "PORTAL_WINDOW_REFUSED",
        detail:
          "code=PORTAL_WINDOW_REFUSED elapsedMs=0 endpoint=browser:openApproval operation=connect",
      },
    ]);
  });

  it("fails when the session ends before the record would start", async () => {
    const h = setup();
    h.clock.step = 1;
    h.transport.whoAmIImpl = answers(ok({ expiresAt: NOW + 2 }));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "AUTHORIZATION_EXPIRED",
    });
    expect(h.provider.status()).toEqual(failureStatus("AUTHORIZATION_EXPIRED"));
    expect(h.authRuntime.failures.map((failure) => failure.code)).toEqual([
      "AUTHORIZATION_EXPIRED",
    ]);
    expect(h.diagnostics.events[0]?.detail).toContain("endpoint=portal:whoAmI");
  });

  it("fails with a usable-deployment error when the method is missing", async () => {
    const oidc: AwsCredentialDeployment = {
      kind: "identity-center",
      startUrl: O + "/start",
      oidcRegion: "us-east-1",
    };
    const h = setup({ deployment: oidc });

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "AUTH_PROTOCOL_REJECTED",
    });
    expect(h.provider.status()).toEqual(
      failureStatus("AUTH_PROTOCOL_REJECTED"),
    );
    expect(h.diagnostics.events.map((event) => event.detail)).toEqual([
      "code=AUTH_PROTOCOL_REJECTED elapsedMs=0 endpoint=deployment operation=connect",
    ]);
    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "denied",
      code: "AUTH_PROTOCOL_REJECTED",
    });
    await expect(h.provider.roleCredentialsAccess()).resolves.toEqual({
      ok: false,
      code: "AUTH_PROTOCOL_REJECTED",
    });
    await expect(h.provider.assignmentsAccess()).resolves.toEqual({
      ok: false,
      code: "AUTH_PROTOCOL_REJECTED",
    });
    expect(h.transport.whoAmICalls).toEqual([]);
    expect(h.transport.credentialCalls).toEqual([]);
    expect(h.listing.accountCalls).toEqual([]);
    expect(h.browser.urls).toEqual([]);
    expect(h.identity.calls).toBe(0);
    expect(h.authRuntime.reads).toBe(0);
  });

  it("returns the same promise while a connect is in progress", async () => {
    const h = setup();
    const opened = deferred<boolean>();
    h.transport.whoAmIImpl = answers(
      no("AUTHORIZATION_EXPIRED"),
      ok({ expiresAt: 5_000_000 }),
    );
    h.browser.impl = () => opened.promise;

    const first = h.provider.connect();
    await settle();
    const second = h.provider.connect();
    expect(second).toBe(first);
    opened.resolve(true);
    await first;
    expect(h.browser.urls).toHaveLength(1);

    h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));
    const third = h.provider.connect();
    expect(third).not.toBe(first);
    await expect(third).resolves.toMatchObject({ kind: "connected" });
    expect(h.transport.whoAmICalls).toHaveLength(3);
  });

  it("does not observe whoAmI for breakage", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(no("ACCESS_DENIED"));
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));

    await expect(h.provider.connect()).resolves.toMatchObject({
      kind: "connected",
    });
    expect(h.provider.status()).toEqual(status("success"));
    expect(
      h.diagnostics.events.filter(
        (event) => event.code === "PORTAL_API_BROKEN",
      ),
    ).toEqual([]);
  });

  it("fails with the whoAmI code when no fallback exists", async () => {
    const h = setup();
    h.identity.value = null;
    h.transport.whoAmIImpl = answers(no("TIMEOUT"));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "TIMEOUT",
    });
    expect(h.listing.accountCalls).toEqual([]);
  });

  it("checks the account listing when assignments are listed", async () => {
    const h = setup({ listsAssignments: true });
    h.identity.value = null;
    h.transport.whoAmIImpl = answers(no("TIMEOUT"));
    h.listing.accountsImpl = answers(no("TIMEOUT"));

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "TIMEOUT",
    });
    expect(h.listing.accountCalls).toEqual([
      { origin: O, maxResults: 1, nextToken: null },
    ]);
  });

  it("does not expire the record when the check fallback answers no session", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(no("TIMEOUT"));
    h.transport.credentialsImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.browser.impl = () => Promise.resolve(true);
    h.clock.onWait = async () => {
      await h.provider.cancel();
    };

    await expect(h.provider.connect()).resolves.toEqual({ kind: "cancelled" });
    expect(h.authRuntime.clears).toBe(0);
    expect(h.authRuntime.failures).toEqual([]);
  });

  it("logs breakage during a connect without leaving awaiting-approval", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(
      no("AUTHORIZATION_EXPIRED"),
      no("STATUS_REJECTED"),
    );
    h.transport.credentialsImpl = answers(no("ACCESS_DENIED"));
    h.browser.impl = () => Promise.resolve(true);
    const seen: string[] = [];
    h.clock.onWait = async () => {
      seen.push(h.provider.status().phase);
      if (seen.length === 2) {
        await h.provider.cancel();
      }
    };

    await expect(h.provider.connect()).resolves.toEqual({ kind: "cancelled" });
    expect(seen).toEqual(["awaiting-approval", "awaiting-approval"]);
    expect(h.diagnostics.events.map((event) => event.code)).toEqual([
      "PORTAL_API_BROKEN",
    ]);
    expect(h.provider.status()).toEqual(status("cancelled"));
  });

  it("keeps the cancelled status when breakage arrives after a cancel", async () => {
    const h = setup();
    const pending = deferred<Result<GetRoleCredentialsResponse>>();
    h.transport.whoAmIImpl = answers(no("TIMEOUT"));
    h.transport.credentialsImpl = () => pending.promise;

    const connecting = h.provider.connect();
    await settle();
    expect(h.transport.credentialCalls).toHaveLength(1);
    await h.provider.cancel();
    pending.resolve(no("ACCESS_DENIED"));

    await expect(connecting).resolves.toEqual({ kind: "cancelled" });
    expect(h.provider.status()).toEqual(status("cancelled"));
    expect(h.authRuntime.failures).toEqual([]);
  });
});

describe("IdentityCenterPortalSessionProvider supersession", () => {
  const operations = [
    { name: "cancel", phase: "cancelled" },
    { name: "disconnect", phase: "idle" },
  ] as const;

  for (const operation of operations) {
    const stop = (
      provider: IdentityCenterPortalSessionProvider,
    ): Promise<void> =>
      operation.name === "cancel" ? provider.cancel() : provider.disconnect();

    it(`${operation.name} during the first check`, async () => {
      const h = setup();
      const pending = deferred<Result<PortalWhoAmI>>();
      h.transport.whoAmIImpl = () => pending.promise;
      h.transport.credentialsImpl = answers(no("TIMEOUT"));

      const connecting = h.provider.connect();
      await settle();
      await stop(h.provider);
      pending.resolve(no("TIMEOUT"));

      await expect(connecting).resolves.toEqual({ kind: "cancelled" });
      expect(h.browser.urls).toEqual([]);
      expect(h.provider.status()).toEqual(status(operation.phase));
      expect(h.authRuntime.failures).toEqual([]);
      expect(h.diagnostics.events).toEqual([]);
    });

    it(`${operation.name} while the window opens`, async () => {
      const h = setup();
      const opened = deferred<boolean>();
      h.transport.whoAmIImpl = answers(no("AUTHORIZATION_EXPIRED"));
      h.browser.impl = () => opened.promise;

      const connecting = h.provider.connect();
      await settle();
      expect(h.browser.urls).toHaveLength(1);
      await stop(h.provider);
      opened.resolve(false);

      await expect(connecting).resolves.toEqual({ kind: "cancelled" });
      expect(h.browser.urls).toHaveLength(1);
      expect(h.provider.status()).toEqual(status(operation.phase));
      expect(h.authRuntime.failures).toEqual([]);
      expect(h.diagnostics.events).toEqual([]);
    });

    it(`${operation.name} during a wait`, async () => {
      const h = setup();
      const waited = deferred<undefined>();
      h.transport.whoAmIImpl = answers(no("AUTHORIZATION_EXPIRED"));
      h.browser.impl = () => Promise.resolve(true);
      h.clock.onWait = () => waited.promise;

      const connecting = h.provider.connect();
      await settle();
      expect(h.clock.waits).toHaveLength(1);
      await stop(h.provider);
      waited.resolve(undefined);

      await expect(connecting).resolves.toEqual({ kind: "cancelled" });
      expect(h.browser.urls).toHaveLength(1);
      expect(h.transport.whoAmICalls).toHaveLength(1);
      expect(h.provider.status()).toEqual(status(operation.phase));
      expect(h.authRuntime.failures).toEqual([]);
      expect(h.diagnostics.events).toEqual([]);
    });
  }
});

describe("IdentityCenterPortalSessionProvider.credentials", () => {
  it("reads the fetch identity's role credentials", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));

    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "credentials",
      patternIndex: 0,
      credentials: {
        accessKeyId: "a",
        secretAccessKey: "s",
        sessionToken: "t",
        expiresAt: 2_000_000,
      },
    });
    expect(h.transport.credentialCalls).toEqual([
      { origin: O, accountId: "210987654321", roleName: "ExampleRole" },
    ]);
  });

  it("reads anew on every call", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));

    await h.provider.credentials();
    await h.provider.credentials();

    expect(h.transport.credentialCalls).toHaveLength(2);
  });

  it("answers none without a fetch identity", async () => {
    const h = setup();
    h.identity.value = null;

    await expect(h.provider.credentials()).resolves.toEqual({ kind: "none" });
    expect(h.transport.credentialCalls).toEqual([]);
    expect(h.diagnostics.events).toEqual([]);
  });

  it("answers retryable on a timeout", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(no("TIMEOUT"));

    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "retryable",
      code: "TIMEOUT",
    });
    expect(h.diagnostics.events).toEqual([
      {
        at: NOW,
        providerId: "portal-a",
        area: "auth",
        level: "error",
        code: "CREDENTIALS_FAILED",
        detail:
          "code=TIMEOUT elapsedMs=0 endpoint=portal:federationCredentials operation=credentials",
      },
    ]);
  });

  it("expires the record when there is no session", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(no("AUTHORIZATION_EXPIRED"));

    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "expired",
    });
    expect(h.authRuntime.clears).toBe(1);
    expect(h.authRuntime.failures).toEqual([
      {
        schemaVersion: 1,
        providerId: "portal-a",
        code: "AUTHORIZATION_EXPIRED",
        at: NOW,
      },
    ]);
  });

  it("marks the portal broken and recovers on the next success", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(
      no("ACCESS_DENIED"),
      ok(ROLE_CREDENTIALS),
    );

    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "denied",
      code: "PORTAL_API_BROKEN",
    });
    expect(h.provider.status()).toEqual(failureStatus("PORTAL_API_BROKEN"));
    expect(
      h.diagnostics.events.map((event) => [event.code, event.detail]),
    ).toEqual([
      [
        "PORTAL_API_BROKEN",
        "code=ACCESS_DENIED endpoint=portal:federationCredentials",
      ],
      [
        "CREDENTIALS_FAILED",
        "code=PORTAL_API_BROKEN elapsedMs=0 endpoint=portal:federationCredentials operation=credentials",
      ],
    ]);

    await expect(h.provider.credentials()).resolves.toMatchObject({
      kind: "credentials",
      patternIndex: 0,
    });
    expect(h.provider.status()).toEqual(status("idle"));
  });

  it("turns the third rejection in a row into breakage", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(no("STATUS_REJECTED"));

    const results = [
      await h.provider.credentials(),
      await h.provider.credentials(),
      await h.provider.credentials(),
    ];

    expect(results).toEqual([
      { kind: "retryable", code: "STATUS_REJECTED" },
      { kind: "retryable", code: "STATUS_REJECTED" },
      { kind: "denied", code: "PORTAL_API_BROKEN" },
    ]);
  });

  it("keeps expiring when clear rejects", async () => {
    const h = setup();
    h.transport.credentialsImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.authRuntime.clearImpl = () => Promise.reject(new Error("clear"));

    await expect(h.provider.credentials()).resolves.toEqual({
      kind: "expired",
    });
    expect(h.authRuntime.failures).toHaveLength(1);
  });
});

describe("IdentityCenterPortalSessionProvider access", () => {
  const live = () => {
    const h = setup();
    h.authRuntime.readImpl = () => Promise.resolve(LIVE_RECORD);
    return h;
  };

  it("hands out role credential reads over the portal", async () => {
    const h = live();
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));
    const access = await h.provider.roleCredentialsAccess();
    if (!access.ok) {
      throw new Error(access.code);
    }
    const signal = new AbortController().signal;

    expect(access.region).toBe("us-east-1");
    await expect(
      access.read({ accountId: "210987654321", roleName: "ExampleRole" }),
    ).resolves.toEqual(ok(ROLE_CREDENTIALS));
    await access.read({
      accountId: "123456789012",
      roleName: "ExampleRole",
      signal,
    });

    expect(h.transport.credentialCalls).toEqual([
      { origin: O, accountId: "210987654321", roleName: "ExampleRole" },
      { origin: O, accountId: "123456789012", roleName: "ExampleRole", signal },
    ]);
    expect(Object.keys(h.transport.credentialCalls[0] as object)).not.toContain(
      "signal",
    );
  });

  it("hands out listings over the portal", async () => {
    const h = live();
    h.listing.accountsImpl = answers(ok(ACCOUNT_PAGE));
    h.listing.rolesImpl = answers(ok(ROLE_PAGE));
    const access = await h.provider.assignmentsAccess();
    if (!access.ok) {
      throw new Error(access.code);
    }

    expect(access.region).toBe("us-east-1");
    expect(access.startUrl).toBe(O + "/start");
    await expect(
      access.listAccounts({ maxResults: 20, nextToken: "next" }),
    ).resolves.toEqual(ok(ACCOUNT_PAGE));
    await expect(
      access.listRoles({
        rolesRef: "ins-example0000000001",
        accountId: "210987654321",
        maxResults: 20,
        nextToken: null,
      }),
    ).resolves.toEqual(ok(ROLE_PAGE));

    expect(h.listing.accountCalls).toEqual([
      { origin: O, maxResults: 20, nextToken: "next" },
    ]);
    expect(h.listing.roleCalls).toEqual([
      {
        origin: O,
        rolesRef: "ins-example0000000001",
        maxResults: 20,
        nextToken: null,
      },
    ]);
  });

  it("never opens a window or calls whoAmI", async () => {
    const h = live();
    h.transport.credentialsImpl = answers(ok(ROLE_CREDENTIALS));
    h.listing.accountsImpl = answers(ok(ACCOUNT_PAGE));
    h.listing.rolesImpl = answers(ok(ROLE_PAGE));
    const roles = await h.provider.roleCredentialsAccess();
    const assignments = await h.provider.assignmentsAccess();
    if (!roles.ok || !assignments.ok) {
      throw new Error("access");
    }

    await h.provider.credentials();
    await roles.read({ accountId: "210987654321", roleName: "ExampleRole" });
    await roles.read({ accountId: "210987654321", roleName: "ExampleRole" });
    await assignments.listAccounts({ maxResults: 20, nextToken: null });
    await assignments.listRoles({
      rolesRef: "ins-example0000000001",
      accountId: "210987654321",
      maxResults: 20,
      nextToken: null,
    });

    expect(h.transport.credentialCalls).toHaveLength(3);
    expect(h.transport.whoAmICalls).toEqual([]);
    expect(h.browser.urls).toEqual([]);
  });

  it("expires the record on a no-session answer from every access call", async () => {
    const h = live();
    h.transport.credentialsImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.listing.accountsImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.listing.rolesImpl = answers(no("AUTHORIZATION_EXPIRED"));
    const roles = await h.provider.roleCredentialsAccess();
    const assignments = await h.provider.assignmentsAccess();
    if (!roles.ok || !assignments.ok) {
      throw new Error("access");
    }
    const calls = [
      () => roles.read({ accountId: "210987654321", roleName: "ExampleRole" }),
      () => assignments.listAccounts({ maxResults: 20, nextToken: null }),
      () =>
        assignments.listRoles({
          rolesRef: "ins-example0000000001",
          accountId: "210987654321",
          maxResults: 20,
          nextToken: null,
        }),
    ];

    for (const [index, call] of calls.entries()) {
      await expect(call()).resolves.toEqual(no("AUTHORIZATION_EXPIRED"));
      expect(h.authRuntime.clears).toBe(index + 1);
      expect(h.authRuntime.failures).toHaveLength(index + 1);
    }
    expect(h.authRuntime.failures[0]).toEqual({
      schemaVersion: 1,
      providerId: "portal-a",
      code: "AUTHORIZATION_EXPIRED",
      at: NOW,
    });
  });

  it("still writes the last failure when clear rejects", async () => {
    const h = live();
    h.listing.accountsImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.authRuntime.clearImpl = () => Promise.reject(new Error("clear"));
    const access = await h.provider.assignmentsAccess();
    if (!access.ok) {
      throw new Error(access.code);
    }

    await expect(
      access.listAccounts({ maxResults: 20, nextToken: null }),
    ).resolves.toEqual(no("AUTHORIZATION_EXPIRED"));
    expect(h.authRuntime.failures).toHaveLength(1);
  });

  const notLive: Array<[string, ProviderAuthRuntime | null]> = [
    ["no record", null],
    ["another provider's record", { ...LIVE_RECORD, providerId: "portal-b" }],
    ["an ended record", { ...LIVE_RECORD, expiresAt: NOW }],
  ];

  for (const [name, stored] of notLive) {
    it(`answers expired for ${name} without a request`, async () => {
      const h = setup();
      h.authRuntime.readImpl = () => Promise.resolve(stored);

      await expect(h.provider.roleCredentialsAccess()).resolves.toEqual({
        ok: false,
        code: "AUTHORIZATION_EXPIRED",
      });
      await expect(h.provider.assignmentsAccess()).resolves.toEqual({
        ok: false,
        code: "AUTHORIZATION_EXPIRED",
      });
      expect(h.transport.credentialCalls).toEqual([]);
      expect(h.listing.accountCalls).toEqual([]);
      expect(h.authRuntime.clears).toBe(0);
      expect(h.authRuntime.failures).toEqual([]);
    });
  }

  it("answers unreadable when the record cannot be read", async () => {
    const h = setup();
    h.authRuntime.readImpl = () => Promise.reject(new Error("read"));

    await expect(h.provider.roleCredentialsAccess()).resolves.toEqual({
      ok: false,
      code: "AUTH_UNREADABLE",
    });
    await expect(h.provider.assignmentsAccess()).resolves.toEqual({
      ok: false,
      code: "AUTH_UNREADABLE",
    });
  });
});

describe("IdentityCenterPortalSessionProvider signed-in user", () => {
  const live = () => {
    const h = setup();
    h.authRuntime.readImpl = () => Promise.resolve(LIVE_RECORD);
    return h;
  };

  const connectAnswers: Array<{
    name: string;
    answer: FakeTransport["getJsonImpl"];
  }> = [
    { name: "a user", answer: body(USER_BODY) },
    { name: "no user", answer: () => Promise.resolve(no("ACCESS_DENIED")) },
    {
      name: "a throw",
      answer: () => {
        throw new Error("boom");
      },
    },
    {
      name: "no answer",
      answer: () => deferred<Result<unknown>>().promise,
    },
  ];

  it("reads the user once after a successful connect", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));
    h.transport.getJsonImpl = body(USER_BODY);

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: record(NOW, 5_000_000),
    });
    await settle();
    expect(h.transport.getJsonCalls).toEqual([USER_REQUEST]);
    expect(h.authRuntime.signedInWrites).toEqual([USER]);
    expect(h.diagnostics.events).toEqual([]);
  });

  it.each(connectAnswers)(
    "connects the same whatever the user read answers: $name",
    async ({ answer }) => {
      const h = setup();
      h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));
      h.transport.getJsonImpl = answer;

      await expect(h.provider.connect()).resolves.toEqual({
        kind: "connected",
        authRuntime: record(NOW, 5_000_000),
      });
      expect(h.provider.status()).toEqual(status("success"));
      await settle();
      expect(h.authRuntime.failures).toEqual([]);
      expect(
        h.diagnostics.events.filter(
          (event) => event.code !== "PORTAL_USER_UNAVAILABLE",
        ),
      ).toEqual([]);
    },
  );

  it("reads nothing when the connect fails", async () => {
    const h = setup();
    h.transport.whoAmIImpl = answers(no("AUTHORIZATION_EXPIRED"));
    h.browser.impl = () => Promise.resolve(false);
    h.transport.getJsonImpl = body(USER_BODY);

    await expect(h.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "PORTAL_WINDOW_REFUSED",
    });
    await settle();
    expect(h.transport.getJsonCalls).toEqual([]);
    expect(h.authRuntime.signedInWrites).toEqual([]);
  });

  for (const operation of ["cancel", "disconnect"] as const) {
    it(`drops a user answer that arrives after ${operation}`, async () => {
      const h = setup();
      const answer = deferred<Result<unknown>>();
      h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));
      h.transport.getJsonImpl = () => answer.promise;

      await expect(h.provider.connect()).resolves.toMatchObject({
        kind: "connected",
      });
      await settle();
      await h.provider[operation]();
      answer.resolve(ok(USER));
      await settle();

      expect(h.authRuntime.signedInWrites).toEqual([]);
    });
  }

  it("drops a user answer that arrives after a newer connect", async () => {
    const h = setup();
    const older = deferred<Result<unknown>>();
    const newer = deferred<Result<unknown>>();
    let reads = 0;
    h.transport.whoAmIImpl = answers(ok({ expiresAt: 5_000_000 }));
    h.transport.getJsonImpl = () => {
      reads += 1;
      return (reads === 1 ? older : newer).promise;
    };

    await h.provider.connect();
    await settle();
    await h.provider.connect();
    await settle();
    older.resolve(ok({ ...USER, name: "Old User" }));
    await settle();
    expect(h.authRuntime.signedInWrites).toEqual([]);

    newer.resolve(ok(USER));
    await settle();
    expect(h.authRuntime.signedInWrites).toEqual([USER]);
  });

  it("answers the stored user without a request", async () => {
    const h = setup();
    h.authRuntime.signedIn = USER;

    await expect(h.provider.signedInUser()).resolves.toEqual(USER);
    expect(h.transport.getJsonCalls).toEqual([]);
    expect(h.authRuntime.signedInWrites).toEqual([]);
  });

  it("reads the user once when none is stored", async () => {
    const h = live();
    h.transport.getJsonImpl = body(USER_BODY);

    await expect(h.provider.signedInUser()).resolves.toEqual(USER);
    expect(h.transport.getJsonCalls).toEqual([USER_REQUEST]);
    expect(h.authRuntime.signedInWrites).toEqual([USER]);

    await expect(h.provider.signedInUser()).resolves.toEqual(USER);
    expect(h.transport.getJsonCalls).toHaveLength(1);
  });

  const unusable: Array<{
    name: string;
    stored: ProviderAuthRuntime | null;
    deployment: AwsCredentialDeployment;
  }> = [
    { name: "no record", stored: null, deployment: DEPLOYMENT },
    {
      name: "an ended record",
      stored: { ...LIVE_RECORD, expiresAt: NOW },
      deployment: DEPLOYMENT,
    },
    {
      name: "no usable origin",
      stored: LIVE_RECORD,
      deployment: { ...DEPLOYMENT, startUrl: "https://example.com/start" },
    },
  ];

  it.each(unusable)(
    "answers no user without a request for $name",
    async ({ stored, deployment }) => {
      const h = setup({ deployment });
      h.authRuntime.readImpl = () => Promise.resolve(stored);
      h.transport.getJsonImpl = body(USER_BODY);

      await expect(h.provider.signedInUser()).resolves.toBeNull();
      expect(h.transport.getJsonCalls).toEqual([]);
    },
  );

  it("stores null and records one warning when the read fails", async () => {
    const h = live();
    h.transport.getJsonImpl = () => Promise.resolve(no("ACCESS_DENIED"));

    await expect(h.provider.signedInUser()).resolves.toBeNull();
    expect(h.authRuntime.signedInWrites).toEqual([null]);
    expect(h.diagnostics.events).toEqual([
      {
        at: NOW,
        providerId: "portal-a",
        area: "auth",
        level: "warn",
        code: "PORTAL_USER_UNAVAILABLE",
        detail: "code=ACCESS_DENIED endpoint=portal:user",
      },
    ]);
    expect(h.provider.status()).toEqual(status("idle"));
  });

  it("does not mark the portal broken when the read is refused", async () => {
    const h = live();
    h.transport.getJsonImpl = () => Promise.resolve(no("STATUS_REJECTED"));

    for (let index = 0; index < 3; index += 1) {
      await expect(h.provider.signedInUser()).resolves.toBeNull();
    }
    expect(h.diagnostics.events.map((event) => event.code)).toEqual([
      "PORTAL_USER_UNAVAILABLE",
      "PORTAL_USER_UNAVAILABLE",
      "PORTAL_USER_UNAVAILABLE",
    ]);
    expect(h.provider.status()).toEqual(status("idle"));
  });

  it("stores null without a warning when the read throws", async () => {
    const h = live();
    h.transport.getJsonImpl = () => Promise.reject(new Error("boom"));

    await expect(h.provider.signedInUser()).resolves.toBeNull();
    expect(h.diagnostics.events).toEqual([]);
    expect(h.authRuntime.signedInWrites).toEqual([null]);
  });

  it("drops a read that answers after disconnect", async () => {
    const h = live();
    const answer = deferred<Result<unknown>>();
    h.transport.getJsonImpl = () => answer.promise;

    const pending = h.provider.signedInUser();
    await settle();
    await h.provider.disconnect();
    answer.resolve(ok(USER));
    await pending;

    expect(h.authRuntime.signedInWrites).toEqual([]);
  });
});
