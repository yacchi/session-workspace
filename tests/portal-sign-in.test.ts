import { describe, expect, it } from "vitest";
import {
  checkPortalSession,
  signInThroughPortal,
  type PortalSessionCheck,
  type PortalSessionCheckInput,
  type PortalSignInInput,
} from "../src/application/portal-sign-in";
import type { ResolvedFetchIdentity } from "../src/domain/identity-center-from-config";
import type { IdentityCenterTransportCode } from "../src/domain/identity-center-authorization";
import {
  PORTAL_SIGN_IN_POLL_MS,
  type IdentityCenterPortalTransport,
  type PortalAssignmentsListing,
} from "../src/domain/identity-center-portal";
import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "../src/domain/identity-center-authorization";

const ORIGIN = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const NOW = 1_000_000;
const IDENTITY: ResolvedFetchIdentity = {
  accountId: "210987654321",
  roleName: "ExampleRole",
  assumeRoleArn: "arn:aws:iam::210987654321:role/ExampleRole",
};
const CREDENTIALS = {
  roleCredentials: {
    accessKeyId: "ASIAEXAMPLE0000000000",
    secretAccessKey: "example-secret",
    sessionToken: "example-session",
    expiration: NOW + 3_600_000,
  },
};
const ACCOUNT_PAGE = {
  accounts: [
    {
      accountId: "123456789012",
      accountName: null,
      emailAddress: null,
      rolesRef: "example-roles-ref",
    },
  ],
  nextToken: null,
};

type Whoami = IdentityCenterPortalTransport["whoAmI"];
type Credentials = IdentityCenterPortalTransport["roleCredentials"];
type Accounts = PortalAssignmentsListing["accounts"];

const okWhoAmI =
  (expiresAt: number): Whoami =>
  () =>
    Promise.resolve({ ok: true, value: { expiresAt } });
const failWhoAmI =
  (code: IdentityCenterTransportCode): Whoami =>
  () =>
    Promise.resolve({ ok: false, code });
const credentialsOk = (): ReturnType<Credentials> =>
  Promise.resolve({ ok: true, value: CREDENTIALS });
const okCredentials: Credentials = credentialsOk;
const failCredentials =
  (code: IdentityCenterTransportCode): Credentials =>
  () =>
    Promise.resolve({ ok: false, code });
const accountsOk = (): ReturnType<Accounts> =>
  Promise.resolve({ ok: true, value: ACCOUNT_PAGE });
const failAccounts =
  (code: IdentityCenterTransportCode): Accounts =>
  () =>
    Promise.resolve({ ok: false, code });

const checkInput = (
  overrides: Partial<PortalSessionCheckInput> = {},
): PortalSessionCheckInput => ({
  origin: ORIGIN,
  whoAmI: okWhoAmI(NOW + 1),
  roleCredentials: okCredentials,
  accounts: null,
  fetchIdentity: () => Promise.resolve(IDENTITY),
  now: () => NOW,
  ...overrides,
});

