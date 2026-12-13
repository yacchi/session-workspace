import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createPopupStatusLine,
  describePopupStatus,
  type ProviderStatusRead,
} from "../src/application/popup-status-line";
import { popupCopy } from "../src/application/popup-localization";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { loaded, unread } from "../src/domain/read-state";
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

describe("the popup status line says the state in one line", () => {
  it.each([
    [
      "all connected and fetched",
      read([entry("a")], [auth("a", "connected")], [refresh("a", "ok")]),
      "接続済み",
    ],
    [
      "expired",
      read([entry("a")], [auth("a", "expired")]),
      "認可切れ（ロールを押すと承認します）",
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
    ["no provider", read([], []), "Provider 未設定"],
    [
      "only disabled providers",
      read([entry("a", false)], [auth("a", "expired")]),
      "Provider 未設定",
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
      "認可切れ（ロールを押すと承認します）",
    ],
  ])("%s", (_name, state, expected) => {
    expect(textOf(state)).toBe(expected);
  });

  it("speaks English in the en locale", () => {
    const en = popupCopy("en");
    expect(textOf(read([entry("a")], [auth("a", "expired")]), "en")).toBe(
      en.statusAuth,
    );
    expect(textOf(read([], []), "en")).toBe(en.statusNoProvider);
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
    expect(textOf(worst)).toBe("認可切れ（ロールを押すと承認します）");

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
    });
    const element = line.element as unknown as FakeElement;
    expect(element.textContent).toBe("");
    expect(element.classList.contains("problem")).toBe(false);

    await line.load();

    expect(element.textContent).toBe("認可切れ（ロールを押すと承認します）");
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
    });
    await line.load();
    expect((line.element as unknown as FakeElement).textContent).toBe(
      popupCopy("en").statusUnreadable,
    );
  });
});

void FakeElement;
