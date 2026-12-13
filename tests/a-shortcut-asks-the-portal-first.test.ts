import { describe, expect, it } from "vitest";
import { IdentityCenterPortalSessionProvider } from "../src/application/identity-center-portal-session";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type {
  AwsCredentialDeployment,
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../src/domain/identity-center-authorization";
import type {
  IdentityCenterPortalTransport,
  PortalAssignmentsListing,
  PortalWhoAmI,
} from "../src/domain/identity-center-portal";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import type { ProviderAuthLastFailure } from "../src/infrastructure/provider-auth-runtime-repository";

const O = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const NOW = 1_000_000;
const DEPLOYMENT: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: O + "/start",
  oidcRegion: "us-east-1",
  method: "portal-session",
};
const OIDC_DEPLOYMENT: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: O + "/start",
  oidcRegion: "us-east-1",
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

type WhoAmIResult = IdentityCenterTransportResult<PortalWhoAmI>;

const refuse = (name: string) => (): never => {
  throw new Error(`unexpected ${name}`);
};

class FakeTransport implements IdentityCenterPortalTransport {
  whoAmICalls: unknown[] = [];
  roleCredentialCalls = 0;

  constructor(
    private readonly answer: () => Promise<WhoAmIResult> | WhoAmIResult,
  ) {}

  whoAmI(request: { origin: string }): Promise<WhoAmIResult> {
    this.whoAmICalls.push(request);
    return Promise.resolve().then(() => this.answer());
  }

  roleCredentials(): never {
    this.roleCredentialCalls += 1;
    throw new Error("unexpected roleCredentials");
  }

  getJson(): never {
    throw new Error("unexpected getJson");
  }
}

class FakeAuthRuntime {
  reads = 0;
  clears = 0;
  failures: ProviderAuthLastFailure[] = [];

  constructor(
    private readonly stored: () => Promise<ProviderAuthRuntime | null>,
  ) {}

  read(): Promise<ProviderAuthRuntime | null> {
    this.reads += 1;
    return this.stored();
  }

  clear(): Promise<void> {
    this.clears += 1;
    return Promise.resolve();
  }

  writeLastFailure(value: ProviderAuthLastFailure): Promise<void> {
    this.failures.push(value);
    return Promise.resolve();
  }
}

const setup = (options: {
  stored: () => Promise<ProviderAuthRuntime | null>;
  whoAmI?: () => Promise<WhoAmIResult> | WhoAmIResult;
  deployment?: AwsCredentialDeployment;
}) => {
  const events: ProviderDiagnosticEvent[] = [];
  const transport = new FakeTransport(options.whoAmI ?? refuse("whoAmI"));
  const authRuntime = new FakeAuthRuntime(options.stored);
  const listing: PortalAssignmentsListing = {
    accounts: refuse("accounts"),
    roles: refuse("roles"),
  };
  const provider = new IdentityCenterPortalSessionProvider(
    "portal-a",
    options.deployment ?? DEPLOYMENT,
    {
      transport,
      listing,
      browser: { openApproval: refuse("openApproval") },
      authRuntime,
      diagnostics: {
        append(event) {
          events.push(event);
          return Promise.resolve();
        },
      },
      fetchIdentity: refuse("fetchIdentity"),
      assumeRole: null,
      listsAssignments: false,
      now: () => NOW,
      wait: () => Promise.resolve(),
    },
  );
  return { provider, transport, authRuntime, events };
};

const storedAs = (record: ProviderAuthRuntime | null) => () =>
  Promise.resolve(record);