describe("checkPortalSession", () => {
  it("reports a session with its expiry when whoAmI is in the future", async () => {
    const result = await checkPortalSession(
      checkInput({ whoAmI: okWhoAmI(NOW + 1) }),
    );
    expect(result).toStrictEqual({ kind: "present", expiresAt: NOW + 1 });
  });

  it("reports absent without any fallback when whoAmI is not in the future", async () => {
    const calls: string[] = [];
    const result = await checkPortalSession(
      checkInput({
        whoAmI: () => {
          calls.push("whoAmI");
          return Promise.resolve({ ok: true, value: { expiresAt: NOW } });
        },
        fetchIdentity: () => {
          calls.push("fetchIdentity");
          return Promise.resolve(IDENTITY);
        },
      }),
    );
    expect(result).toStrictEqual({ kind: "absent" });
    expect(calls).toStrictEqual(["whoAmI"]);
  });

  it("reports absent without any fallback when whoAmI says the session expired", async () => {
    const calls: string[] = [];
    const result = await checkPortalSession(
      checkInput({
        whoAmI: () => {
          calls.push("whoAmI");
          return Promise.resolve({ ok: false, code: "AUTHORIZATION_EXPIRED" });
        },
        roleCredentials: () => {
          calls.push("roleCredentials");
          return credentialsOk();
        },
        accounts: () => {
          calls.push("accounts");
          return accountsOk();
        },
        fetchIdentity: () => {
          calls.push("fetchIdentity");
          return Promise.resolve(IDENTITY);
        },
      }),
    );
    expect(result).toStrictEqual({ kind: "absent" });
    expect(calls).toStrictEqual(["whoAmI"]);
  });

  it("uses the federation credentials call with the fetch identity when whoAmI fails otherwise", async () => {
    const credentialCalls: unknown[] = [];
    const accountCalls: unknown[] = [];
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("TIMEOUT"),
        roleCredentials: (request) => {
          credentialCalls.push(request);
          return credentialsOk();
        },
        accounts: (request) => {
          accountCalls.push(request);
          return accountsOk();
        },
      }),
    );
    expect(result).toStrictEqual({ kind: "present", expiresAt: null });
    expect(credentialCalls).toStrictEqual([
      {
        origin: ORIGIN,
        accountId: IDENTITY.accountId,
        roleName: IDENTITY.roleName,
      },
    ]);
    expect(accountCalls).toStrictEqual([]);
  });

  it("never returns or keeps the credentials it read", async () => {
    const result = await checkPortalSession(
      checkInput({ whoAmI: failWhoAmI("TIMEOUT") }),
    );
    expect(JSON.stringify(result)).not.toContain("example-secret");
    expect(JSON.stringify(result)).not.toContain("example-session");
    expect(Object.keys(result).sort()).toStrictEqual(["expiresAt", "kind"]);
  });

  it("reports absent when the fallback credentials call says the session expired", async () => {
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("TIMEOUT"),
        roleCredentials: failCredentials("AUTHORIZATION_EXPIRED"),
      }),
    );
    expect(result).toStrictEqual({ kind: "absent" });
  });

  it("reports a failed fallback credentials call with its code and endpoint", async () => {
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("TIMEOUT"),
        roleCredentials: failCredentials("ACCESS_DENIED"),
      }),
    );
    expect(result).toStrictEqual({
      kind: "failed",
      code: "ACCESS_DENIED",
      endpoint: "portal:federationCredentials",
    });
  });

  it("treats a rejected fetchIdentity as no identity and falls back to the first account page", async () => {
    const accountCalls: unknown[] = [];
    const credentialCalls: unknown[] = [];
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("STATUS_REJECTED"),
        fetchIdentity: () => Promise.reject(new Error("unavailable")),
        roleCredentials: (request) => {
          credentialCalls.push(request);
          return credentialsOk();
        },
        accounts: (request) => {
          accountCalls.push(request);
          return accountsOk();
        },
      }),
    );
    expect(result).toStrictEqual({ kind: "present", expiresAt: null });
    expect(credentialCalls).toStrictEqual([]);
    expect(accountCalls).toStrictEqual([
      { origin: ORIGIN, maxResults: 1, nextToken: null },
    ]);
  });

  it("reports a failed first account page with its code and endpoint", async () => {
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("STATUS_REJECTED"),
        fetchIdentity: () => Promise.resolve(null),
        accounts: failAccounts("RESPONSE_INVALID"),
      }),
    );
    expect(result).toStrictEqual({
      kind: "failed",
      code: "RESPONSE_INVALID",
      endpoint: "portal:appInstances",
    });
  });

  it("reports the whoAmI failure when no fallback is available", async () => {
    const result = await checkPortalSession(
      checkInput({
        whoAmI: failWhoAmI("STATUS_REJECTED"),
        fetchIdentity: () => Promise.resolve(null),
        accounts: null,
      }),
    );
    expect(result).toStrictEqual({
      kind: "failed",
      code: "STATUS_REJECTED",
      endpoint: "portal:whoAmI",
    });
  });
});

