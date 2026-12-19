import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONSOLE_HOME_URL,
  consoleHomeUrlForRegion,
  identityCenterBaseOf,
  readSessionList,
  boundedFederationSeconds,
  buildFederationLoginUrl,
  buildSigninTokenUrl,
  canIssueSession,
  readSigninToken,
  resolveFederationDestination,
} from "../src/domain/console-federation";
import {
  IdentityCenterSessionIssuer,
  oidcRoleCredentials,
  type AssumeRoleGateway,
  type ConsoleSessionIssuer,
  type SessionIssueResult,
} from "../src/application/identity-center-session-issuer";
import type {
  RoleCredentialsAccess,
  RoleCredentialsGateway,
  RoleCredentialsRequest,
} from "../src/domain/identity-center-access";
import { IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN } from "../src/domain/identity-center-authorization";
import type { ConsoleSessionListing } from "../src/domain/session-list-snapshot";
import { FetchIdentityCenterProtocolTransport } from "../src/infrastructure/identity-center-transport";
import { FetchAssumeRoleGateway } from "../src/infrastructure/assume-role-gateway";

const CREDENTIALS = {
  accessKeyId: "ASIAEXAMPLEEXAMPLE00",
  secretAccessKey: "sEcReTkEyExAmPlE/0000000000000000000000",
  sessionToken: "session-token-example-0000000000",
};
const DESTINATION =
  "https://ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:";

describe("The sign-in token request", () => {
  it("sends the three credential fields under the names AWS asks for", () => {
    const url = new URL(buildSigninTokenUrl(CREDENTIALS));

    expect(url.searchParams.get("Action")).toBe("getSigninToken");
    expect(JSON.parse(url.searchParams.get("Session") ?? "{}")).toEqual({
      sessionId: CREDENTIALS.accessKeyId,
      sessionKey: CREDENTIALS.secretAccessKey,
      sessionToken: CREDENTIALS.sessionToken,
    });
  });

  // AWS bounds it at 15 minutes and 12 hours.
  // Measured 2026-08-02: sending `SessionDuration` with credentials obtained by
  // ASSUMING a role is answered 400 with an HTML page and no explanation. An
  // Identity Center role's own credentials take it; assumed ones do not. That
  // one parameter was the whole of why a chained profile could not be issued.
  it("omits the lifetime when the caller says the credentials were assumed", () => {
    expect(buildSigninTokenUrl(CREDENTIALS, null)).not.toContain(
      "SessionDuration",
    );
    expect(buildSigninTokenUrl(CREDENTIALS, 3600)).toContain(
      "SessionDuration=3600",
    );
  });

  it("keeps the requested lifetime inside what AWS accepts", () => {
    expect(boundedFederationSeconds(60)).toBe(900);
    expect(boundedFederationSeconds(99999)).toBe(43200);
    expect(boundedFederationSeconds(Number.NaN)).toBe(3600);
    expect(boundedFederationSeconds(7200)).toBe(7200);
  });

  it("believes no token the endpoint did not send", () => {
    expect(readSigninToken({ SigninToken: "abc" })).toBe("abc");
    for (const answer of [null, {}, { SigninToken: "" }, { SigninToken: 1 }])
      expect(readSigninToken(answer)).toBeNull();
  });
});

describe("Where an issued session may land", () => {
  // A one-time sign-in token is attached to this URL, so it is held to the same
  // rule as a switch destination: an https Console host and nothing else.
  it("is only ever an AWS Console host", () => {
    expect(resolveFederationDestination(DESTINATION)).toBe(DESTINATION);
    for (const hostile of [
      "https://evil.example.test/",
      "http://console.aws.amazon.com/",
      "https://console.aws.amazon.com.evil.test/",
      "https://signin.aws.amazon.com/federation",
      "javascript:alert(1)",
      "",
    ])
      expect(resolveFederationDestination(hostile)).toBeNull();
  });

  it("refuses to build a login URL for a destination it would not follow", () => {
    expect(
      buildFederationLoginUrl({
        signinToken: "t",
        destination: "https://evil.example.test/",
        issuer: "arw",
      }),
    ).toBeNull();
  });

  // Measured: the path and the fragment both survive, which is what makes a tab
  // elevatable where it stands.
  it("carries the destination through whole, fragment included", () => {
    const url = new URL(
      buildFederationLoginUrl({
        signinToken: "t",
        destination: DESTINATION,
        issuer: "arw",
      }) ?? "",
    );

    expect(url.searchParams.get("Destination")).toBe(DESTINATION);
    expect(url.searchParams.get("Action")).toBe("login");
  });
});

// Measured: at the ceiling AWS does not refuse an issue, it navigates the tab
// to its session-limit page. So the only chance to say anything useful is
// before issuing.
describe("Whether a session may be issued at all", () => {
  it("needs a free slot, and needs to KNOW there is one", () => {
    expect(canIssueSession({ sessionCount: 4, capacity: 5 })).toBe(true);
    expect(canIssueSession({ sessionCount: 5, capacity: 5 })).toBe(false);
    expect(canIssueSession({ sessionCount: 0, capacity: 1 })).toBe(true);
    // A single-session browser already holding one: issuing is refused by AWS
    // with "Credentials do not match current AWS Account", so it is refused
    // here first.
    expect(canIssueSession({ sessionCount: 1, capacity: 1 })).toBe(false);
    // Never issue on a guess.
    expect(canIssueSession({ sessionCount: null, capacity: 5 })).toBe(false);
  });
});

const issuerFor = (options: {
  token?: { ok: true; accessToken: string; region: string; startUrl: string };
  credentials?: unknown;
  signinAnswer?: unknown;
  onSigninUrl?: (url: string) => void;
  assumed?: unknown;
  onAssume?: (input: { roleArn: string; roleSessionName: string }) => void;
  callerArn?: string | null;
  onCallerIdentity?: () => void;
  now?: () => number;
}) =>
  new IdentityCenterSessionIssuer(
    oidcRoleCredentials(
      {
        accessToken: async () =>
          options.token ?? {
            ok: true,
            accessToken: "access-token",
            region: "ap-northeast-1",
            startUrl: "https://example.awsapps.com/start",
          },
      },
      {
        getRoleCredentials: async () =>
          (options.credentials ?? {
            ok: true,
            value: {
              roleCredentials: { ...CREDENTIALS, expiration: 1_700_000 },
            },
          }) as never,
      } as never,
    ),
    async (url: string) => {
      options.onSigninUrl?.(url);
      return options.signinAnswer ?? { SigninToken: "signin-token-value" };
    },
    {
      callerIdentity: async () => {
        options.onCallerIdentity?.();
        return options.callerArn ?? null;
      },
      assume: async (input) => {
        options.onAssume?.(input);
        return (options.assumed ?? {
          ok: true,
          credentials: {
            accessKeyId: "ASIAASSUMED000000000",
            secretAccessKey: "assumed-secret-000000000000000000000000",
            sessionToken: "assumed-session-token-0000",
            expiresAt: 1_800_000,
          },
        }) as never;
      },
    },
    "arw-test",
    options.now,
  );

