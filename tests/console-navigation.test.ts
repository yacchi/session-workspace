import { describe, expect, it, vi } from "vitest";

import {
  attachSessionSlot,
  planConsoleNavigation,
  type ConsoleNavigationHomeReason,
} from "../src/domain/console-navigation";
import {
  CONSOLE_HOME_URL,
  SESSIONS_LIST_URL,
} from "../src/domain/console-federation";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";

// ONE RULE FOR WHERE A GRANTED SESSION LANDS, and these are the halves of it
// that a refusal-only test suite would never notice. An implementation that
// answered `home` to everything would satisfy "never carries a bad URL" and
// break every reason anybody presses a role from a page they are reading, so
// each rule below is pinned in the direction that says the location SURVIVED.

const TOKYO = "ap-northeast-1";
const SYDNEY = "ap-southeast-2";

describe("Rebasing a Console location onto the region a profile is for", () => {
  // THE ONE STEP THAT CANNOT BE SKIPPED. Measured 2026-08-31: for a regional
  // service the `region` parameter WINS over the origin, so an implementation
  // that rebases the host and leaves the parameter alone sends a Tokyo role to
  // the Sydney page it was pressed from — which is the report this came from.
  it("replaces the region parameter with the target's", () => {
    expect(
      planConsoleNavigation(
        `https://${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}`,
        TOKYO,
      ),
    ).toEqual({
      kind: "preserve",
      url: `https://${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}`,
    });
  });

  // With no parameter the ORIGIN decides and AWS adds one itself, so adding one
  // here would only be a second place for the same fact to be wrong.
  it("does not add a region parameter to a location that had none", () => {
    const planned = planConsoleNavigation(
      `https://${SYDNEY}.console.aws.amazon.com/ec2/home`,
      TOKYO,
    );

    expect(planned).toEqual({
      kind: "preserve",
      url: `https://${TOKYO}.console.aws.amazon.com/ec2/home`,
    });
  });

  // AWS puts the granted session's own prefix on and refuses a destination that
  // arrives already prefixed, so the slot label has to come off — whichever
  // slot's page was lent as the landing place.
  it("strips the session slot label", () => {
    expect(
      planConsoleNavigation(
        `https://aaaaaaaa.${TOKYO}.console.aws.amazon.com/ec2/home`,
        null,
      ),
    ).toEqual({
      kind: "preserve",
      url: `https://${TOKYO}.console.aws.amazon.com/ec2/home`,
    });
  });

  // Nothing here knows one AWS service from another, and nothing needs to: the
  // path, the other parameters and the hash are AWS's to interpret. `$3F` is
  // AWS's own encoding of a `?` inside a fragment, and re-serialising the query
  // through `URLSearchParams` would turn its `$` into `%24`.
  it("carries the path, the other parameters and the hash through untouched", () => {
    const hash =
      "#logsV2:log-groups/log-group/$252Fexample$3FfilterPattern$3Dfoo";
    const planned = planConsoleNavigation(
      `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/cloudwatch/home` +
        `?region=${SYDNEY}&tab=logs&q=a+b${hash}`,
      TOKYO,
    );

    expect(planned).toEqual({
      kind: "preserve",
      url:
        `https://${TOKYO}.console.aws.amazon.com/cloudwatch/home` +
        `?region=${TOKYO}&tab=logs&q=a+b${hash}`,
    });
  });

  // Nothing says which region the profile is for — a switch from a profile the
  // configuration gives no region. The source's own region label is then the
  // best answer there is, and it is better than the Console's home.
  it("keeps the source's own region when no target region is known", () => {
    expect(
      planConsoleNavigation(
        `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}`,
        null,
      ),
    ).toEqual({
      kind: "preserve",
      url: `https://${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}`,
    });
  });

  it("keeps a global service host instead of swapping it for the region", () => {
    expect(
      planConsoleNavigation(
        "https://210987654321-aaaaaaaa.resource-explorer.console.aws.amazon.com/resource-explorer/home?region=us-east-1#/search?query=x",
        TOKYO,
      ),
    ).toEqual({
      kind: "preserve",
      url: `https://resource-explorer.console.aws.amazon.com/resource-explorer/home?region=${TOKYO}#/search?query=x`,
    });
  });

  it("rebases a plain Console host onto the target region", () => {
    expect(
      planConsoleNavigation("https://console.aws.amazon.com/ec2/home", TOKYO),
    ).toEqual({
      kind: "preserve",
      url: `https://${TOKYO}.console.aws.amazon.com/ec2/home`,
    });
  });
});

