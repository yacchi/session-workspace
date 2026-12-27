import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createPopupStatusLine,
  describePopupStatus,
  type ProviderStatusRead,
} from "../src/application/popup-status-line";
import { popupCopy } from "../src/application/popup-localization";
import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { loaded, unread } from "../src/domain/read-state";
import { organizationCopy } from "../src/application/organization-copy";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const entry = (id: string, enabled = true) => ({
  id,
  name: `Provider ${id}`,
  kind: "s3" as const,
  enabled,
  sources: ["s3"],
});
const portalEntry = (id: string) => ({
  ...entry(id),
  awsDeployment: {
    kind: "identity-center" as const,
    startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
    oidcRegion: "us-east-1",
    method: "portal-session" as const,
  },
});
const oidcEntry = (id: string) => ({
  ...entry(id),
  awsDeployment: {
    kind: "identity-center" as const,
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
});
const auth = (
  id: string,
  authState: "connected" | "expired" | "not-connected",
  extra: Record<string, unknown> = {},
) => ({
  schemaVersion: 1 as const,
  providerId: id,
  method: "identity-center" as const,
  phase: null,
  approval: null,
  authState,
  expiresAt: null,
  failureCode: null,
  ...extra,
});
const refresh = (id: string, lastOutcome: "ok" | "failed" | null) => ({
  schemaVersion: 1 as const,
  providerId: id,
  lastAttemptAt: 1_000,
  lastOutcome,
  lastSuccessAt: lastOutcome === "ok" ? 1_000 : null,
  lastFailureCode: lastOutcome === "failed" ? "S3_ACCESS_DENIED" : null,
});
type StatusEntry =
  | ReturnType<typeof entry>
  | ReturnType<typeof portalEntry>
  | ReturnType<typeof oidcEntry>;
const read = (
  providers: readonly StatusEntry[],
  auths: readonly ReturnType<typeof auth>[],
  refreshes: readonly ReturnType<typeof refresh>[] = [],
) =>
  loaded({
    settings: { ...defaultProviderIntegrationSettings(), providers } as never,
    auths,
    refreshes,
  } as ProviderStatusRead);

const textOf = (state: ReturnType<typeof read>, locale: "ja" | "en" = "ja") =>
  describePopupStatus({ locale, read: state }).text;

describe("the popup status line speaks only when something needs attention", () => {
  it.each([
    [
      "all connected and fetched",
      read([entry("a")], [auth("a", "connected")], [refresh("a", "ok")]),
      "",
    ],
    [
      "expired",
      read([entry("a")], [auth("a", "expired")]),
      "承認が期限切れ（ロールを押すと承認し直します）",
    ],
    [
      "never connected",
      read([entry("a")], [auth("a", "not-connected")]),
      "未接続（設定ページで Connect を押してください）",
    ],
    [
      "never connected, no auth summary",
      read([entry("a")], []),
      "未接続（設定ページで Connect を押してください）",
    ],
    [
      "last fetch failed, auth fine",
      read([entry("a")], [auth("a", "connected")], [refresh("a", "failed")]),
      "設定の取得に失敗",
    ],
    ["no provider", read([], []), ""],
    [
      "only disabled providers",
      read([entry("a", false)], [auth("a", "expired")]),
      "",
    ],
    [
      "a flow in progress",
      read(
        [entry("a")],
        [auth("a", "expired", { phase: "awaiting-approval" })],
      ),
      "接続中…",
    ],
    [
      "origins revoked while signed in",
      read([entry("a")], [auth("a", "connected", { originsGranted: false })]),
      "承認が期限切れ（ロールを押すと承認し直します）",
    ],
  ])("%s", (_name, state, expected) => {
    expect(textOf(state)).toBe(expected);
  });

  it("speaks English in the en locale", () => {
    const en = popupCopy("en");
    expect(textOf(read([entry("a")], [auth("a", "expired")]), "en")).toBe(
      en.statusAuth,
    );
  });

  it("uses portal-specific copy for a lapsed portal provider", () => {
    const en = popupCopy("en");
    expect(
      textOf(read([portalEntry("portal")], [auth("portal", "expired")]), "en"),
    ).toBe(en.statusAuthPortal);
  });

  it("uses OIDC copy for a lapsed OIDC provider", () => {
    const en = popupCopy("en");
    expect(
      textOf(read([oidcEntry("oidc")], [auth("oidc", "expired")]), "en"),
    ).toBe(en.statusAuth);
  });

  it.each([
    ["an OIDC entry", oidcEntry("oidc"), [auth("oidc", "not-connected")]],
    [
      "a portal entry",
      portalEntry("portal"),
      [auth("portal", "not-connected")],
    ],
    ["a portal entry with no auth summary", portalEntry("portal"), []],
  ] as const)(
    "never says a never-connected provider is authorization lapsed (%s)",
    (_name, provider, auths) => {
      const en = popupCopy("en");
      expect(
        describePopupStatus({
          locale: "en",
          read: read([provider], [...auths]),
        }),
      ).toEqual({
        text: en.statusNotConnected,
        problem: true,
      });
    },
  );

  it.each([
    ["expired first", [auth("a", "expired"), auth("b", "not-connected")]],
    ["not-connected first", [auth("b", "not-connected"), auth("a", "expired")]],
  ])(
    "lets an expired provider win over a never-connected one (%s)",
    (_name, auths) => {
      expect(textOf(read([entry("a"), entry("b")], auths), "en")).toBe(
        popupCopy("en").statusAuth,
      );
    },
  );

  it.each([
    [
      "portal first",
      [portalEntry("portal"), oidcEntry("oidc")],
      [auth("portal", "expired"), auth("oidc", "expired")],
    ],
    [
      "OIDC first",
      [oidcEntry("oidc"), portalEntry("portal")],
      [auth("oidc", "expired"), auth("portal", "expired")],
    ],
  ] as const)(
    "uses the first lapsed provider in settings order: %s",
    (_name, providers, auths) => {
      const en = popupCopy("en");
      expect(textOf(read(providers, auths), "en")).toBe(
        providers[0].awsDeployment !== undefined &&
          "method" in providers[0].awsDeployment &&
          providers[0].awsDeployment.method === "portal-session"
          ? en.statusAuthPortal
          : en.statusAuth,
      );
    },
  );

  it("shows the worst state when providers disagree", () => {
    const providers = [entry("a"), entry("b"), entry("c")];
    const worst = read(
      providers,
      [auth("a", "connected"), auth("b", "expired"), auth("c", "connected")],
      [refresh("a", "ok"), refresh("c", "failed")],
    );
    expect(textOf(worst)).toBe(
      "承認が期限切れ（ロールを押すと承認し直します）",
    );

    const fetchOnly = read(
      providers,
      [auth("a", "connected"), auth("b", "connected"), auth("c", "connected")],
      [refresh("a", "ok"), refresh("c", "failed")],
    );
    expect(textOf(fetchOnly)).toBe("設定の取得に失敗");
  });

  it("claims nothing before the first answer, and says so after a failed one", () => {
    expect(describePopupStatus({ locale: "en", read: unread() })).toEqual({
      text: "",
      problem: false,
    });
    const failed = describePopupStatus({
      locale: "en",
      read: { kind: "failed", code: "PROVIDER_STATUS_UNREADABLE" },
    });
    expect(failed.problem).toBe(true);
    expect(failed.text).toBe("Status unavailable");
  });
});

const NOW = 1_700_000_000_000;
const awaiting: OrganizationRecord = {
  ...EMPTY_ORGANIZATION_RECORD,
  source: "setup",
  status: "awaiting-review",
};
const reviewOf = (
  state: ReturnType<typeof read>,
  organization: OrganizationRecord | undefined,
  locale: "ja" | "en" = "en",
) =>
  describePopupStatus({
    locale,
    read: state,
    organization,
    nowMs: NOW,
  });

describe("the review line", () => {
  const healthy = () =>
    read([entry("a")], [auth("a", "connected")], [refresh("a", "ok")]);

  it("shows the review line for an awaiting record", () => {
    expect(reviewOf(healthy(), awaiting)).toEqual({
      text: "Organization settings are waiting for your review",
      problem: false,
      review: true,
    });
    expect(reviewOf(healthy(), awaiting, "ja").text).toBe(
      organizationCopy("ja").popupReview,
    );
  });

  it.each([
    ["an applied record", { ...awaiting, status: "applied" as const }],
    ["a record with no organization", undefined],
  ])("never shows the review line for %s", (_name, organization) => {
    expect(reviewOf(healthy(), organization)).toEqual({
      text: "",
      problem: false,
    });
  });

  it("shows the review line for a managed record", () => {
    expect(
      reviewOf(healthy(), {
        ...awaiting,
        source: "managed",
      }).review,
    ).toBe(true);
  });

  const policyLocation = {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  };
  const pendingPolicy: OrganizationRecord = {
    ...EMPTY_ORGANIZATION_RECORD,
    policyLocation,
  };

  it("shows the review line for a pending browser-policy entry, whatever the providers", () => {
    const expected = {
      text: organizationCopy("en").popupReview,
      problem: false,
      review: true,
    };
    expect(reviewOf(healthy(), pendingPolicy)).toEqual(expected);
    expect(reviewOf(read([], []), pendingPolicy)).toEqual(expected);
  });

  it("shows nothing once the browser-policy entry is held", () => {
    expect(
      reviewOf(healthy(), {
        ...pendingPolicy,
        setup: { providerId: "a", location: policyLocation, approved: false },
        status: "applied",
      }),
    ).toEqual({ text: "", problem: false });
  });

  it.each([
    [
      "an applied record with no policy entry",
      { ...EMPTY_ORGANIZATION_RECORD, status: "applied" as const },
    ],
    [
      "an unreadable record with no policy entry",
      { ...EMPTY_ORGANIZATION_RECORD, status: "unreadable" as const },
    ],
  ])("never shows the review line for %s", (_name, organization) => {
    expect(reviewOf(healthy(), organization)).toEqual({
      text: "",
      problem: false,
    });
  });

  it.each([
    [
      "an expired provider",
      read([entry("a")], [auth("a", "expired")]),
      "authExpired",
    ],
    [
      "a never-connected provider",
      read([entry("a")], [auth("a", "not-connected")]),
      "notConnected",
    ],
    [
      "a failed fetch",
      read([entry("a")], [auth("a", "connected")], [refresh("a", "failed")]),
      "fetchFailed",
    ],
    [
      "a broken portal",
      read(
        [portalEntry("a")],
        [auth("a", "connected", { failureCode: "PORTAL_API_BROKEN" })],
      ),
      "portalBroken",
    ],
  ])("lets %s win over the review line", (_name, state) => {
    const status = reviewOf(state, awaiting);
    expect(status.review).toBeUndefined();
    expect(status.problem).toBe(true);
    expect(status.text).not.toBe(organizationCopy("en").popupReview);
  });

  it("lets an unreadable status win over the review line", () => {
    expect(
      reviewOf(
        { kind: "failed", code: "PROVIDER_STATUS_UNREADABLE" },
        awaiting,
      ),
    ).toEqual({ text: popupCopy("en").statusUnreadable, problem: true });
  });

  it("shows nothing for an unread status even with a review record", () => {
    expect(reviewOf(unread(), awaiting)).toEqual({ text: "", problem: false });
  });

  it("shows the review line over a flow in progress and over the connected deadline", () => {
    expect(
      reviewOf(
        read([entry("a")], [auth("a", "expired", { phase: "preparing" })]),
        awaiting,
      ).review,
    ).toBe(true);
    expect(
      reviewOf(
        read(
          [portalEntry("a")],
          [auth("a", "connected", { expiresAt: NOW + 60_000 })],
        ),
        awaiting,
      ).review,
    ).toBe(true);
  });

  it("shows the review line when no provider is enabled", () => {
    expect(reviewOf(read([], []), awaiting).review).toBe(true);
  });

  it("adds no review key to ordinary statuses", () => {
    expect(reviewOf(healthy(), undefined)).not.toHaveProperty("review");
    expect(
      reviewOf(read([entry("a")], [auth("a", "expired")]), awaiting),
    ).not.toHaveProperty("review");
  });
});

describe("the mounted line", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  const walk = (node: FakeElement, into: FakeElement[] = []): FakeElement[] => {
    into.push(node);
    for (const child of node.children) walk(child, into);
    return into;
  };

  it("reads once, renders, and is plain text with no control in it", async () => {
    const line = createPopupStatusLine({
      document,
      locale: () => "ja",
      send: async () =>
        ({
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          code: null,
          status: null,
          settings: {
            ...defaultProviderIntegrationSettings(),
            providers: [entry("a")],
          },
          auths: [auth("a", "expired")],
          refreshes: [],
        }) as never,
      readOrganization: async () => EMPTY_ORGANIZATION_RECORD,
    });
    const element = line.element as unknown as FakeElement;
    expect(element.textContent).toBe("");
    expect(element.classList.contains("problem")).toBe(false);

    await line.load();

    expect(element.textContent).toBe(
      "承認が期限切れ（ロールを押すと承認し直します）",
    );
    expect(element.classList.contains("problem")).toBe(true);
    expect(walk(element)).toHaveLength(1);
  });

  it("reports an unreadable status instead of an empty or healthy one", async () => {
    const line = createPopupStatusLine({
      document,
      locale: () => "en",
      send: async () => {
        throw new Error("boom");
      },
      readOrganization: async () => EMPTY_ORGANIZATION_RECORD,
    });
    await line.load();
    expect((line.element as unknown as FakeElement).textContent).toBe(
      popupCopy("en").statusUnreadable,
    );
  });

  const connected = async () =>
    ({
      protocolVersion: 1,
      requestId: "r",
      ok: true,
      code: null,
      status: null,
      settings: {
        ...defaultProviderIntegrationSettings(),
        providers: [entry("a")],
      },
      auths: [auth("a", "connected")],
      refreshes: [refresh("a", "ok")],
    }) as never;
  it("opens the options page from a review line by click or Enter, and nothing else", async () => {
    const sent: string[] = [];
    let opened = 0;
    const line = createPopupStatusLine({
      document,
      locale: () => "en",
      send: async (message) => {
        sent.push(message.type);
        return connected();
      },
      readOrganization: async () => awaiting,
      openOptions: () => {
        opened += 1;
      },
    });
    const element = line.element as unknown as FakeElement;

    await line.load();

    expect(element.textContent).toBe(organizationCopy("en").popupReview);
    expect(element.classList.contains("review")).toBe(true);
    expect(element.getAttribute("tabindex")).toBe("0");
    expect(walk(element)).toHaveLength(1);
    expect(sent).toEqual(["GET_PROVIDER_STATUS"]);

    element.dispatch("click");
    expect(opened).toBe(1);
    element.dispatch("keydown", { key: "Enter", preventDefault() {} });
    expect(opened).toBe(2);
    element.dispatch("keydown", { key: "a", preventDefault() {} });
    expect(opened).toBe(2);
  });

  it("does nothing on a problem line", async () => {
    let opened = 0;
    const line = createPopupStatusLine({
      document,
      locale: () => "en",
      send: async () =>
        ({
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          code: null,
          status: null,
          settings: {
            ...defaultProviderIntegrationSettings(),
            providers: [entry("a")],
          },
          auths: [auth("a", "expired")],
          refreshes: [],
        }) as never,
      readOrganization: async () => awaiting,
      openOptions: () => {
        opened += 1;
      },
    });
    const element = line.element as unknown as FakeElement;

    await line.load();

    expect(element.textContent).toBe(popupCopy("en").statusAuth);
    expect(element.classList.contains("review")).toBe(false);
    expect(element.getAttribute("tabindex")).toBeNull();
    element.dispatch("click");
    element.dispatch("keydown", { key: "Enter", preventDefault() {} });
    expect(opened).toBe(0);
  });

  it("reads the organization once, even when the provider status retries", async () => {
    let organizationReads = 0;
    let providerCalls = 0;
    const line = createPopupStatusLine({
      document,
      locale: () => "en",
      retryDelayMs: 0,
      send: async () => {
        providerCalls += 1;
        return providerCalls === 1
          ? ({
              protocolVersion: 1,
              requestId: "r",
              ok: false,
              code: "PROVIDER_NOT_READY",
              status: null,
            } as never)
          : connected();
      },
      readOrganization: async () => {
        organizationReads += 1;
        return awaiting;
      },
    });

    await line.load();

    expect(providerCalls).toBe(2);
    expect(organizationReads).toBe(1);
    expect((line.element as unknown as FakeElement).textContent).toBe(
      organizationCopy("en").popupReview,
    );
  });

  it("renders the provider line as if the record were empty when reading it rejects", async () => {
    const line = createPopupStatusLine({
      document,
      locale: () => "en",
      send: async () =>
        ({
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          code: null,
          status: null,
          settings: {
            ...defaultProviderIntegrationSettings(),
            providers: [entry("a")],
          },
          auths: [auth("a", "expired")],
          refreshes: [],
        }) as never,
      readOrganization: async () => {
        throw new Error("storage gone");
      },
    });

    await line.load();

    const element = line.element as unknown as FakeElement;
    expect(element.textContent).toBe(popupCopy("en").statusAuth);
    expect(element.classList.contains("review")).toBe(false);
  });
});