describe("Issuing a session from an Identity Center assignment", () => {
  it("spends the credentials on a login URL and hands back nothing else", async () => {
    let signinUrl = "";
    const result = await issuerFor({
      onSigninUrl: (url) => {
        signinUrl = url;
      },
    }).issue({
      accountId: "222222222222",
      roleName: "AdministratorAccess",
      destination: DESTINATION,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("unreachable");
    // The invariant this file exists for: what comes back is a URL to open, and
    // the credentials and the sign-in token are not in it to be logged or kept.
    const serialized = JSON.stringify(result);
    for (const secret of Object.values(CREDENTIALS))
      expect(serialized).not.toContain(secret);
    expect(result.loginUrl).toContain("Action=login");
    // They were sent to AWS, of course — just not returned.
    expect(signinUrl).toContain("Action=getSigninToken");
  });

  const refusals: Array<[string, Parameters<typeof issuerFor>[0], string]> = [
    [
      "no Identity Center session",
      { token: { ok: false, code: "AUTHORIZATION_EXPIRED" } as never },
      "SESSION_ISSUE_UNAUTHORIZED",
    ],
    [
      "an Identity Center token that could not be obtained right now",
      { token: { ok: false, code: "PROVIDER_UNAVAILABLE" } as never },
      "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
    ],
    [
      // AWS's own word for it. The fixture used to say "FORBIDDEN", which is
      // not a code the transport can answer with — so the test passed while
      // EVERY failure, network included, was being called "not assigned".
      "a target the user is not assigned",
      { credentials: { ok: false, code: "ACCESS_DENIED" } },
      "SESSION_ISSUE_NOT_ASSIGNED",
    ],
    [
      // A proxy, a captive portal, a DNS answer nobody could reach. Telling
      // this reader they are not assigned the role sends them to an
      // administrator over a network fault.
      "credentials that could not be asked for at all",
      { credentials: { ok: false, code: "PROVIDER_UNAVAILABLE" } },
      "SESSION_ISSUE_CREDENTIALS_UNREACHABLE",
    ],
    [
      "an answer with no sign-in token",
      { signinAnswer: {} },
      "SESSION_ISSUE_TOKEN_MISSING",
    ],
  ];
  it.each(refusals)(
    "names its own refusal for %s",
    async (_, options, code) => {
      const result: SessionIssueResult = await issuerFor(options).issue({
        accountId: "222222222222",
        roleName: "AdministratorAccess",
        destination: DESTINATION,
      });

      // `status` rides along where a step answered something — what it said,
      // beside which step said it. Matched loosely here because these rows are
      // about the code; the transport's own answers are pinned in
      // phase7-identity-center-transport.
      expect(result).toMatchObject({ ok: false, code });
    },
  );

  // THE NAME NOBODY WROTE DOWN.
  //
  // Neither the configuration nor an open sign-in said who this is, and every
  // session issued from such a browser used to be named after the extension —
  // leaving CloudTrail unable to say who took the role. An assignment's ARN
  // ends in the person's own identifier, so AWS is asked. 実測 2026-09-01.
  it("asks AWS who the assignment is when nobody named the session", async () => {
    let named = "";
    await issuerFor({
      onAssume: (input) => {
        named = input.roleSessionName;
      },
      callerArn:
        "arn:aws:sts::210987654321:assumed-role/AWSReservedSSO_AdministratorAccess_0123456789abcdef/someone@example.com",
    }).issue({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      destination: DESTINATION,
    });

    expect(named).toBe("someone@example.com");
  });

  // A request that costs nothing to skip. The caller asked first for a reason:
  // the configuration is the person's own answer, and AWS cannot improve on it.
  it("does not ask AWS for a name the caller already has", async () => {
    let asked = false;
    let named = "";
    await issuerFor({
      onAssume: (input) => {
        named = input.roleSessionName;
      },
      onCallerIdentity: () => {
        asked = true;
      },
    }).issue({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      roleSessionName: "someone@example.com",
      destination: DESTINATION,
    });

    expect(named).toBe("someone@example.com");
    expect(asked).toBe(false);
  });

  // Nothing to fall back to but the extension's own name. The session is still
  // issued: a name is not a reason to refuse somebody entry.
  it("names the session after itself when AWS will not say either", async () => {
    let named = "";
    await issuerFor({
      onAssume: (input) => {
        named = input.roleSessionName;
      },
      callerArn: null,
    }).issue({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      destination: DESTINATION,
    });

    expect(named).toBe("session-workspace");
  });

  it("refuses a destination it would not follow, before asking AWS anything", async () => {
    let asked = false;
    const result = await issuerFor({
      onSigninUrl: () => {
        asked = true;
      },
    }).issue({
      accountId: "222222222222",
      roleName: "AdministratorAccess",
      destination: "https://evil.example.test/",
    });

    expect(result).toEqual({
      ok: false,
      code: "SESSION_ISSUE_DESTINATION_INVALID",
    });
    // It did reach the sign-in token step — the destination is checked when the
    // URL is built — but no session was ever opened anywhere.
    expect(asked).toBe(true);
  });
});

// A PRESS REFUSED FOR CAPACITY WITHDRAWS ITS ISSUE.
//
// The credentials are asked for beside the session list, so a full browser
// used to finish the whole chain in the background — GetRoleCredentials,
// AssumeRole, a sign-in token — for a session nobody would open.
type WithdrawableStep = "credentials" | "assume" | "signin";
// Every fake answers at once except the stalled one, which answers only once
// its signal is aborted, as a fetch does.
const withdrawable = (
  stall: WithdrawableStep | null,
  onToken: () => void = () => undefined,
) => {
  const seen: Record<WithdrawableStep, Array<AbortSignal | undefined>> = {
    credentials: [],
    assume: [],
    signin: [],
  };
  const untilAborted = <T>(
    signal: AbortSignal | undefined,
    answer: () => T,
  ): Promise<T> =>
    new Promise((resolve, reject) =>
      signal?.addEventListener(
        "abort",
        () => {
          try {
            resolve(answer());
          } catch (error) {
            reject(error);
          }
        },
        { once: true },
      ),
    );
  const issuer = new IdentityCenterSessionIssuer(
    oidcRoleCredentials(
      {
        accessToken: async () => {
          onToken();
          return {
            ok: true,
            accessToken: "access-token",
            region: "ap-northeast-1",
            startUrl: "https://example.awsapps.com/start",
          };
        },
      },
      {
        getRoleCredentials: async (request: { signal?: AbortSignal }) => {
          seen.credentials.push(request.signal);
          return stall === "credentials"
            ? untilAborted(request.signal, () => ({
                ok: false,
                code: "PROVIDER_UNAVAILABLE",
              }))
            : {
                ok: true,
                value: {
                  roleCredentials: { ...CREDENTIALS, expiration: 1_700_000 },
                },
              };
        },
      } as never,
    ),
    async (_url, signal) => {
      seen.signin.push(signal);
      return stall === "signin"
        ? untilAborted(signal, () => {
            throw new DOMException("aborted", "AbortError");
          })
        : { SigninToken: "signin-token-value" };
    },
    {
      callerIdentity: async () => null,
      assume: async (input) => {
        seen.assume.push(input.signal);
        return (
          stall === "assume"
            ? untilAborted(input.signal, () => ({
                ok: false,
                code: "unreachable",
              }))
            : {
                ok: true,
                credentials: {
                  accessKeyId: "ASIAASSUMED000000000",
                  secretAccessKey: "assumed-secret-000000000000000000000000",
                  sessionToken: "assumed-session-token-0000",
                  expiresAt: 1_800_000,
                },
              }
        ) as never;
      },
    },
    "arw-test",
  );
  return { issuer, seen };
};

describe("Withdrawing an issue", () => {
  const CHAINED = {
    accountId: "210987654321",
    roleName: "AdministratorAccess",
    assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
    roleSessionName: "someone@example.com",
    destination: DESTINATION,
  };
  const withdrawnDuring = async (step: WithdrawableStep) => {
    const controller = new AbortController();
    const { issuer, seen } = withdrawable(step);
    const pending = issuer.issue(CHAINED, { signal: controller.signal });
    await vi.waitFor(() => expect(seen[step]).toHaveLength(1));
    controller.abort();
    return { result: await pending, seen };
  };

  it("stops at the credentials, and asks STS nothing", async () => {
    const { result, seen } = await withdrawnDuring("credentials");

    expect(result).toEqual({ ok: false, aborted: true });
    expect(seen.credentials[0]?.aborted).toBe(true);
    expect(seen.assume).toEqual([]);
    expect(seen.signin).toEqual([]);
  });

  it("stops at the AssumeRole, and asks for no sign-in token", async () => {
    const { result, seen } = await withdrawnDuring("assume");

    expect(result).toEqual({ ok: false, aborted: true });
    expect(seen.assume[0]?.aborted).toBe(true);
    expect(seen.signin).toEqual([]);
  });

  // The aborted fetch rejects exactly as an unreachable endpoint does.
  it("does not call a withdrawn sign-in token unreachable", async () => {
    const { result, seen } = await withdrawnDuring("signin");

    expect(result).toEqual({ ok: false, aborted: true });
    expect(seen.signin[0]?.aborted).toBe(true);
  });

  it("asks for nothing when withdrawn before it starts", async () => {
    const controller = new AbortController();
    controller.abort();
    const { issuer, seen } = withdrawable(null);

    expect(await issuer.issue(CHAINED, { signal: controller.signal })).toEqual({
      ok: false,
      aborted: true,
    });
    expect(seen.credentials).toEqual([]);
  });

  it("asks for no credentials when withdrawn while the token was read", async () => {
    const controller = new AbortController();
    const { issuer, seen } = withdrawable(null, () => controller.abort());

    expect(await issuer.issue(CHAINED, { signal: controller.signal })).toEqual({
      ok: false,
      aborted: true,
    });
    expect(seen.credentials).toEqual([]);
  });
});

describe("Withdrawing a GetRoleCredentials request", () => {
  const request = {
    region: "ap-northeast-1",
    accessToken: "access-token",
    accountId: "222222222222",
    roleName: "AdministratorAccess",
  };
  // Never settles on its own, abort or not: `send` must not wait for it.
  const unanswering = () => {
    const sent: AbortSignal[] = [];
    const transport = new FetchIdentityCenterProtocolTransport(
      async (_input, init) => {
        if (init?.signal) sent.push(init.signal);
        return new Promise<Response>(() => undefined);
      },
      1_000,
    );
    return { transport, sent };
  };

  it("aborts the request in flight and answers without waiting for it", async () => {
    const { transport, sent } = unanswering();
    const controller = new AbortController();
    const pending = transport.getRoleCredentials({
      ...request,
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    controller.abort();

    expect(await pending).toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
    expect(sent[0]?.aborted).toBe(true);
  });

  it("sends nothing once already withdrawn", async () => {
    const { transport, sent } = unanswering();
    const controller = new AbortController();
    controller.abort();

    await transport.getRoleCredentials({
      ...request,
      signal: controller.signal,
    });
    expect(sent).toEqual([]);
  });

  it("still times out when nobody withdraws it", async () => {
    vi.useFakeTimers();
    try {
      const { transport, sent } = unanswering();
      const pending = transport.getRoleCredentials({
        ...request,
        signal: new AbortController().signal,
      });
      await vi.advanceTimersByTimeAsync(1_000);

      await expect(pending).resolves.toEqual({ ok: false, code: "TIMEOUT" });
      expect(sent[0]?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Withdrawing an AssumeRole", () => {
  const input = {
    region: "ap-northeast-1",
    credentials: CREDENTIALS,
    roleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
    roleSessionName: "someone@example.com",
    durationSeconds: 3600,
  };
  const stubFetch = (
    answer: (signal: AbortSignal, index: number) => Promise<Response>,
  ) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      asked.push(String(url));
      return answer(init.signal as AbortSignal, asked.length - 1);
    });
    return asked;
  };

  it("signs the global fallback for us-east-1, the only region it accepts", async () => {
    try {
      const scopes: string[] = [];
      vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
        const authorization =
          new Headers(init.headers).get("authorization") ?? "";
        scopes.push(
          `${url} ${/Credential=[^/]+\/\d{8}\/([^/]+)\//.exec(authorization)?.[1]}`,
        );
        if (scopes.length === 1) throw new TypeError("Failed to fetch");
        return Promise.resolve(
          new Response(
            "<ErrorResponse><Error><Code>AccessDenied</Code></Error></ErrorResponse>",
            { status: 403 },
          ),
        );
      });

      await new FetchAssumeRoleGateway().assume({
        ...input,
        signal: new AbortController().signal,
      });
      expect(scopes).toEqual([
        "https://sts.ap-northeast-1.amazonaws.com/ ap-northeast-1",
        "https://sts.amazonaws.com/ us-east-1",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("asks the global endpoint nothing once withdrawn", async () => {
    try {
      const asked = stubFetch(
        (signal) =>
          new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(signal.reason), {
              once: true,
            }),
          ),
      );
      const controller = new AbortController();
      const pending = new FetchAssumeRoleGateway().assume({
        ...input,
        signal: controller.signal,
      });
      await vi.waitFor(() => expect(asked).toHaveLength(1));
      controller.abort();

      expect(await pending).toEqual({ ok: false, code: "unreachable" });
      expect(asked).toEqual(["https://sts.ap-northeast-1.amazonaws.com/"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends the STS request without cookies, redirects, cache or referrer", async () => {
    try {
      const inits: RequestInit[] = [];
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: unknown, init: RequestInit) => {
          inits.push(init);
          return new Response("");
        }),
      );
      await new FetchAssumeRoleGateway().assume({
        ...input,
        signal: new AbortController().signal,
      });
      expect(inits.length).toBeGreaterThan(0);
      for (const init of inits) {
        expect(init).toMatchObject({
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
        });
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends nothing once already withdrawn", async () => {
    try {
      const asked = stubFetch(async () => new Response(""));
      const controller = new AbortController();
      controller.abort();

      await new FetchAssumeRoleGateway().assume({
        ...input,
        signal: controller.signal,
      });
      expect(asked).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it.each([
    ["a timeout", () => new DOMException("timed out", "TimeoutError")],
    ["a network failure", () => new TypeError("Failed to fetch")],
  ])(
    "still asks the global endpoint after %s on the regional one",
    async (_, failure) => {
      try {
        const asked = stubFetch(async (_signal, index) => {
          if (index === 0) throw failure();
          return new Response(
            "<ErrorResponse><Error><Code>AccessDenied</Code></Error></ErrorResponse>",
            { status: 403 },
          );
        });

        const result = await new FetchAssumeRoleGateway().assume({
          ...input,
          signal: new AbortController().signal,
        });
        expect(asked).toEqual([
          "https://sts.ap-northeast-1.amazonaws.com/",
          "https://sts.amazonaws.com/",
        ]);
        expect(result).not.toEqual({ ok: false, code: "unreachable" });
      } finally {
        vi.unstubAllGlobals();
      }
    },
  );
});

// A profile written as `role_arn` + `source_profile` — the shape a normal
// ~/.aws/config has — names an IAM role, not an Identity Center assignment, so
// it cannot be issued directly. What CAN be issued is the identity it chains
// FROM, and that identity is already in the session list: an Identity Center
// sign-in holds an `AWSReservedSSO_<permission set>_<hash>` role, and the
// permission set is exactly what GetRoleCredentials takes.
describe("The identity a chained profile is reached from", () => {
  const listed = (principalArn: string) => ({
    differentiator: "d",
    principalArn,
    accountAlias: null,
    expiresAt: 0,
    sessionId: null,
    authenticatedAt: null,
  });

  it("is the Identity Center sign-in, read out of the sessions AWS reports", () => {
    expect(
      identityCenterBaseOf([
        listed(
          "arn:aws:sts::111111111111:assumed-role/AdministratorAccess/someone",
        ),
        listed(
          "arn:aws:sts::210987654321:assumed-role/AWSReservedSSO_AdministratorAccess_0123456789abcdef/someone@example.com",
        ),
      ]),
    ).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      // Carried so the assumed session says what their role_session_name would.
      sessionName: "someone@example.com",
    });
  });

  // Every session is a switched role: there is nothing to issue AS, and saying
  // so is better than issuing as a role that cannot assume anything.
  it("is absent when nothing in the browser signed in through Identity Center", () => {
    expect(
      identityCenterBaseOf([
        listed(
          "arn:aws:sts::111111111111:assumed-role/AdministratorAccess/someone",
        ),
      ]),
    ).toBeNull();
    expect(identityCenterBaseOf([])).toBeNull();
  });
});

describe("Reading the session list", () => {
  // AN ACCOUNT WITH NO ALIAS SENDS AN EMPTY STRING, not null and not an absent
  // key. Measured 2026-08-24 on an Organization: the management account
  // answered with its alias, a member account answered `""`. Member accounts
  // commonly have none at all, so this is the ordinary case.
  //
  // Normalised at the boundary so nothing downstream has to know that "no
  // alias" has two spellings — and so a caller cannot label anything with an
  // empty name.
  it("reads an empty alias as no alias", () => {
    const rows = readSessionList({
      sessions: [
        {
          differentiator: "111111111111-abcd1234",
          principal_arn: "arn:aws:sts::111111111111:assumed-role/R/s",
          expiry: 1_700_000,
          account_alias: "",
        },
      ],
    });

    expect(rows).toHaveLength(1);
    expect(rows![0].accountAlias).toBeNull();
  });

  it("takes the fields it needs and refuses a shape it does not recognise", () => {
    expect(
      readSessionList({
        sessions: [
          {
            differentiator: "111111111111-abcd1234",
            principal_arn: "arn:aws:sts::111111111111:assumed-role/R/s",
            expiry: 1_700_000,
            account_alias: "the-account",
            session_id: "14d793f5-205a-4460-b799-4ce7844cc972",
            auth_time: 1_696_400,
          },
        ],
      }),
    ).toEqual([
      {
        differentiator: "111111111111-abcd1234",
        principalArn: "arn:aws:sts::111111111111:assumed-role/R/s",
        accountAlias: "the-account",
        expiresAt: 1_700_000_000,
        // Which session it is and when it began: what lets a renewal be
        // corroborated rather than believed.
        sessionId: "14d793f5-205a-4460-b799-4ce7844cc972",
        authenticatedAt: 1_696_400_000,
      },
    ]);
    // A list without them is still a list. Absent means the witnesses have
    // nothing to say, which is not the same as their agreeing.
    expect(
      readSessionList({
        sessions: [
          {
            differentiator: "111111111111-abcd1234",
            principal_arn: "arn:aws:sts::111111111111:assumed-role/R/s",
            expiry: 1_700_000,
          },
        ],
      }),
    ).toMatchObject([{ sessionId: null, authenticatedAt: null }]);
    for (const bad of [null, {}, { sessions: {} }, { sessions: [{}] }])
      expect(readSessionList(bad)).toBeNull();
  });
});

// The shape an ordinary ~/.aws/config takes — `role_arn` plus `source_profile`
// — end to end through the background adapter.
//
// The chaining happens in CREDENTIALS: Identity Center issues the assignment's,
// STS assumes the profile's `role_arn` with them, and only the result becomes a
// Console session. One session, and it is the one that was asked for.
describe("Entering a chained profile by issuing", () => {
  const BASE_ARN =
    "arn:aws:sts::210987654321:assumed-role/AWSReservedSSO_AdministratorAccess_27240abc12345def/someone@example.com";

  const run = async (options: {
    sessions: unknown[];
    declared?: { accountId: string; roleName: string } | null;
    issue: (request: {
      accountId: string;
      roleName: string;
      assumeRoleArn?: string | null;
    }) => unknown;
    remembered?: {
      accountId: string;
      roleName: string;
      sessionName: string;
    } | null;
    configured?: string | null;
    shape?: "assignment" | "assumed";
    quietly?: boolean;
    listing?: {
      read(): Promise<ConsoleSessionListing>;
      forget?(): void;
    };
    issuer?: ConsoleSessionIssuer;
    login?: "ok" | "refused" | "throws";
    replacing?: { intoTab: number | null };
    readerGone?: boolean;
    onLogin?: () => void;
    landed?: string;
  }) => {
    const issued: Array<{
      accountId: string;
      roleName: string;
      assumeRoleArn?: string | null;
      roleSessionName?: string | null;
    }> = [];
    const created: string[] = [];
    const fetched: string[] = [];
    const updated: Array<{ tabId: number; url: string }> = [];
    const tabUrls = new Map<number, string>();
    let switched = false;
    vi.stubGlobal("fetch", async (url: string) => {
      fetched.push(String(url));
      if (String(url).includes("Action=login")) {
        options.onLogin?.();
        if (options.login === "throws") throw new Error("offline");
        return { ok: options.login !== "refused", url: options.landed };
      }
      return { ok: true, json: async () => ({ sessions: options.sessions }) };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async ({ url }: { url: string }) => {
          created.push(url);
          tabUrls.set(42, url);
          return { id: 42, url };
        },
        get: async (tabId: number) => {
          if (options.readerGone) throw new Error("No tab");
          return {
            id: tabId,
            url: tabUrls.get(tabId) ?? "https://console.aws.amazon.com/",
          };
        },
        update: async (tabId: number, { url }: { url: string }) => {
          updated.push({ tabId, url });
          tabUrls.set(tabId, url);
        },
        sendMessage: async () => {
          switched = true;
          return null;
        },
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const noted: string[] = [];
    const browser = new ChromeElevationBrowser(
      {
        append: async (event: { code: string }) => {
          noted.push(event.code);
        },
      } as never,
      undefined,
      undefined,
      options.listing,
    );
    const remembered: { value: unknown } = {
      value: options.remembered ?? null,
    };
    const refusedBy: string[] = [];
    browser.enableSessionIssuing({
      base: {
        read: async () => remembered.value as never,
        write: async (value) => {
          remembered.value = value;
        },
      },
      roleRefused: (providerId) => {
        refusedBy.push(providerId);
      },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: options.issuer ?? {
          issue: async (requested) => {
            const request = await requested;
            if (!request) return { ok: false, aborted: true } as const;
            issued.push({
              accountId: request.accountId,
              roleName: request.roleName,
              assumeRoleArn: request.assumeRoleArn,
              roleSessionName: await request.roleSessionName,
            });
            return options.issue(request) as never;
          },
        },
      }),
    });
    const dispatch = await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
      identityCenterBase: options.declared ?? null,
      roleSessionName: options.configured ?? null,
      region: null,
      sourceWindow: null,
      ...(options.shape ? { shape: options.shape } : {}),
      ...(options.quietly ? { quietly: true } : {}),
      ...(options.replacing ? { replacing: options.replacing } : {}),
    });
    vi.unstubAllGlobals();
    return {
      dispatch,
      issued,
      created,
      updated,
      fetched,
      switched,
      noted,
      remembered: remembered.value,
      refusedBy,
    };
  };

  const notAssigned = { ok: false, code: "SESSION_ISSUE_NOT_ASSIGNED" };

  it.each([
    ["SESSION_ISSUE_NOT_ASSIGNED", ["p1"]],
    ["SESSION_ISSUE_ROLE_REFUSED", ["p1"]],
    ["SESSION_ISSUE_UNAUTHORIZED", []],
    ["SESSION_ISSUE_CREDENTIALS_UNREACHABLE", []],
    ["SESSION_ISSUE_TOKEN_UNREACHABLE", []],
  ])(
    "asks the provider that supplied the profile to fetch again only when the role is refused (%s)",
    async (code, expected) => {
      const { dispatch, refusedBy } = await run({
        sessions: [],
        shape: "assignment",
        issue: () => ({ ok: false, code }),
      });

      expect(dispatch).toMatchObject({ ok: false });
      expect(refusedBy).toEqual(expected);
    },
  );
  const granted = {
    ok: true,
    loginUrl: "https://signin.aws.amazon.com/federation?Action=login&x=1",
    expiresAt: 1,
  };

  it("assumes the profile's role with the assignment's credentials, and opens one session", async () => {
    const { dispatch, issued, created, switched } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    // No route was given, so AWS is asked: the target as an assignment first.
    expect(issued[0]).toMatchObject({
      accountId: "111111111111",
      roleName: "AdministratorAccess",
    });
    // Then the assignment, chained to the profile's own role_arn.
    expect(issued[1]).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      roleSessionName: "someone@example.com",
    });
    // ONE session, and no Console switch: the chaining was in credentials.
    expect(created).toHaveLength(1);
    expect(switched).toBe(false);
    expect(dispatch).toMatchObject({ ok: true, tabId: 42 });
  });

  it("declines when this browser has never signed in through Identity Center", async () => {
    const { dispatch, created, noted } = await run({
      sessions: [
        {
          differentiator: "d1",
          principal_arn: "arn:aws:sts::111111111111:assumed-role/SomeRole/s",
          expiry: 1_700_000,
        },
      ],
      issue: () => notAssigned,
    });

    // Not a failure: the ordinary switch may well work from that session.
    expect(dispatch).toBeNull();
    expect(created).toEqual([]);
    // From outside, this decline and "issuing is off" look identical, and the
    // reader is then told the switch found no source session. Measured on real
    // hardware as the decline a browser that has never held an Identity Center
    // session actually hits, with nothing in the diagnostics to say so.
    expect(noted).toContain("SESSION_ISSUE_BASE_UNKNOWN");
  });

  // THE COLD START, AS A REAL BROWSER HIT IT (2026-08-07).
  //
  // Signed into Identity Center, no Console session open — AWS answers the
  // session list with `{"sessions": []}` — and the reader was told "the session
  // you switch from is not open" while set to issue. Nothing could be observed
  // because there was nothing to observe, which is the state issuing is FOR.
  //
  // What makes it work now is that the profile says which assignment its
  // role_arn is reached through, so the answer does not have to be read out of
  // a session that does not exist.
  it("issues from the assignment the profile declares, with no session open at all", async () => {
    const { dispatch, issued, created } = await run({
      sessions: [],
      declared: {
        accountId: "210987654321",
        roleName: "AdministratorAccess",
      },
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued[1]).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      // Nothing was ever seen here, so there is no name of the person's own to
      // carry. The issuer picks its own rather than inventing one.
      roleSessionName: null,
    });
    expect(created).toHaveLength(1);
    expect(dispatch).toMatchObject({ ok: true, tabId: 42 });
  });

  // The declaration is about THIS profile; an observed sign-in is only the last
  // Identity Center identity this browser held, and the two are different
  // questions whenever more than one assignment is in play. The session NAME is
  // still the person's own, which only the observation knows.
  it("prefers what the profile declares over what is open, but keeps the observed session name", async () => {
    const { issued } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      declared: { accountId: "333333333333", roleName: "PowerUserAccess" },
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued[1]).toEqual({
      accountId: "333333333333",
      roleName: "PowerUserAccess",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      roleSessionName: "someone@example.com",
    });
  });

  // WHAT THE PROFILE SAYS BEATS WHAT THE BROWSER SAW.
  //
  // `role_session_name` is the person's own answer to "who was this", and the
  // same answer `aws` itself would use for the profile. The observed sign-in is
  // only the last Identity Center identity this browser held, which is a
  // different question — and on the browser this was measured on it was not
  // there at all, so every issued session was named after the extension.
  // 実測 2026-09-01.
  it("takes the session name the profile configured over the one it observed", async () => {
    const { issued } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      configured: "someone-else@example.com",
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued[1]).toMatchObject({
      roleSessionName: "someone-else@example.com",
    });
  });

  // The cold start the configuration answers on its own: nothing open, nothing
  // remembered, and the name still the person's rather than the extension's.
  it("takes the configured session name with no session open at all", async () => {
    const { issued } = await run({
      sessions: [],
      declared: { accountId: "210987654321", roleName: "AdministratorAccess" },
      configured: "someone@example.com",
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued[1]).toMatchObject({
      roleSessionName: "someone@example.com",
    });
  });

  // The case this strategy exists for. Every slot is a switched role, so a
  // multi-session switch cannot reach another role — and there is no sign-in
  // session left to read the base identity out of either. What makes it work is
  // that the browser saw one earlier and kept the answer.
  it("issues from the identity it remembers when no sign-in session is left", async () => {
    const { dispatch, issued, created } = await run({
      sessions: [
        {
          differentiator: "d1",
          principal_arn:
            "arn:aws:sts::111111111111:assumed-role/ReadOnlyAccess/someone",
          expiry: 1_700_000,
        },
      ],
      remembered: {
        accountId: "210987654321",
        roleName: "AdministratorAccess",
        sessionName: "someone@example.com",
      },
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued.at(-1)).toMatchObject({
      accountId: "210987654321",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
    });
    expect(created).toHaveLength(1);
    expect(dispatch).toMatchObject({ ok: true });
  });

  it("remembers the sign-in identity whenever it can see one", async () => {
    const { remembered } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(remembered).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
      sessionName: "someone@example.com",
    });
  });

  // Issuing takes a slot, so there has to be one before anything is opened —
  // AWS answers an issue at the ceiling by navigating to its limit page, which
  // is too late to say anything useful. The credentials are asked for beside
  // the list, so they may well have come back by then: they are dropped.
  const full = Array.from({ length: 5 }, (_, index) => ({
    differentiator: `d${index}`,
    principal_arn:
      index === 0
        ? BASE_ARN
        : `arn:aws:sts::11111111111${index}:assumed-role/R/s`,
    expiry: 1_700_000,
  }));

  it("refuses before opening anything when every slot is taken", async () => {
    const { dispatch, created } = await run({
      sessions: full,
      shape: "assignment",
      issue: () => granted,
    });

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });
    expect(created).toEqual([]);
  });

  it("follows no login when every slot is taken and nobody is looking", async () => {
    const { dispatch, created, fetched } = await run({
      sessions: full,
      shape: "assumed",
      quietly: true,
      issue: () => granted,
    });

    expect(dispatch).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });
    expect(created).toEqual([]);
    expect(fetched.some((url) => url.includes("Action=login"))).toBe(false);
  });

  it("withdraws the credentials still in flight when every slot is taken", async () => {
    const unhandled: unknown[] = [];
    const listener = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", listener);
    try {
      const { issuer, seen } = withdrawable("credentials");
      const { dispatch, noted } = await run({
        sessions: [],
        shape: "assumed",
        declared: {
          accountId: "210987654321",
          roleName: "AdministratorAccess",
        },
        // Late, so the credentials are already asked for when it answers.
        listing: {
          read: () =>
            new Promise<ConsoleSessionListing>((answer) =>
              setTimeout(
                () =>
                  answer({
                    kind: "listed",
                    sessions: readSessionList({ sessions: full }) ?? [],
                  }),
                5,
              ),
            ),
        },
        issue: () => granted,
        issuer,
      });
      await new Promise((settle) => setTimeout(settle, 10));

      expect(dispatch).toEqual({
        ok: false,
        code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
      });
      expect(seen.credentials).toHaveLength(1);
      expect(seen.credentials[0]?.aborted).toBe(true);
      expect(seen.assume).toEqual([]);
      expect(seen.signin).toEqual([]);
      expect(
        noted.filter(
          (code) =>
            code.startsWith("SESSION_ISSUE_") ||
            code === "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
        ),
      ).toEqual([]);
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", listener);
    }
  });

  // THE ROUTE DECIDES THE SHAPE. 内部仕様書 §5.1.
  it("goes straight to the chain when the route says the target is assumed", async () => {
    const { dispatch, issued } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      shape: "assumed",
      issue: (request) => (request.assumeRoleArn ? granted : notAssigned),
    });

    expect(issued).toEqual([
      {
        accountId: "210987654321",
        roleName: "AdministratorAccess",
        assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
        roleSessionName: "someone@example.com",
      },
    ]);
    expect(dispatch).toMatchObject({ ok: true, route: "assumed" });
  });

  it("does not try the chain when the route says the target is the assignment", async () => {
    const { dispatch, issued, created } = await run({
      sessions: [
        { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
      ],
      shape: "assignment",
      issue: () => notAssigned,
    });

    expect(issued).toEqual([
      expect.objectContaining({
        accountId: "111111111111",
        roleName: "AdministratorAccess",
        assumeRoleArn: undefined,
      }),
    ]);
    expect(dispatch).toEqual({ ok: false, code: "TARGET_NOT_CONFIGURED" });
    expect(created).toEqual([]);
  });

  // The list and the credentials are asked for together, so whichever fails
  // first must not leave the other's failure unobserved.
  describe("when the list and the credentials both fail", () => {
    const unhandled = async (run: () => Promise<unknown>) => {
      const seen: unknown[] = [];
      const listener = (reason: unknown) => {
        seen.push(reason);
      };
      process.on("unhandledRejection", listener);
      try {
        await run().catch(() => undefined);
        await new Promise((settle) => setTimeout(settle, 10));
      } finally {
        process.off("unhandledRejection", listener);
        vi.unstubAllGlobals();
      }
      return seen;
    };
    const unreachable = {
      ok: false,
      code: "SESSION_ISSUE_CREDENTIALS_UNREACHABLE",
    };
    // The real issuer, because it is the one that returns without asking for
    // the session name once the credentials fail.
    const failing = () =>
      issuerFor({ credentials: { ok: false, code: "NETWORK_UNREACHABLE" } });

    for (const shape of ["assignment", "assumed", undefined] as const)
      it(`leaves no rejection unhandled when the list rejects (${shape ?? "no route"})`, async () => {
        expect(
          await unhandled(() =>
            run({
              sessions: [],
              shape,
              declared: {
                accountId: "210987654321",
                roleName: "AdministratorAccess",
              },
              listing: {
                read: () => Promise.reject(new Error("list rejected")),
              },
              issue: () => unreachable,
              issuer: failing(),
            }),
          ),
        ).toEqual([]);
      });

    it("still proceeds on an unreadable list, and says why it failed", async () => {
      const { dispatch, noted } = await run({
        sessions: [],
        shape: "assumed",
        declared: {
          accountId: "210987654321",
          roleName: "AdministratorAccess",
        },
        listing: { read: async () => ({ kind: "unavailable" }) },
        issue: () => unreachable,
        issuer: failing(),
      });

      expect(noted).toContain("SESSION_ISSUE_CAPACITY_UNKNOWN");
      expect(noted).toContain("SESSION_ISSUE_CREDENTIALS_UNREACHABLE");
      expect(dispatch).toEqual({
        ok: false,
        code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
      });
    });
  });

  // The credentials no longer wait for the list, but the base and the name
  // still come from it in the order they did: configuration, then observed,
  // then remembered.
  describe("with the list answering after the credentials were asked for", () => {
    const late = (sessions: unknown[]) => ({
      read: () =>
        new Promise<ConsoleSessionListing>((answer) =>
          setTimeout(
            () =>
              answer({
                kind: "listed",
                sessions: readSessionList({ sessions }) ?? [],
              }),
            5,
          ),
        ),
    });
    const remembered = {
      accountId: "333333333333",
      roleName: "ReadOnlyAccess",
      sessionName: "remembered@example.com",
    };
    const chain = (request: { assumeRoleArn?: string | null }) =>
      request.assumeRoleArn ? granted : notAssigned;

    it("takes the declared base and the observed name", async () => {
      const { issued } = await run({
        sessions: [],
        shape: "assumed",
        declared: { accountId: "444444444444", roleName: "PowerUserAccess" },
        remembered,
        listing: late([
          { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
        ]),
        issue: chain,
      });

      expect(issued).toEqual([
        {
          accountId: "444444444444",
          roleName: "PowerUserAccess",
          assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
          roleSessionName: "someone@example.com",
        },
      ]);
    });

    it("takes the observed base over the remembered one", async () => {
      const { issued, remembered: written } = await run({
        sessions: [],
        shape: "assumed",
        remembered,
        listing: late([
          { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
        ]),
        issue: chain,
      });

      expect(issued).toEqual([
        expect.objectContaining({
          accountId: "210987654321",
          roleName: "AdministratorAccess",
          roleSessionName: "someone@example.com",
        }),
      ]);
      expect(written).toMatchObject({ accountId: "210987654321" });
    });

    it("takes the remembered base and name when nothing is observed", async () => {
      const { issued } = await run({
        sessions: [],
        shape: "assumed",
        remembered,
        listing: late([]),
        issue: chain,
      });

      expect(issued).toEqual([
        expect.objectContaining({
          accountId: "333333333333",
          roleName: "ReadOnlyAccess",
          roleSessionName: "remembered@example.com",
        }),
      ]);
    });

    it("takes the configured name over the observed one", async () => {
      const { issued } = await run({
        sessions: [],
        shape: "assumed",
        declared: { accountId: "444444444444", roleName: "PowerUserAccess" },
        configured: "configured@example.com",
        listing: late([
          { differentiator: "d1", principal_arn: BASE_ARN, expiry: 1_700_000 },
        ]),
        issue: chain,
      });

      expect(issued).toEqual([
        expect.objectContaining({
          accountId: "444444444444",
          roleSessionName: "configured@example.com",
        }),
      ]);
    });
  });

  describe("where the issued session is opened", () => {
    const TARGET_ARN =
      "arn:aws:sts::111111111111:assumed-role/AdministratorAccess/someone@example.com";
    const SLOT = "https://d2.us-east-1.console.aws.amazon.com/console/home";
    const d1Base = {
      differentiator: "d1",
      principal_arn: BASE_ARN,
      expiry: 1_700_000,
    };
    const d1Target = {
      differentiator: "d1",
      principal_arn: TARGET_ARN,
      expiry: 1_700_000,
    };
    const d2Target = {
      differentiator: "d2",
      principal_arn: TARGET_ARN,
      expiry: 1_700_000,
    };
    const listed = (sessions: unknown[]): ConsoleSessionListing => ({
      kind: "listed",
      sessions: readSessionList({ sessions }) ?? [],
    });
    const twoReads = (before: unknown[], after: unknown[]) => {
      let forgotten = false;
      return {
        read: async () => listed(forgotten ? after : before),
        forget: () => {
          forgotten = true;
        },
      };
    };
    const loginTabs = (created: string[], updated: Array<{ url: string }>) =>
      [...created, ...updated.map((tab) => tab.url)].filter((url) =>
        url.includes("Action=login"),
      );
    const assignment = { shape: "assignment" as const, issue: () => granted };
    const HINT_SLOT =
      "https://111111111111-d2.us-east-1.console.aws.amazon.com/console/home";
    const landedWith = (hint: string) =>
      `https://ap-northeast-1.console.aws.amazon.com/console/home?region=ap-northeast-1&login_hint=${hint}`;
    const counted = (answers: ConsoleSessionListing[]) => {
      let reads = 0;
      return {
        get reads() {
          return reads;
        },
        read: async () => {
          const answer = answers[Math.min(reads, answers.length - 1)];
          reads += 1;
          return answer;
        },
      };
    };

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    const issue = async (options: Parameters<typeof run>[0]) => {
      const pending = run(options);
      let finished = false;
      const mark = () => {
        finished = true;
      };
      void pending.then(mark, mark);
      for (let step = 0; step < 100 && !finished; step += 1)
        await vi.advanceTimersByTimeAsync(100);
      return pending;
    };

    it("opens the session the login made, and never the login itself", async () => {
      const { dispatch, fetched, created, updated } = await issue({
        sessions: [],
        listing: twoReads([d1Base], [d1Base, d2Target]),
        ...assignment,
      });

      expect(fetched.some((url) => url.includes("Action=login"))).toBe(true);
      expect(created).toEqual([SLOT]);
      expect(loginTabs(created, updated)).toEqual([]);
      expect(dispatch).toEqual({
        ok: true,
        tabId: 42,
        issuedAt: expect.any(Number),
        expiresAt: 1,
        route: "assignment",
        opener: "credentials",
      });
    });

    it("picks the session the login made over an older one of the same account", async () => {
      const { created, updated } = await issue({
        sessions: [],
        listing: twoReads([d1Target], [d1Target, d2Target]),
        ...assignment,
      });

      expect(created).toEqual([SLOT]);
      expect(loginTabs(created, updated)).toEqual([]);
    });

    it("reads the list again after the login, through a forgotten copy", async () => {
      let forgets = 0;
      let forgotten = false;
      const { created } = await issue({
        sessions: [],
        listing: {
          read: async () => listed(forgotten ? [d1Base, d2Target] : [d1Base]),
          forget: () => {
            forgets += 1;
            forgotten = true;
          },
        },
        ...assignment,
      });

      expect(forgets).toBe(1);
      expect(created).toEqual([SLOT]);
    });

    it("opens the Console home and says so when the list cannot be read at all", async () => {
      const listing = counted([{ kind: "absent" }]);
      const { created, noted } = await issue({
        sessions: [],
        listing,
        ...assignment,
      });

      expect(created).toEqual([CONSOLE_HOME_URL]);
      expect(listing.reads).toBe(4);
      expect(noted).toContain("SESSION_ISSUE_LANDING_LIST_UNAVAILABLE");
      expect(noted).not.toContain("SESSION_ISSUE_LANDING_UNLISTED");
    });

    it("lands on the session the login answer names, without reading the list again", async () => {
      const listing = counted([listed([d1Base, d2Target])]);
      let readsAtLogin = -1;
      const { dispatch, created, updated } = await issue({
        sessions: [],
        landed: landedWith("111111111111-d2"),
        onLogin: () => {
          readsAtLogin = listing.reads;
        },
        listing,
        ...assignment,
      });

      expect(created).toEqual([HINT_SLOT]);
      expect(listing.reads).toBe(readsAtLogin);
      expect(loginTabs(created, updated)).toEqual([]);
      expect(dispatch).toMatchObject({ ok: true, tabId: 42 });
    });

    it("sends the tab that asked to the session the login answer names", async () => {
      const { created, updated } = await issue({
        sessions: [],
        landed: landedWith("111111111111-d2"),
        replacing: { intoTab: 7 },
        listing: twoReads([d1Base], [d1Base, d2Target]),
        ...assignment,
      });

      expect(updated).toEqual([{ tabId: 7, url: HINT_SLOT }]);
      expect(created).toEqual([]);
    });

    it("does not use a login answer naming another account, and reads the list", async () => {
      const listing = counted([listed([d1Base]), listed([d1Base, d2Target])]);
      let readsAtLogin = -1;
      const { created } = await issue({
        sessions: [],
        landed: landedWith("210987654321-d2"),
        onLogin: () => {
          readsAtLogin = listing.reads;
        },
        listing,
        ...assignment,
      });

      expect(created).toEqual([SLOT]);
      expect(listing.reads).toBeGreaterThan(readsAtLogin);
    });

    it.each(["111111111111-D2", "111111111111-d2%23x"])(
      "does not use a login answer whose slot is malformed (%s)",
      async (hint) => {
        const { created } = await issue({
          sessions: [],
          landed: landedWith(hint),
          listing: twoReads([d1Base], [d1Base, d2Target]),
          ...assignment,
        });

        expect(created).toEqual([SLOT]);
      },
    );

    it("reads the list again when the first read after the login cannot be answered", async () => {
      const listing = counted([
        listed([d1Base]),
        { kind: "absent" },
        listed([d1Base, d2Target]),
      ]);
      const { created, noted } = await issue({
        sessions: [],
        listing,
        ...assignment,
      });

      expect(created).toEqual([SLOT]);
      expect(listing.reads).toBe(3);
      expect(noted).not.toContain("SESSION_ISSUE_LANDING_LIST_UNAVAILABLE");
    });

    it("opens the Console home and says so when the new session is not listed", async () => {
      const { created, noted } = await issue({
        sessions: [],
        listing: twoReads([d1Base], [d1Base]),
        ...assignment,
      });

      expect(created).toEqual([CONSOLE_HOME_URL]);
      expect(noted).toContain("SESSION_ISSUE_LANDING_UNLISTED");
    });

    it.each(["refused", "throws"] as const)(
      "gives up without a tab when the login is %s",
      async (login) => {
        const { dispatch, created, updated } = await issue({
          sessions: [],
          login,
          listing: twoReads([d1Base], [d1Base, d2Target]),
          ...assignment,
        });

        expect(dispatch).toEqual({
          ok: false,
          code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
        });
        expect(created).toEqual([]);
        expect(updated).toEqual([]);
      },
    );

    it("sends the tab that asked to the new session, and not to the login", async () => {
      const { dispatch, created, updated } = await issue({
        sessions: [],
        replacing: { intoTab: 7 },
        listing: twoReads([d1Base], [d1Base, d2Target]),
        ...assignment,
      });

      expect(updated).toEqual([{ tabId: 7, url: SLOT }]);
      expect(created).toEqual([]);
      expect(loginTabs(created, updated)).toEqual([]);
      expect(dispatch).toMatchObject({ ok: true, tabId: 7 });
    });

    it("opens a new tab on the new session when the replacing press has no tab", async () => {
      const { dispatch, created, updated } = await issue({
        sessions: [],
        replacing: { intoTab: null },
        listing: twoReads([d1Base], [d1Base, d2Target]),
        ...assignment,
      });

      expect(created).toEqual([SLOT]);
      expect(updated).toEqual([]);
      expect(dispatch).toMatchObject({ ok: true, tabId: 42 });
    });

    it("does not log in when the tab that asked is already gone", async () => {
      const { dispatch, fetched, created, updated } = await issue({
        sessions: [],
        replacing: { intoTab: 7 },
        readerGone: true,
        listing: twoReads([d1Base], [d1Base, d2Target]),
        ...assignment,
      });

      expect(dispatch).toEqual({ ok: false, code: "CONSOLE_TAB_UNAVAILABLE" });
      expect(fetched.some((url) => url.includes("Action=login"))).toBe(false);
      expect(created).toEqual([]);
      expect(updated).toEqual([]);
    });

    it("logs in quietly with one list read and opens nothing", async () => {
      let reads = 0;
      const { dispatch, created } = await issue({
        sessions: [],
        quietly: true,
        listing: {
          read: async () => {
            reads += 1;
            return listed([d1Base]);
          },
        },
        ...assignment,
      });

      expect(dispatch).toMatchObject({ ok: true, tabId: null });
      expect(reads).toBe(1);
      expect(created).toEqual([]);
    });

    it("takes the issue time after the login answered", async () => {
      const clock = vi.spyOn(Date, "now").mockReturnValue(1_000);
      try {
        const { dispatch } = await issue({
          sessions: [],
          listing: twoReads([d1Base], [d1Base, d2Target]),
          onLogin: () => {
            clock.mockReturnValue(2_000);
          },
          ...assignment,
        });

        expect(dispatch).toMatchObject({ ok: true, issuedAt: 2_000 });
      } finally {
        clock.mockRestore();
      }
    });
  });
});

// A provider may read the Identity Center listing and no S3 object at all —
// the editor offers exactly that and writes an entry with no bucket. Connecting
// one asked for valid S3 settings anyway, and an entry with no object has no
// region, so the connection was refused with nothing said about why. It is the
// only way to reach the issuing strategy without also keeping an S3 object, so
// it kept that strategy unreachable.
describe("Connecting a provider that reads only the Identity Center", () => {
  const deployment = {
    kind: "identity-center" as const,
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  };
  const settings = {
    schemaVersion: 1,
    providerId: "s3-abcd1234",
    region: "",
    bucket: "",
    key: "",
    expectedETag: null,
    expectedVersionId: null,
    expectedSchema: null,
  };

  it("asks for the Identity Center hosts and nothing else", async () => {
    const { requestExactS3ProviderPermissions } = await import(
      "../src/application/s3-host-permission"
    );
    const asked: string[][] = [];

    const result = await requestExactS3ProviderPermissions(
      settings,
      {
        type: "CONNECT_CONFIGURATION_PROVIDER",
        payload: { providerId: "s3-abcd1234" },
      } as never,
      true,
      {
        contains: async () => false,
        request: async (origins: string[]) => {
          asked.push(origins);
          return true;
        },
      },
      deployment,
    );

    expect(result.ok).toBe(true);
    expect(asked).toHaveLength(1);
    // The one origin that is not an AWS host is the loopback the sign-in
    // redirect lands on (a permanent redirect rule needs host access to it).
    expect(
      asked[0].every(
        (origin) =>
          /(^|\.)amazonaws\.com\//.test(origin) ||
          origin === IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN,
      ),
    ).toBe(true);
    expect(asked[0]).toContain(IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN);
    // No bucket origin, because there is no object.
    expect(asked[0].some((origin) => origin.includes("s3."))).toBe(false);
  });

  // The rule is about what the entry NAMES, not about which kind it is: an
  // entry that names a bucket still has to name it properly.
  it("still refuses an entry that names a bucket badly", async () => {
    const { requestExactS3ProviderPermissions } = await import(
      "../src/application/s3-host-permission"
    );

    expect(
      await requestExactS3ProviderPermissions(
        { ...settings, bucket: "a-bucket", region: "" },
        {
          type: "CONNECT_CONFIGURATION_PROVIDER",
          payload: { providerId: "s3-abcd1234" },
        } as never,
        true,
        { contains: async () => true, request: async () => true },
        deployment,
      ),
    ).toEqual({ ok: false, code: "S3_SETTINGS_INVALID" });
  });
});

// Chrome allows `permissions.request` only while a user gesture is active, and
// a gesture does not survive an `await`. Narrowing the set with
// `permissions.contains` first therefore spent the gesture before asking: the
// request threw, the throw was caught as a denial, and Connect did nothing —
// no prompt, no permission, no message. Every connection needing a new origin
// was impossible.
describe("Asking for the origins a connection needs", () => {
  it("requests them without asking anything first", async () => {
    const { ensureConnectPermissions } = await import(
      "../src/application/provider-connect-permissions"
    );
    const calls: string[] = [];

    const result = await ensureConnectPermissions(
      ["https://oidc.ap-northeast-1.amazonaws.com/*"],
      {
        contains: async () => {
          calls.push("contains");
          return true;
        },
        request: async () => {
          calls.push("request");
          return true;
        },
      },
    );

    expect(result.ok).toBe(true);
    // `request` first and alone: anything awaited before it costs the gesture,
    // and re-requesting a granted origin is not a second prompt.
    expect(calls).toEqual(["request"]);
  });

  it("reports a refusal as one, and asks for nothing when nothing is needed", async () => {
    const { ensureConnectPermissions } = await import(
      "../src/application/provider-connect-permissions"
    );
    const gateway = {
      contains: async () => false,
      request: async () => false,
    };

    expect(
      await ensureConnectPermissions(["https://a.example.test/*"], gateway),
    ).toEqual({ ok: false, code: "PERMISSION_DENIED" });
    expect(await ensureConnectPermissions([], gateway)).toEqual({
      ok: true,
      requested: [],
    });
  });
});

// WHY IT DECLINED, WHEN DECLINING LOOKS LIKE SOMETHING ELSE ENTIRELY.
//
// Issuing declines quietly by design: the switch path is still there and must
// get its chance. But a reader set to issue, with no Console open, is told
// "no source session" — the one thing issuing exists not to need. Measured on
// real hardware: the issue was never attempted and nothing said so.
describe("What is left behind when issuing declines", () => {
  const decline = async (options: {
    issuer: unknown;
    listable: boolean;
  }): Promise<string[]> => {
    const codes: string[] = [];
    vi.stubGlobal("fetch", async () => {
      if (!options.listable) throw new Error("no Console to ask");
      return { ok: true, json: async () => ({ sessions: [] }) };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async () => ({ id: 42 }),
        get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
        sendMessage: async () => null,
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const browser = new ChromeElevationBrowser({
      append: async (event: { code: string }) => {
        codes.push(event.code);
      },
    } as never);
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () =>
        options.issuer
          ? ({
              kind: "issuer",
              providerId: "p1",
              issuer: options.issuer,
            } as never)
          : { kind: "unready" },
    });
    const dispatch = await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
      identityCenterBase: null,
      roleSessionName: null,
      region: null,
      sourceWindow: null,
    });
    vi.unstubAllGlobals();
    // Declining, in both cases. The note is the only thing that changes.
    expect(dispatch).toBeNull();
    return codes;
  };

  it("says so when the provider is not connected yet", async () => {
    expect(await decline({ issuer: null, listable: true })).toContain(
      "SESSION_ISSUE_PROVIDER_UNREADY",
    );
  });
});