interface SignInHarness {
  events: string[];
  clock: { now: number };
  input: PortalSignInInput;
}

const harness = (
  checks: PortalSessionCheck[],
  options: {
    openApproval?: (clock: { now: number }) => Promise<boolean>;
    cancelledAt?: number;
    startAt?: number;
  } = {},
): SignInHarness => {
  const events: string[] = [];
  const clock = { now: options.startAt ?? 0 };
  let checkIndex = 0;
  let cancelCalls = 0;
  const input: PortalSignInInput = {
    origin: ORIGIN,
    check: () => {
      events.push("check");
      const next = checks[Math.min(checkIndex, checks.length - 1)];
      checkIndex += 1;
      return Promise.resolve(next);
    },
    browser: {
      openApproval: (url: string) => {
        events.push(`openApproval:${url}`);
        return options.openApproval?.(clock) ?? Promise.resolve(true);
      },
    },
    now: () => clock.now,
    wait: (ms: number) => {
      events.push(`wait:${ms}`);
      clock.now += ms;
      return Promise.resolve();
    },
    cancelled: () => {
      cancelCalls += 1;
      events.push("cancelled");
      return (
        options.cancelledAt !== undefined && cancelCalls >= options.cancelledAt
      );
    },
    onAwaiting: (approval) => {
      events.push(`onAwaiting:${approval.authorizeUrl}`);
    },
  };
  return { events, clock, input };
};