// WHY it could not be kept, by name. One `null` for all of these would make
// "nobody had a Console page open" and "a Console URL arrived carrying
// credentials" the same line in a diagnostic, and they are not the same
// question.
describe("A location that cannot be carried", () => {
  it.each<{ name: string; source: string | null; reason: string }>([
    { name: "nothing was offered", source: null, reason: "absent" },
    { name: "it is the empty string", source: "", reason: "absent" },
    { name: "it is not a URL", source: "not a url", reason: "unparseable" },
    {
      name: "it is not https",
      source: "http://console.aws.amazon.com/ec2/home",
      reason: "insecure",
    },
    {
      name: "it carries userinfo",
      source: "https://someone:secret@console.aws.amazon.com/ec2/home",
      reason: "untrusted",
    },
    {
      name: "it names a non-default port",
      source: "https://console.aws.amazon.com:8443/ec2/home",
      reason: "untrusted",
    },
    {
      name: "it is a look-alike host",
      source: "https://console.aws.amazon.com.example.test/ec2/home",
      reason: "not-console",
    },
    {
      name: "it is not a Console page at all",
      source: "https://example.test/ec2/home",
      reason: "not-console",
    },
  ])("says so by name when $name", ({ source, reason }) => {
    expect(planConsoleNavigation(source, null)).toEqual({
      kind: "home",
      url: CONSOLE_HOME_URL,
      reason,
    });
  });

  it("still lands in the region it was asked for", () => {
    expect(planConsoleNavigation(null, TOKYO)).toEqual({
      kind: "home",
      url: `${CONSOLE_HOME_URL}?region=${TOKYO}`,
      reason: "absent",
    });
  });

  // Every reason is reachable, and no two of them are the same value. A set
  // that has grown a member nothing can produce is a set nobody can trust.
  it("produces every reason it declares and no two alike", () => {
    const produced = new Set<ConsoleNavigationHomeReason>(
      [
        null,
        "not a url",
        "http://console.aws.amazon.com/",
        "https://someone:secret@console.aws.amazon.com/",
        "https://example.test/",
      ].map((source) => {
        const planned = planConsoleNavigation(source, null);
        return planned.kind === "home" ? planned.reason : "absent";
      }),
    );

    expect([...produced].sort()).toEqual([
      "absent",
      "insecure",
      "not-console",
      "unparseable",
      "untrusted",
    ]);
  });
});