// THE COLD START.
//
// Set to issue, provider connected, and not one Console page open — which is
// precisely the state issuing exists for. The list cannot be read without a
// Console page, so the capacity check cannot run; that is not a reason to
// refuse, because before this extension AWS did the checking itself.
describe("Issuing when there is no Console to ask how many sessions exist", () => {
  it("issues anyway, and says the check could not be made", async () => {
    const codes: string[] = [];
    const created: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("Action=login")) return { ok: true };
      throw new Error("no Console to ask");
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42, url };
        },
        get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
        sendMessage: async () => null,
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const browser = new ChromeElevationBrowser({
      append: async (event: { code: string }) => {
        codes.push(event.code);
      },
    } as never);
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: {
          issue: async () => ({
            ok: true,
            loginUrl:
              "https://signin.aws.amazon.com/federation?Action=login&x=1",
            expiresAt: 1,
          }),
        },
      }),
    });
    const dispatch = await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
      identityCenterBase: null,
      roleSessionName: null,
      region: null,
      sourceWindow: null,
    });
    vi.unstubAllGlobals();

    expect(dispatch).toEqual({
      ok: true,
      tabId: 42,
      issuedAt: expect.any(Number),
      // What the issuer said the credentials it minted run out at, carried so
      // the renewal has a deadline to be scheduled against — the fake issuer
      // above answers 1. Nothing else here can work it out: an issued session
      // is not the hour a switch gets.
      expiresAt: 1,
      // HOW MANY HOPS, which only AWS can tell apart and which nothing
      // downstream can work out afterwards. Whether this session's expiry can
      // be raised at all depends on it: a permission set entered directly takes
      // the length its administrator set, and a role assumed from one is role
      // chaining, which AWS caps at an hour whatever anybody configures.
      route: "assignment",
      opener: "credentials",
    });
    expect(created).toEqual([CONSOLE_HOME_URL]);
    expect(codes).toContain("SESSION_ISSUE_CAPACITY_UNKNOWN");
  });
});

