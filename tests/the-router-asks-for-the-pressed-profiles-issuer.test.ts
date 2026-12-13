import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  ConsoleSessionIssueRequest,
  ConsoleSessionIssueSpeculationRequest,
} from "../src/application/elevation-coordinator";
import type { IssuingChoice } from "../src/background/provider-runtime-controller";

afterEach(() => {
  vi.unstubAllGlobals();
});

const stubChrome = (): void => {
  vi.stubGlobal("fetch", async () => ({
    ok: true,
    json: async () => ({ sessions: [] }),
  }));
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      create: async () => ({ id: 42 }),
      get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
      sendMessage: async () => null,
    },
  });
};

const refusingIssuer = () => ({
  issue: vi.fn(async () => ({
    ok: false,
    code: "SESSION_ISSUE_ROLE_REFUSED",
  })),
});

const issuerChoice = (
  issuer: ReturnType<typeof refusingIssuer>,
): IssuingChoice => ({
  kind: "issuer",
  providerId: "p1",
  issuer: issuer as never,
});

const issuePayload = (
  overrides: Partial<ConsoleSessionIssueRequest> = {},
): ConsoleSessionIssueRequest => ({
  transitionId: "t1",
  targetProfileName: "team-admin",
  accountRef: "111111111111",
  roleName: "ExampleAdmin",
  displayName: null,
  color: null,
  identityCenterBase: null,
  roleSessionName: null,
  region: null,
  sourceWindow: null,
  shape: "assignment",
  ...overrides,
});

const speculationRequest = (): ConsoleSessionIssueSpeculationRequest => ({
  targetProfileName: "team-admin",
  accountRef: "111122223333",
  roleName: "ExampleAdmin",
  identityCenterBase: null,
  roleSessionName: null,
  shape: "assignment",
});

const createBrowser = async (deps: {
  issuer: (profileName: string) => Promise<IssuingChoice>;
  region?: (profileName: string) => Promise<string | null>;
}) => {
  const events: { code: string; level: string }[] = [];
  const listing = {
    read: vi.fn(async () => ({ kind: "listed", sessions: [] })),
  };
  stubChrome();
  const { ChromeElevationBrowser } = await import(
    "../src/background/message-router"
  );
  const browser = new ChromeElevationBrowser(
    {
      append: async (event: { code: string; level: string }) => {
        events.push({ code: event.code, level: event.level });
      },
    } as never,
    undefined,
    undefined,
    listing as never,
  );
  browser.enableSessionIssuing({
    base: { read: async () => null, write: async () => undefined },
    issuer: deps.issuer,
    ...(deps.region ? { region: deps.region } : {}),
  });
  return { browser, events, listing };
};