// BOTH WAYS IN TAKE THE SAME RULE. They took two before this — the switch kept
// the page and never touched its region, the issue threw the page away — and
// two rules for one question is how only one of them got fixed.
describe("The destination each transport asks AWS for", () => {
  const switchRedirect = async (
    tabUrl: string,
    region: string | null,
  ): Promise<string> => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body);
      return {
        status: 200,
        json: async () => ({ destination: CONSOLE_HOME_URL }),
      };
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: { get: async () => ({ id: 3, url: tabUrl }) },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    await new ChromeElevationBrowser({
      append: async () => undefined,
    } as never).submitConsoleSwitch(3, {
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region,
    });
    vi.unstubAllGlobals();
    return String(body.redirectUri);
  };

  const ASKED = 7;
  // The slot AWS already holds for the target. Attaching it is the ONLY thing
  // entering an existing session adds to the shared plan.
  const HELD_SLOT = "222222222222-held";

  const issueDestination = async (
    activeTab: { url: string; incognito: boolean } | null,
    region: string | null,
  ): Promise<string> => {
    let destination = "";
    const LOGIN_URL = "https://signin.aws.amazon.com/federation?Action=login";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === SESSIONS_LIST_URL) {
        return new Response(JSON.stringify({ sessions: [] }), { status: 200 });
      }
      if (url === LOGIN_URL) {
        return new Response(null, { status: 200 });
      }
      throw new Error(`unexpected fetch: ${url}`);
    });
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async () =>
          activeTab ? [{ id: 9, windowId: ASKED, ...activeTab }] : [],
        create: async ({ url }: { url: string }) => ({ id: 42, url }),
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    const browser = new ChromeElevationBrowser({
      append: async () => undefined,
    } as never);
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: {
          issue: async (request) => {
            destination = (await (await request)?.destination) ?? "";
            return {
              ok: true,
              loginUrl: LOGIN_URL,
              expiresAt: 1,
            } as never;
          },
        },
      }),
    });
    await browser.issueConsoleSession({
      transitionId: "t1",
      targetProfileName: "team-admin",
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      displayName: null,
      color: null,
      identityCenterBase: null,
      roleSessionName: null,
      region,
      sourceWindow: verifiedRegularWindow({
        verified: true,
        realm: "regular",
        windowId: ASKED,
      }),
    });
    vi.unstubAllGlobals();
    return destination;
  };

  // THE THIRD TRANSPORT: the profile whose session this browser already holds.
  // It is the path most journeys take, and it had a destination rule of its
  // own — the borrowed page with its slot label swapped, region untouched.
  const arrivalDestination = async (
    tabUrl: string,
    region: string | null,
  ): Promise<string> => {
    let created = "";
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension", lastError: undefined },
      tabs: {
        query: async () => [
          {
            id: 9,
            windowId: ASKED,
            url: tabUrl,
            active: true,
            incognito: false,
          },
        ],
        create: async ({ url }: { url: string }) => {
          created = url;
          return { id: 42 };
        },
      },
    });
    const { ChromeElevationBrowser } = await import(
      "../src/background/message-router"
    );
    await new ChromeElevationBrowser(
      { append: async () => undefined } as never,
      () => 1,
      undefined,
      {
        read: async () => ({
          kind: "listed",
          sessions: [
            {
              differentiator: HELD_SLOT,
              principalArn:
                "arn:aws:sts::222222222222:assumed-role/WorkingRole/who",
              accountAlias: null,
              expiresAt: 1,
              sessionId: null,
              authenticatedAt: null,
            },
          ],
        }),
      },
    ).arriveAtConsoleSession({
      transitionId: "t1",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      displayName: null,
      color: null,
      region,
      sourceWindow: verifiedRegularWindow({
        verified: true,
        realm: "regular",
        windowId: ASKED,
      }),
    });
    vi.unstubAllGlobals();
    return created;
  };

  it("is the planned one on the switch", async () => {
    expect(
      await switchRedirect(
        `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}`,
        TOKYO,
      ),
    ).toBe(`https://${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}`);
  });

  // The same input through the other transport gives the same answer. It used
  // to give `console/home`, which is how "elevate the page I am reading" put
  // the reader back on a dashboard.
  it("is the planned one on the issue", async () => {
    expect(
      await issueDestination(
        {
          url: `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}`,
          incognito: false,
        },
        TOKYO,
      ),
    ).toBe(`https://${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}`);
  });

  // ONE SLOT-LESS PLAN, THREE TRANSPORTS. Not "the same kind of answer" — the
  // same string, with the third differing by the slot label it has to write
  // itself because nothing is being granted to write one for it.
  it("is the same on all three, apart from the slot an existing session brings", async () => {
    const source = `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/cloudwatch/home?region=${SYDNEY}#logsV2:log-groups`;
    const planned = await issueDestination(
      { url: source, incognito: false },
      TOKYO,
    );

    expect(await switchRedirect(source, TOKYO)).toBe(planned);
    expect(await arrivalDestination(source, TOKYO)).toBe(
      planned.replace("https://", `https://${HELD_SLOT}.`),
    );
  });

  // Navigation is not a basis for authority. No readable page is a reason to
  // land somewhere plainer, never a reason to refuse the session.
  it("falls back to the region's home when no page can be read", async () => {
    expect(await issueDestination(null, TOKYO)).toBe(
      `${CONSOLE_HOME_URL}?region=${TOKYO}`,
    );
  });

  // The other jar's pages are not this one's to read, let alone to carry a
  // grant into.
  it("does not take a page from the other browsing realm", async () => {
    expect(
      await issueDestination(
        {
          url: `https://${SYDNEY}.console.aws.amazon.com/ec2/home`,
          incognito: true,
        },
        TOKYO,
      ),
    ).toBe(`${CONSOLE_HOME_URL}?region=${TOKYO}`);
  });
});

// 実測 2026-11-06: a closed tab left nothing to keep a region from, the
// profile had none, and the arrival opened `{slot}.console.aws.amazon.com` —
// ERR_NAME_NOT_RESOLVED.
describe("a slot label always has a region beside it", () => {
  it("takes the fallback region when the plan has none", () => {
    const plan = planConsoleNavigation(null, null);
    expect(
      new URL(
        attachSessionSlot(plan, "210987654321-abcd1234", "ap-northeast-1")!,
      ).hostname,
    ).toBe("210987654321-abcd1234.ap-northeast-1.console.aws.amazon.com");
  });

  it("keeps the plan's own region over the fallback", () => {
    const plan = planConsoleNavigation(null, "eu-west-1");
    expect(
      new URL(
        attachSessionSlot(plan, "210987654321-abcd1234", "ap-northeast-1")!,
      ).hostname,
    ).toBe("210987654321-abcd1234.eu-west-1.console.aws.amazon.com");
  });

  it("declines rather than write a region that is not one", () => {
    const plan = planConsoleNavigation(null, null);
    expect(
      attachSessionSlot(plan, "210987654321-abcd1234", "not a region"),
    ).toBeNull();
  });
});