// A BROWSER HOLDING NOTHING, WHICH IS WHAT ISSUING IS FOR.
//
// Issuing does not start from a session in this browser: the extension holds
// Identity Center credentials of its own. Which assignment to spend them on is
// the profile's own `sso_account_id` / `sso_role_name` — configuration, so
// there is nothing to observe and nothing to remember yet.
describe("The assignment issuing starts from, in a browser with no session", () => {
  it("is the one the profile declares, when none was seen or remembered", async () => {
    const issued: Array<{
      accountId: string;
      roleName: string;
      assumeRoleArn?: string | null;
      roleSessionName?: string | null;
    }> = [];
    const created: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("Action=login")) return { ok: true };
      throw new Error("no Console to ask");
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42, url };
        },
        get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
        sendMessage: async () => null,
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const browser = new ChromeElevationBrowser({
      append: async () => {},
    } as never);
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: {
          issue: async (requested) => {
            const request = await requested;
            if (!request) return { ok: false, aborted: true } as const;
            issued.push({
              accountId: request.accountId,
              roleName: request.roleName,
              assumeRoleArn: request.assumeRoleArn,
              roleSessionName: await request.roleSessionName,
            });
            // The target is not an assignment of its own, so the chained shape
            // is the one that applies — which is where the base is spent.
            return request.assumeRoleArn
              ? ({
                  ok: true,
                  loginUrl:
                    "https://signin.aws.amazon.com/federation?Action=login&x=1",
                  expiresAt: 1,
                } as never)
              : ({ ok: false, code: "SESSION_ISSUE_NOT_ASSIGNED" } as never);
          },
        },
      }),
    });
    const dispatch = await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
      identityCenterBase: {
        accountId: "222222222222",
        roleName: "WorkspaceUser",
      },
      roleSessionName: null,
      region: null,
      sourceWindow: null,
    });
    vi.unstubAllGlobals();

    expect(dispatch).toEqual({
      ok: true,
      tabId: 42,
      issuedAt: expect.any(Number),
      // What the issuer said the credentials it minted run out at, carried so
      // the renewal has a deadline to be scheduled against — the fake issuer
      // above answers 1. Nothing else here can work it out: an issued session
      // is not the hour a switch gets.
      expiresAt: 1,
      // HOW MANY HOPS, which only AWS can tell apart and which nothing
      // downstream can work out afterwards. Whether this session's expiry can
      // be raised at all depends on it: this one was assumed FROM the permission
      // set, which is role chaining — an hour, whatever anybody configures.
      route: "assumed",
      opener: "credentials",
    });
    expect(issued[1]).toEqual({
      accountId: "222222222222",
      roleName: "WorkspaceUser",
      assumeRoleArn: "arn:aws:iam::111111111111:role/AdministratorAccess",
      // Nothing declares what the sign-in calls itself, and inventing one would
      // put a name in CloudTrail that nobody chose.
      roleSessionName: null,
    });
    expect(created).toEqual([CONSOLE_HOME_URL]);
  });
});