describe("The router issues with the pressed profile's issuer", () => {
  it("asks for the issuer of the pressed profile and issues with it", async () => {
    const issuer = refusingIssuer();
    const deps = {
      issuer: vi.fn(async (name: string) =>
        name === "team-admin"
          ? issuerChoice(issuer)
          : ({ kind: "no-connection" } as IssuingChoice),
      ),
    };
    const { browser } = await createBrowser(deps);

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(deps.issuer.mock.calls).toEqual([["team-admin"]]);
    expect(issuer.issue).toHaveBeenCalled();
    expect(dispatch).toEqual({
      ok: false,
      code: "TARGET_IDENTITY_MISMATCH",
    });
    vi.unstubAllGlobals();
  });

  it("navigates to the region of the pressed profile when the payload has none", async () => {
    const issuer = refusingIssuer();
    const region = vi.fn(async () => "eu-west-1");
    const { browser } = await createBrowser({
      issuer: async () => issuerChoice(issuer),
      region,
    });

    await browser.issueConsoleSession(issuePayload({ region: null }));

    expect(region.mock.calls).toEqual([["team-admin"]]);
    vi.unstubAllGlobals();
  });

  it("declines without reading the listing when the pressed profile has no connection", async () => {
    const { browser, events, listing } = await createBrowser({
      issuer: async () => ({ kind: "no-connection" }),
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toBeNull();
    expect(events).toContainEqual({
      code: "SESSION_ISSUE_NO_CONNECTION",
      level: "info",
    });
    expect(events.map((event) => event.code)).not.toContain(
      "SESSION_ISSUE_PROVIDER_UNREADY",
    );
    expect(listing.read).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("declines as unready when the pressed profile's provider is not ready", async () => {
    const { browser, events } = await createBrowser({
      issuer: async () => ({ kind: "unready" }),
    });

    const dispatch = await browser.issueConsoleSession(issuePayload());

    expect(dispatch).toBeNull();
    expect(events).toContainEqual({
      code: "SESSION_ISSUE_PROVIDER_UNREADY",
      level: "info",
    });
    expect(events.map((event) => event.code)).not.toContain(
      "SESSION_ISSUE_NO_CONNECTION",
    );
    vi.unstubAllGlobals();
  });

  it("speculates an issue only with the pressed profile's issuer", async () => {
    const issuer = refusingIssuer();
    const deps = {
      issuer: vi.fn(async (name: string) =>
        name === "team-admin"
          ? issuerChoice(issuer)
          : ({ kind: "no-connection" } as IssuingChoice),
      ),
    };
    const { browser } = await createBrowser(deps);
    const speculation =
      browser.speculateConsoleSessionIssue(speculationRequest());

    const adopted = await (
      speculation as unknown as {
        adopt(l: Promise<unknown>, d: Promise<unknown>): Promise<unknown>;
      }
    ).adopt(Promise.resolve([]), Promise.resolve(null));

    expect(deps.issuer.mock.calls).toEqual([["team-admin"]]);
    expect(adopted).not.toBeNull();
    vi.unstubAllGlobals();
  });

  it("does not speculate an issue when the pressed profile is unready or has no connection", async () => {
    for (const choice of [
      { kind: "unready" } as IssuingChoice,
      { kind: "no-connection" } as IssuingChoice,
    ]) {
      const { browser } = await createBrowser({
        issuer: async () => choice,
      });
      const speculation =
        browser.speculateConsoleSessionIssue(speculationRequest());

      const adopted = await (
        speculation as unknown as {
          adopt(l: Promise<unknown>, d: Promise<unknown>): Promise<unknown>;
        }
      ).adopt(Promise.resolve([]), Promise.resolve(null));

      expect(adopted).toBeNull();
      vi.unstubAllGlobals();
    }
  });

  it("answers per pressed profile whether it can issue and whether its connection is missing", async () => {
    const choices: Record<string, IssuingChoice> = {
      "org-a": issuerChoice(refusingIssuer()),
      "org-b": { kind: "no-connection" },
      "org-c": { kind: "unready" },
    };
    const { browser } = await createBrowser({
      issuer: async (name) => choices[name] ?? { kind: "no-connection" },
      region: async (name) => (name === "org-a" ? "eu-west-1" : null),
    });

    expect(await browser.canIssueConsoleSession("org-a")).toBe(true);
    expect(await browser.canIssueConsoleSession("org-b")).toBe(false);
    expect(await browser.canIssueConsoleSession("org-c")).toBe(false);
    expect(await browser.connectionMissing("org-a")).toBe(false);
    expect(await browser.connectionMissing("org-b")).toBe(true);
    expect(await browser.connectionMissing("org-c")).toBe(false);
    expect(await browser.identityCenterRegion("org-a")).toBe("eu-west-1");
    expect(await browser.identityCenterRegion("org-b")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("answers false or null when the issuer or the region rejects", async () => {
    const rejectingIssuer = await createBrowser({
      issuer: async () => {
        throw new Error("provider runtime failed");
      },
    });
    expect(await rejectingIssuer.browser.canIssueConsoleSession("org-a")).toBe(
      false,
    );
    expect(await rejectingIssuer.browser.connectionMissing("org-a")).toBe(
      false,
    );
    vi.unstubAllGlobals();

    const rejectingRegion = await createBrowser({
      issuer: async () => issuerChoice(refusingIssuer()),
      region: async () => {
        throw new Error("region unavailable");
      },
    });
    expect(
      await rejectingRegion.browser.identityCenterRegion("org-a"),
    ).toBeNull();
    vi.unstubAllGlobals();
  });

  it("can issue for an issuer choice with no further check", async () => {
    const issuer = refusingIssuer();
    const { browser, events } = await createBrowser({
      issuer: async () => issuerChoice(issuer),
    });

    await browser.issueConsoleSession(issuePayload());

    const codes = events.map((event) => event.code);
    expect(codes).not.toContain("SESSION_ISSUE_PROVIDER_UNREADY");
    expect(codes).not.toContain("SESSION_ISSUE_NO_CONNECTION");
    expect(issuer.issue).toHaveBeenCalled();
    expect(await browser.canIssueConsoleSession("team-admin")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("answers false, false and null before any issuing dependencies are given", async () => {
    stubChrome();
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const browser = new ChromeElevationBrowser({
      append: async () => undefined,
    } as never);

    expect(await browser.canIssueConsoleSession("org-a")).toBe(false);
    expect(await browser.connectionMissing("org-a")).toBe(false);
    expect(await browser.identityCenterRegion("org-a")).toBeNull();
    vi.unstubAllGlobals();
  });
});
