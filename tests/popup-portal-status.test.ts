import { describe, expect, it } from "vitest";

import {
  describePopupStatus,
  type ProviderStatusRead,
} from "../src/application/popup-status-line";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { failedRead, loaded } from "../src/domain/read-state";

const NOW = 1_700_000_000_000;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const MINUTE = 60_000;

const PORTAL_START_URL =
  "https://ssoins-example000000000.portal.us-east-1.app.aws";
const OIDC_START_URL = "https://example.awsapps.com/start";

const portalEntry = (id: string) => ({
  id,
  name: `Provider ${id}`,
  kind: "s3" as const,
  enabled: true,
  sources: ["s3"],
  awsDeployment: {
    kind: "identity-center",
    startUrl: PORTAL_START_URL,
    oidcRegion: "us-east-1",
    method: "portal-session",
  },
});
const oidcEntry = (id: string) => ({
  id,
  name: `Provider ${id}`,
  kind: "s3" as const,
  enabled: true,
  sources: ["s3"],
  awsDeployment: {
    kind: "identity-center",
    startUrl: OIDC_START_URL,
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
const refresh = (
  id: string,
  lastOutcome: "ok" | "failed" | null,
  lastFailureCode: string | null = lastOutcome === "failed"
    ? "S3_ACCESS_DENIED"
    : null,
) => ({
  schemaVersion: 1 as const,
  providerId: id,
  lastAttemptAt: 1_000,
  lastOutcome,
  lastSuccessAt: lastOutcome === "ok" ? 1_000 : null,
  lastFailureCode,
});
const read = (
  providers: ReturnType<typeof portalEntry | typeof oidcEntry>[],
  auths: ReturnType<typeof auth>[],
  refreshes: ReturnType<typeof refresh>[] = [],
) =>
  loaded({
    settings: { ...defaultProviderIntegrationSettings(), providers } as never,
    auths,
    refreshes,
  } as ProviderStatusRead);

const statusOf = (input: ReturnType<typeof read>, locale: "ja" | "en" = "ja") =>
  describePopupStatus({ locale, read: input, nowMs: NOW });

describe("popup status line with the portal session", () => {
  it("shows the remaining days of a portal session in sight", () => {
    const status = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected", { expiresAt: NOW + 3 * DAY + 5 })],
      ),
    );
    expect(status).toEqual({
      text: "接続済み（あと 3日）",
      problem: false,
    });
  });

  it("uses singular and sub-day spans in English", () => {
    const oneDay = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected", { expiresAt: NOW + DAY })],
      ),
      "en",
    );
    const ninetyMinutes = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected", { expiresAt: NOW + 90 * MINUTE })],
      ),
      "en",
    );
    expect(oneDay.text).toBe("Connected (1 day left)");
    expect(ninetyMinutes.text).toBe("Connected (1h 30m left)");
  });

  it("shows the earliest deadline among connected portal entries", () => {
    const status = statusOf(
      read(
        [portalEntry("a"), portalEntry("b")],
        [
          auth("a", "connected", { expiresAt: NOW + 5 * DAY }),
          auth("b", "connected", { expiresAt: NOW + 2 * DAY }),
        ],
      ),
    );
    expect(status.text).toBe("接続済み（あと 2日）");
  });

  it("never shows a span for an OIDC entry", () => {
    const status = statusOf(
      read(
        [oidcEntry("a")],
        [auth("a", "connected", { expiresAt: NOW + HOUR })],
      ),
    );
    expect(status.text).toBe("");
  });

  it("ignores an OIDC deadline and uses the portal entry's span", () => {
    const status = statusOf(
      read(
        [oidcEntry("a"), portalEntry("b")],
        [
          auth("a", "connected", { expiresAt: NOW + HOUR }),
          auth("b", "connected", { expiresAt: NOW + 4 * DAY }),
        ],
      ),
    );
    expect(status.text).toBe("接続済み（あと 4日）");
  });

  it("omits the span when the portal deadline is beyond the in-sight window", () => {
    const status = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected", { expiresAt: NOW + 31 * DAY })],
      ),
    );
    expect(status.text).toBe("");
  });

  it("omits the span when the portal deadline is unknown", () => {
    const status = statusOf(
      read([portalEntry("a")], [auth("a", "connected", { expiresAt: null })]),
    );
    expect(status.text).toBe("");
  });

  it("shows connecting over the span while another entry is connecting", () => {
    const status = statusOf(
      read(
        [portalEntry("a"), portalEntry("b")],
        [
          auth("a", "connected", { expiresAt: NOW + 2 * DAY }),
          auth("b", "not-connected", { phase: "preparing" }),
        ],
      ),
    );
    expect(status).toEqual({ text: "接続中…", problem: false });
  });

  it("reports a portal API failure from the auth summary as a problem", () => {
    const status = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected", { failureCode: "PORTAL_API_BROKEN" })],
      ),
    );
    expect(status).toEqual({
      text: "AWS アクセスポータルの API が使えません（設定ページで OIDC に切り替え）",
      problem: true,
    });
  });

  it("reports a portal API failure from the refresh summary as a problem", () => {
    const status = statusOf(
      read(
        [portalEntry("a")],
        [auth("a", "connected")],
        [refresh("a", "failed", "PORTAL_API_BROKEN")],
      ),
    );
    expect(status).toEqual({
      text: "AWS アクセスポータルの API が使えません（設定ページで OIDC に切り替え）",
      problem: true,
    });
  });

  it("ranks a broken portal entry above an expired entry", () => {
    const status = statusOf(
      read(
        [portalEntry("a"), oidcEntry("b")],
        [
          auth("a", "connected", { failureCode: "PORTAL_API_BROKEN" }),
          auth("b", "expired"),
        ],
      ),
    );
    expect(status.text).toBe(
      "AWS アクセスポータルの API が使えません（設定ページで OIDC に切り替え）",
    );
  });

  it("keeps the authorization-expired text for an OIDC entry with a portal failure code", () => {
    const status = statusOf(
      read(
        [oidcEntry("a")],
        [auth("a", "expired", { failureCode: "PORTAL_API_BROKEN" })],
      ),
    );
    expect(status).toEqual({
      text: "承認が期限切れ（ロールを押すと承認し直します）",
      problem: true,
    });
  });

  it("says a portal entry that never connected is not connected, not sign-in needed", () => {
    const status = statusOf(
      read([portalEntry("a")], [auth("a", "not-connected")]),
      "en",
    );
    expect(status).toEqual({
      text: 'Not connected (press "Connect" on the settings page)',
      problem: true,
    });
  });

  it("keeps the unreadable text when the status cannot be read", () => {
    const status = describePopupStatus({
      locale: "ja",
      read: failedRead("PROVIDER_STATUS_UNREADABLE"),
      nowMs: NOW,
    });
    expect(status).toEqual({
      text: "状態を取得できません",
      problem: true,
    });
  });
});