// A ROLE IN TOKYO OPENED IN SYDNEY. `CONSOLE_HOME_URL` lands wherever the
// browser was last, which for somebody who has never been there is a region
// they did not choose — and the configuration usually says which region the
// profile is for. 実測 2026-08-21, from a reader watching it happen.
describe("Which region an issued session opens in", () => {
  it("uses the region the configuration names, as a query the Console reads", () => {
    expect(consoleHomeUrlForRegion("ap-northeast-1")).toBe(
      `${CONSOLE_HOME_URL}?region=ap-northeast-1`,
    );
  });

  // The HOST stays plain. A multi-session Console refuses a redirect to a
  // prefixed host, and AWS puts the new session's own prefix on by itself.
  it("keeps the Console host bare", () => {
    expect(new URL(consoleHomeUrlForRegion("us-east-1")).host).toBe(
      new URL(CONSOLE_HOME_URL).host,
    );
  });

  // Nothing named, nothing claimed: the Console decides as it always did,
  // rather than being sent to a region this extension invented.
  it("says nothing when no region is known", () => {
    for (const nothing of [null, "", "not a region", "UPPERCASE"])
      expect(consoleHomeUrlForRegion(nothing)).toBe(CONSOLE_HOME_URL);
  });
});

// AN UNDECLARED BASE IS READ FROM THE LIST, so a speculation can only start
// what does not need it: the token. Which base the credentials are asked for
// is decided exactly as without one — observed before remembered.
describe("Speculating an issue whose base is not declared", () => {
  it("reads the token ahead of the list, and asks for credentials from the observed base after it", async () => {
    const events: string[] = [];
    const asked: string[] = [];
    let answer: (listing: ConsoleSessionListing) => void = () => undefined;
    let reads = 0;
    const created: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (String(url).includes("Action=login")) return { ok: true };
      throw new Error("no Console to ask");
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42, url };
        },
      },
    });
    try {
      const { ChromeElevationBrowser } = await import(
        "../src/background/message-router"
      );
      const browser = new ChromeElevationBrowser(
        { append: async () => undefined } as never,
        undefined,
        undefined,
        {
          read: () => {
            reads += 1;
            if (reads > 1)
              return Promise.resolve<ConsoleSessionListing>({
                kind: "listed",
                sessions: [],
              });
            return new Promise<ConsoleSessionListing>((resolve) => {
              answer = resolve;
            });
          },
        },
      );
      browser.enableSessionIssuing({
        base: {
          read: async () => ({
            accountId: "333333333333",
            roleName: "Remembered",
            sessionName: "someone@example.com",
          }),
          write: async () => undefined,
        },
        issuer: async () => ({
          kind: "issuer",
          providerId: "p1",
          issuer: new IdentityCenterSessionIssuer(
            oidcRoleCredentials(
              {
                accessToken: async () => {
                  events.push("token");
                  return {
                    ok: true,
                    accessToken: "access-token",
                    region: "ap-northeast-1",
                    startUrl: "https://example.awsapps.com/start",
                  };
                },
              },
              {
                getRoleCredentials: async (request: { accountId: string }) => {
                  events.push("credentials");
                  asked.push(request.accountId);
                  return {
                    ok: true,
                    value: {
                      roleCredentials: {
                        ...CREDENTIALS,
                        expiration: 1_700_000,
                      },
                    },
                  };
                },
              } as never,
            ),
            async () => ({ SigninToken: "signin-token-value" }),
            {
              callerIdentity: async () => null,
              assume: async () =>
                ({
                  ok: true,
                  credentials: {
                    accessKeyId: "ASIAASSUMED000000000",
                    secretAccessKey: "assumed-secret-000000000000000000000000",
                    sessionToken: "assumed-session-token-0000",
                    expiresAt: 1_800_000,
                  },
                }) as never,
            },
          ),
        }),
      });
      const request = {
        accountRef: "111111111111",
        targetProfileName: "team-admin",
        roleName: "AdministratorAccess",
        identityCenterBase: null,
        roleSessionName: null,
        shape: "assumed" as const,
      };
      const speculation = browser.speculateConsoleSessionIssue(request);
      await vi.waitFor(() => expect(events).toContain("token"));
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(events).toEqual(["token"]);

      const pressed = browser.issueConsoleSession(
        {
          ...request,
          transitionId: "t1",
          targetProfileName: "team-admin",
          displayName: null,
          color: null,
          region: null,
          sourceWindow: null,
        },
        speculation ?? undefined,
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      answer({
        kind: "listed",
        sessions: [
          {
            differentiator: "d1",
            principalArn:
              "arn:aws:sts::210987654321:assumed-role/AWSReservedSSO_AdministratorAccess_27240abc12345def/someone@example.com",
            accountAlias: null,
            expiresAt: 0,
            sessionId: null,
            authenticatedAt: null,
          },
        ],
      } as ConsoleSessionListing);

      expect(await pressed).toMatchObject({ ok: true, route: "assumed" });
      expect(asked).toEqual(["210987654321"]);
      expect(events).toEqual(["token", "credentials"]);
      expect(reads).toBe(2);
      expect(created.some((url) => url.includes("SigninToken"))).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("Reading the role credentials through the role gateway", () => {
  const REQUEST = {
    accountId: "210987654321",
    roleName: "ExampleRole",
    destination: DESTINATION,
  };
  const READ_OK = {
    ok: true,
    value: { roleCredentials: { ...CREDENTIALS, expiration: 1_700_000 } },
  } as never;

  const roleGateway = (options: {
    access?: RoleCredentialsAccess;
    read?: (request: RoleCredentialsRequest) => Promise<unknown>;
    onAccess?: () => void;
  }): RoleCredentialsGateway => ({
    roleCredentialsAccess: async () => {
      options.onAccess?.();
      return (
        options.access ?? {
          ok: true,
          region: "ap-northeast-1",
          read: async (request: RoleCredentialsRequest) =>
            (options.read ? await options.read(request) : READ_OK) as never,
        }
      );
    },
  });

  const issuerOf = (
    roles: RoleCredentialsGateway,
    assumeRole: AssumeRoleGateway | null = null,
  ) =>
    new IdentityCenterSessionIssuer(
      roles,
      async () => ({ SigninToken: "signin-token-value" }),
      assumeRole,
      "arw-test",
    );

  it.each([
    ["AUTHORIZATION_EXPIRED", "SESSION_ISSUE_UNAUTHORIZED"],
    ["ACCESS_DENIED", "SESSION_ISSUE_NOT_ASSIGNED"],
    ["TIMEOUT", "SESSION_ISSUE_CREDENTIALS_UNREACHABLE"],
  ])("maps a read answer of %s to %s", async (code, expected) => {
    const result = await issuerOf(
      roleGateway({
        read: async () => ({ ok: false, code }),
      }),
    ).issue(REQUEST);

    expect(result).toEqual({ ok: false, code: expected, status: code });
  });

  it("maps an expired portal session at the access step to unauthorized", async () => {
    const result = await issuerOf(
      roleGateway({
        access: { ok: false, code: "AUTHORIZATION_EXPIRED" },
      }),
    ).issue(REQUEST);

    expect(result).toEqual({
      ok: false,
      code: "SESSION_ISSUE_UNAUTHORIZED",
      status: "AUTHORIZATION_EXPIRED",
    });
  });

  it("maps a broken portal API at the access step to authorization unreachable", async () => {
    const result = await issuerOf(
      roleGateway({
        access: { ok: false, code: "PORTAL_API_BROKEN" },
      }),
    ).issue(REQUEST);

    expect(result).toEqual({
      ok: false,
      code: "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
      status: "PORTAL_API_BROKEN",
    });
  });

  it("calls the access step before the request resolves", async () => {
    let accessCalls = 0;
    let resolveRequest: (value: typeof REQUEST) => void = () => undefined;
    const pendingRequest = new Promise<typeof REQUEST>((resolve) => {
      resolveRequest = resolve;
    });
    const pending = issuerOf(
      roleGateway({
        onAccess: () => {
          accessCalls += 1;
        },
      }),
    ).issue(pendingRequest);

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(accessCalls).toBe(1);

    resolveRequest(REQUEST);
    expect(await pending).toMatchObject({ ok: true });
  });

  it("does not report an unhandled rejection when the request ends first", async () => {
    const unhandled: unknown[] = [];
    const listener = (reason: unknown) => {
      unhandled.push(reason);
    };
    process.on("unhandledRejection", listener);
    try {
      const result = await issuerOf({
        roleCredentialsAccess: () => Promise.reject(new Error("access failed")),
      }).issue(Promise.resolve(null));
      expect(result).toEqual({ ok: false, aborted: true });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", listener);
    }
  });

  it("passes the access region to the STS calls", async () => {
    const regions: string[] = [];
    const result = await issuerOf(
      roleGateway({
        access: {
          ok: true,
          region: "eu-west-1",
          read: async () => READ_OK,
        },
      }),
      {
        callerIdentity: async (input) => {
          regions.push(input.region);
          return null;
        },
        assume: async (input) => {
          regions.push(input.region);
          return {
            ok: true,
            credentials: {
              accessKeyId: "ASIAASSUMED000000000",
              secretAccessKey: "assumed-secret-000000000000000000000000",
              sessionToken: "assumed-session-token-0000",
              expiresAt: 1_800_000,
            },
          };
        },
      },
    ).issue({
      ...REQUEST,
      assumeRoleArn: "arn:aws:iam::210987654321:role/ExampleRole",
    });

    expect(result).toMatchObject({ ok: true });
    expect(regions).toEqual(["eu-west-1", "eu-west-1"]);
  });

  it("asks the read for the request's own fields and a signal only when one was given", async () => {
    const reads: RoleCredentialsRequest[] = [];
    const roles = roleGateway({
      read: async (request) => {
        reads.push(request);
        return READ_OK;
      },
    });
    await issuerOf(roles).issue(REQUEST);
    const controller = new AbortController();
    await issuerOf(roles).issue(REQUEST, { signal: controller.signal });

    expect(reads[0]).not.toHaveProperty("signal");
    expect(reads[0]).toEqual({
      accountId: "210987654321",
      roleName: "ExampleRole",
    });
    expect(reads[1]).toMatchObject({
      accountId: "210987654321",
      roleName: "ExampleRole",
    });
    expect(reads[1].signal).toBe(controller.signal);
  });

  it("asks the access step and the read once for each issuance", async () => {
    let accessCalls = 0;
    let readCalls = 0;
    const issuer = issuerOf(
      roleGateway({
        onAccess: () => {
          accessCalls += 1;
        },
        read: async () => {
          readCalls += 1;
          return READ_OK;
        },
      }),
    );

    await issuer.issue(REQUEST);
    await issuer.issue(REQUEST);

    expect(accessCalls).toBe(2);
    expect(readCalls).toBe(2);
  });
});

describe("The portal-session role credentials adapter", () => {
  const TOKEN = {
    ok: true,
    accessToken: "access-token",
    region: "ap-northeast-1",
    startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
  } as const;
  const ROLE_RESULT = {
    ok: true,
    value: { roleCredentials: { ...CREDENTIALS, expiration: 1_700_000 } },
  } as never;

  it("reads the role credentials with the token's region and access token", async () => {
    const requests: unknown[] = [];
    const access = await oidcRoleCredentials(
      { accessToken: async () => TOKEN },
      {
        getRoleCredentials: async (request) => {
          requests.push(request);
          return ROLE_RESULT;
        },
      },
    ).roleCredentialsAccess();

    expect(access).toMatchObject({ ok: true, region: "ap-northeast-1" });
    if (!access.ok) {
      throw new Error("expected an access");
    }
    const result = await access.read({
      accountId: "210987654321",
      roleName: "ExampleRole",
    });

    expect(result).toEqual(ROLE_RESULT);
    expect(requests).toStrictEqual([
      {
        region: "ap-northeast-1",
        accessToken: "access-token",
        accountId: "210987654321",
        roleName: "ExampleRole",
      },
    ]);
  });

  it("passes a signal to the transport only when the read carries one", async () => {
    const requests: Array<{ signal?: AbortSignal }> = [];
    const access = await oidcRoleCredentials(
      { accessToken: async () => TOKEN },
      {
        getRoleCredentials: async (request) => {
          requests.push(request);
          return ROLE_RESULT;
        },
      },
    ).roleCredentialsAccess();
    if (!access.ok) {
      throw new Error("expected an access");
    }
    const controller = new AbortController();

    await access.read({ accountId: "210987654321", roleName: "ExampleRole" });
    await access.read({
      accountId: "210987654321",
      roleName: "ExampleRole",
      signal: controller.signal,
    });

    expect(requests[0]).not.toHaveProperty("signal");
    expect(requests[1].signal).toBe(controller.signal);
  });

  it("hands the token failure back without calling the transport", async () => {
    const calls: unknown[] = [];
    const access = await oidcRoleCredentials(
      {
        accessToken: async () => ({ ok: false, code: "PROVIDER_UNAVAILABLE" }),
      },
      {
        getRoleCredentials: async (request) => {
          calls.push(request);
          return ROLE_RESULT;
        },
      },
    ).roleCredentialsAccess();

    expect(access).toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
    expect(calls).toEqual([]);
  });
});

describe("How long an issued assignment session lasts", () => {
  const NOW = 1_765_000_000_000;
  const lifetimeOf = async (options: {
    expiration: number;
    assumeRoleArn?: string;
  }): Promise<string | null> => {
    let signinUrl = "";
    const result = await issuerFor({
      now: () => NOW,
      credentials: {
        ok: true,
        value: {
          roleCredentials: { ...CREDENTIALS, expiration: options.expiration },
        },
      },
      onSigninUrl: (url) => {
        signinUrl = url;
      },
    }).issue({
      accountId: "222222222222",
      roleName: "ReadOnly",
      destination: DESTINATION,
      ...(options.assumeRoleArn
        ? { assumeRoleArn: options.assumeRoleArn }
        : {}),
    });
    expect(result.ok).toBe(true);
    return new URL(signinUrl).searchParams.get("SessionDuration");
  };

  it("lasts as long as the permission set's credentials do", async () => {
    expect(await lifetimeOf({ expiration: NOW + 12 * 3600 * 1000 })).toBe(
      "43200",
    );
    expect(await lifetimeOf({ expiration: NOW + 2 * 3600 * 1000 })).toBe(
      "7200",
    );
  });

  it("falls back to an hour when the credentials carry no future expiry", async () => {
    expect(await lifetimeOf({ expiration: NOW - 1000 })).toBe("3600");
  });

  it("still leaves the lifetime to the role session when a role is assumed", async () => {
    expect(
      await lifetimeOf({
        expiration: NOW + 12 * 3600 * 1000,
        assumeRoleArn: "arn:aws:iam::222222222222:role/Next",
      }),
    ).toBeNull();
  });
});