describe("the default organization reader", () => {
  let original: unknown;

  beforeEach(() => {
    original = (globalThis as { chrome?: unknown }).chrome;
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
    if (original === undefined)
      delete (globalThis as { chrome?: unknown }).chrome;
    else (globalThis as { chrome?: unknown }).chrome = original;
  });

  it("reads the stored organization record and shows its review line", async () => {
    const get = vi.fn(async () => ({
      [ORGANIZATION_STORAGE_KEY]: awaiting,
    }));
    (globalThis as { chrome?: unknown }).chrome = {
      storage: { local: { get } },
    } as never;

    const line = createPopupStatusLine({
      document: globalThis.document,
      locale: () => "en",
      send: async () =>
        ({
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          code: null,
          status: null,
          settings: {
            ...defaultProviderIntegrationSettings(),
            providers: [entry("a")],
          },
          auths: [auth("a", "connected")],
          refreshes: [refresh("a", "ok")],
        }) as never,
    });

    await line.load();

    const element = line.element as unknown as FakeElement;
    expect(get).toHaveBeenCalled();
    expect(element.textContent).toBe(organizationCopy("en").popupReview);
    expect(element.classList.contains("review")).toBe(true);
  });
});

describe("the discovered line", () => {
  const found = {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
    accountId: "111122223333",
    rolePatterns: ["SessionWorkspaceReader"],
  };
  const identity = { ...oidcEntry("a"), sources: ["identity-center"] };
  const discovered: OrganizationRecord = {
    ...EMPTY_ORGANIZATION_RECORD,
    discovered: [found],
  };
  const connected = (providers = [identity]) =>
    read(providers, [auth("a", "connected")], [refresh("a", "ok")]);
  const statusOf = (organization: OrganizationRecord, state = connected()) =>
    describePopupStatus({
      locale: "en",
      read: state,
      organization,
      nowMs: NOW,
    });

  it("shows the discovered line when an enabled provider for its location exists", () => {
    expect(statusOf(discovered)).toEqual({
      text: "Your organization provides settings for this extension",
      problem: false,
      review: true,
    });
  });

  it("is silenced for a declined bucket only, whatever pattern it was declined with", () => {
    expect(
      statusOf({
        ...discovered,
        declined: [{ ...found, rolePatterns: ["Session*"] }],
      }),
    ).toEqual({ text: "", problem: false });
    expect(
      statusOf({
        ...discovered,
        declined: [{ ...found, accountId: "210987654321" }],
      }).review,
    ).toBe(true);
  });

  it("does not hide a portal session that is about to end", () => {
    const portal = {
      ...identity,
      awsDeployment: { ...identity.awsDeployment, method: "portal-session" },
    } as typeof identity;
    const status = statusOf(
      discovered,
      read(
        [portal],
        [auth("a", "connected", { expiresAt: NOW + 5 * 60_000 }) as never],
        [refresh("a", "ok")],
      ),
    );
    expect(status.review).toBeUndefined();
    expect(status.text).not.toBe("");
  });

  it("shows over a portal session that still has days left", () => {
    const portal = {
      ...identity,
      awsDeployment: { ...identity.awsDeployment, method: "portal-session" },
    } as typeof identity;
    const status = statusOf(
      discovered,
      read(
        [portal],
        [
          auth("a", "connected", {
            expiresAt: NOW + 18 * 24 * 60 * 60_000,
          }) as never,
        ],
        [refresh("a", "ok")],
      ),
    );
    expect(status.review).toBe(true);
  });

  it("gives no line without a provider for its location", () => {
    expect(statusOf(discovered, connected([]))).toEqual({
      text: "",
      problem: false,
    });
  });

  it("lets the review line win over the discovered one", () => {
    expect(
      statusOf({ ...discovered, source: "setup", status: "awaiting-review" }),
    ).toEqual({
      text: "Organization settings are waiting for your review",
      problem: false,
      review: true,
    });
  });
});