describe("shortcutSession", () => {
  it("answers signed-in from a live record when whoAmI succeeds", async () => {
    const { provider, transport, authRuntime, events } = setup({
      stored: storedAs(LIVE_RECORD),
      whoAmI: () => ({ ok: true, value: { expiresAt: NOW + 60_000 } }),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "signed-in",
    });
    expect(transport.whoAmICalls).toEqual([{ origin: O }]);
    expect(transport.roleCredentialCalls).toBe(0);
    expect(authRuntime.clears).toBe(0);
    expect(authRuntime.failures).toEqual([]);
    expect(events).toEqual([]);
  });

  it("answers signed-out without asking the portal when nothing is stored", async () => {
    const { provider, transport } = setup({ stored: storedAs(null) });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "signed-out",
    });
    expect(transport.whoAmICalls).toEqual([]);
  });

  it("answers signed-out without asking the portal when the stored sign-in has lapsed", async () => {
    const { provider, transport } = setup({
      stored: storedAs({ ...LIVE_RECORD, expiresAt: NOW }),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "signed-out",
    });
    expect(transport.whoAmICalls).toEqual([]);
  });

  it("answers signed-out without asking the portal when another provider's sign-in is stored", async () => {
    const { provider, transport } = setup({
      stored: storedAs({ ...LIVE_RECORD, providerId: "portal-b" }),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "signed-out",
    });
    expect(transport.whoAmICalls).toEqual([]);
  });

  it("clears the stored sign-in and records the failure when whoAmI answers 401", async () => {
    const { provider, authRuntime } = setup({
      stored: storedAs(LIVE_RECORD),
      whoAmI: () => ({ ok: false, code: "AUTHORIZATION_EXPIRED" }),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "signed-out",
    });
    expect(authRuntime.clears).toBe(1);
    expect(authRuntime.failures).toEqual([
      {
        schemaVersion: 1,
        providerId: "portal-a",
        code: "AUTHORIZATION_EXPIRED",
        at: NOW,
      },
    ]);
  });

  it.each<IdentityCenterTransportCode>(["TIMEOUT", "ACCESS_DENIED"])(
    "keeps the stored sign-in and reports %s as a failure",
    async (code) => {
      const { provider, authRuntime } = setup({
        stored: storedAs(LIVE_RECORD),
        whoAmI: () => ({ ok: false, code }),
      });

      await expect(provider.shortcutSession()).resolves.toEqual({
        kind: "failed",
        code,
      });
      expect(authRuntime.clears).toBe(0);
      expect(authRuntime.failures).toEqual([]);
    },
  );

  it("answers AUTH_UNREADABLE when reading the stored sign-in rejects", async () => {
    const { provider, transport } = setup({
      stored: () => Promise.reject(new Error("x")),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "failed",
      code: "AUTH_UNREADABLE",
    });
    expect(transport.whoAmICalls).toEqual([]);
  });

  it("resolves AUTH_UNREADABLE when whoAmI throws synchronously", async () => {
    const { provider } = setup({
      stored: storedAs(LIVE_RECORD),
      whoAmI: () => {
        throw new Error("boom");
      },
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "failed",
      code: "AUTH_UNREADABLE",
    });
  });

  it("resolves AUTH_UNREADABLE when whoAmI rejects", async () => {
    const { provider } = setup({
      stored: storedAs(LIVE_RECORD),
      whoAmI: () => Promise.reject(new Error("boom")),
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "failed",
      code: "AUTH_UNREADABLE",
    });
  });

  it("refuses an OIDC deployment without reading the stored sign-in", async () => {
    const { provider, transport, authRuntime } = setup({
      stored: storedAs(LIVE_RECORD),
      deployment: OIDC_DEPLOYMENT,
    });

    await expect(provider.shortcutSession()).resolves.toEqual({
      kind: "failed",
      code: "AUTH_PROTOCOL_REJECTED",
    });
    expect(authRuntime.reads).toBe(0);
    expect(transport.whoAmICalls).toEqual([]);
  });

  it("leaves the provider status unchanged, even after repeated breakage", async () => {
    const { provider, events } = setup({
      stored: storedAs(LIVE_RECORD),
      whoAmI: () => ({ ok: false, code: "PORTAL_API_BROKEN" }),
    });
    const before = provider.status();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(provider.shortcutSession()).resolves.toEqual({
        kind: "failed",
        code: "PORTAL_API_BROKEN",
      });
    }

    expect(provider.status()).toEqual(before);
    expect(events).toEqual([]);
  });
});