describe("signInThroughPortal", () => {
  it("signs in at once when the first check is present, without a window", async () => {
    const { events, input } = harness([{ kind: "present", expiresAt: 5 }]);
    const outcome = await signInThroughPortal(input);
    expect(outcome).toStrictEqual({ kind: "signed-in", expiresAt: 5 });
    expect(events).not.toContain("openApproval:" + ORIGIN + "/");
  });

  it("reports a failed first check with its code and endpoint and opens no window", async () => {
    const { events, input } = harness([
      { kind: "failed", code: "TIMEOUT", endpoint: "portal:whoAmI" },
    ]);
    const outcome = await signInThroughPortal(input);
    expect(outcome).toStrictEqual({
      kind: "failed",
      code: "TIMEOUT",
      endpoint: "portal:whoAmI",
    });
    expect(events.some((event) => event.startsWith("openApproval"))).toBe(
      false,
    );
    expect(events.some((event) => event.startsWith("wait"))).toBe(false);
    expect(events.some((event) => event.startsWith("onAwaiting"))).toBe(false);
  });

  it("reports a refused window without waiting", async () => {
    const { events, input } = harness([{ kind: "absent" }], {
      openApproval: () => Promise.resolve(false),
    });
    const outcome = await signInThroughPortal(input);
    expect(outcome).toStrictEqual({
      kind: "failed",
      code: "PORTAL_WINDOW_REFUSED",
      endpoint: "browser:openApproval",
    });
    expect(events.some((event) => event.startsWith("onAwaiting"))).toBe(false);
    expect(events.some((event) => event.startsWith("wait"))).toBe(false);
  });

  it("opens the portal once after an absent check and waits for a session", async () => {
    const { events, clock, input } = harness(
      [
        { kind: "absent" },
        { kind: "failed", code: "TIMEOUT", endpoint: "portal:whoAmI" },
        { kind: "absent" },
        { kind: "present", expiresAt: 9 },
      ],
      {
        openApproval: (c) => {
          c.now = 2_000_000;
          return Promise.resolve(true);
        },
      },
    );
    const outcome = await signInThroughPortal(input);
    expect(outcome).toStrictEqual({ kind: "signed-in", expiresAt: 9 });
    expect(clock.now).toBe(2_000_000 + 3 * PORTAL_SIGN_IN_POLL_MS);
    expect(
      events.filter((event) => event.startsWith("openApproval")),
    ).toStrictEqual([`openApproval:${ORIGIN}/`]);
    expect(
      events.filter((event) => event.startsWith("onAwaiting")),
    ).toStrictEqual([`onAwaiting:${ORIGIN}/`]);
    expect(
      events
        .filter((event) => event.startsWith("wait:"))
        .every((event) => event === `wait:${PORTAL_SIGN_IN_POLL_MS}`),
    ).toBe(true);
  });

  it("passes the deadline computed after the window opened", async () => {
    const approvals: Array<{ authorizeUrl: string; deadline: number }> = [];
    const { input } = harness(
      [{ kind: "absent" }, { kind: "present", expiresAt: null }],
      {
        openApproval: (c) => {
          c.now = 2_000_000;
          return Promise.resolve(true);
        },
      },
    );
    await signInThroughPortal({
      ...input,
      onAwaiting: (approval) => {
        approvals.push(approval);
      },
    });
    expect(approvals).toStrictEqual([
      {
        authorizeUrl: `${ORIGIN}/`,
        deadline: 2_000_000 + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
      },
    ]);
  });

  it("keeps polling through failures until the deadline", async () => {
    const { input } = harness([{ kind: "absent" }]);
    const outcome = await signInThroughPortal({
      ...input,
      check: (() => {
        let calls = 0;
        return () => {
          calls += 1;
          return Promise.resolve(
            calls === 1
              ? { kind: "absent" }
              : { kind: "failed", code: "TIMEOUT", endpoint: "portal:whoAmI" },
          );
        };
      })(),
    });
    expect(outcome).toStrictEqual({
      kind: "failed",
      code: "PORTAL_SIGN_IN_TIMEOUT",
      endpoint: "portal:signIn",
    });
  });

  it("times out after exactly 200 waits and 200 checks when no session appears", async () => {
    let waits = 0;
    let checks = 0;
    const clock = { now: 0 };
    const outcome = await signInThroughPortal({
      origin: ORIGIN,
      check: () => {
        checks += 1;
        return Promise.resolve({ kind: "absent" });
      },
      browser: { openApproval: () => Promise.resolve(true) },
      now: () => clock.now,
      wait: (ms) => {
        waits += 1;
        clock.now += ms;
        return Promise.resolve();
      },
      cancelled: () => false,
      onAwaiting: () => undefined,
    });
    expect(outcome).toStrictEqual({
      kind: "failed",
      code: "PORTAL_SIGN_IN_TIMEOUT",
      endpoint: "portal:signIn",
    });
    expect(waits).toBe(200);
    expect(checks).toBe(200);
  });

  it("returns cancelled at every stop point and runs nothing after it", async () => {
    const baseline = harness([
      { kind: "absent" },
      { kind: "failed", code: "TIMEOUT", endpoint: "portal:whoAmI" },
      { kind: "present", expiresAt: 5 },
    ]);
    const uncancelled = await signInThroughPortal(baseline.input);
    expect(uncancelled).toStrictEqual({ kind: "signed-in", expiresAt: 5 });
    const total = baseline.events.filter(
      (event) => event === "cancelled",
    ).length;
    expect(total).toBeGreaterThan(0);

    for (let n = 1; n <= total; n += 1) {
      const { events, input } = harness(
        [
          { kind: "absent" },
          { kind: "failed", code: "TIMEOUT", endpoint: "portal:whoAmI" },
          { kind: "present", expiresAt: 5 },
        ],
        { cancelledAt: n },
      );
      const outcome = await signInThroughPortal(input);
      expect(outcome).toStrictEqual({ kind: "cancelled" });
      const cancelIndex = indexOfNth(events, "cancelled", n);
      expect(cancelIndex).toBeGreaterThanOrEqual(0);
      expect(events.slice(cancelIndex + 1)).toStrictEqual([]);
    }
  });
});

const indexOfNth = (events: string[], target: string, n: number): number => {
  let seen = 0;
  for (let index = 0; index < events.length; index += 1) {
    if (events[index] === target) {
      seen += 1;
      if (seen === n) {
        return index;
      }
    }
  }
  return -1;
};
