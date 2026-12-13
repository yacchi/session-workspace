import { describe, expect, it } from "vitest";

import {
  describePopupStatus,
  type ProviderStatusRead,
} from "../src/application/popup-status-line";
import { popupCopy } from "../src/application/popup-localization";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { loaded } from "../src/domain/read-state";
import {
  PROJECT_PROVIDER_ID,
  PROJECT_SIGNED_OUT_CODE,
} from "../src/domain/project-entry";

const projectEntry = {
  id: PROJECT_PROVIDER_ID,
  name: "Projects",
  kind: "project" as const,
  enabled: true,
};
const s3Entry = {
  id: "s3",
  name: "Provider s3",
  kind: "s3" as const,
  enabled: true,
  sources: ["s3"],
};
const auth = (
  id: string,
  authState: "connected" | "expired" | "not-connected",
) => ({
  schemaVersion: 1 as const,
  providerId: id,
  method: "identity-center" as const,
  phase: null,
  approval: null,
  authState,
  expiresAt: null,
  failureCode: null,
});
const refresh = (
  id: string,
  lastOutcome: "ok" | "failed" | null,
  lastFailureCode: string | null = null,
) => ({
  schemaVersion: 1 as const,
  providerId: id,
  lastAttemptAt: 1_000,
  lastOutcome,
  lastSuccessAt: lastOutcome === "ok" ? 1_000 : null,
  lastFailureCode,
});
const read = (
  providers: readonly (typeof projectEntry | typeof s3Entry)[],
  auths: readonly ReturnType<typeof auth>[],
  refreshes: readonly ReturnType<typeof refresh>[],
) =>
  loaded({
    settings: {
      ...defaultProviderIntegrationSettings(),
      providers,
    } as never,
    auths,
    refreshes,
  } as ProviderStatusRead);
const statusOf = (state: ReturnType<typeof read>, locale: "ja" | "en" = "ja") =>
  describePopupStatus({ locale, read: state });

describe("the popup status line names a signed-out project provider", () => {
  it("shows the signed-out text in both locales and flags it as a problem", () => {
    const state = read(
      [projectEntry],
      [],
      [refresh(PROJECT_PROVIDER_ID, "failed", PROJECT_SIGNED_OUT_CODE)],
    );
    const ja = statusOf(state, "ja");
    const en = statusOf(state, "en");

    expect(ja).toEqual({
      text: popupCopy("ja").statusProjectSignedOut,
      problem: true,
    });
    expect(en).toEqual({
      text: popupCopy("en").statusProjectSignedOut,
      problem: true,
    });
    expect(popupCopy("ja").statusProjectSignedOut).not.toBe(
      popupCopy("ja").statusFetchFailed,
    );
    expect(popupCopy("en").statusProjectSignedOut).not.toBe(
      popupCopy("en").statusFetchFailed,
    );
  });

  it("shows the generic fetch failure for a project failure with another code", () => {
    const state = read(
      [projectEntry],
      [],
      [refresh(PROJECT_PROVIDER_ID, "failed", "404")],
    );
    expect(statusOf(state)).toEqual({
      text: popupCopy("ja").statusFetchFailed,
      problem: true,
    });
  });

  it("ignores a stale signed-out code once the project read succeeded", () => {
    const state = read(
      [projectEntry],
      [],
      [refresh(PROJECT_PROVIDER_ID, "ok", PROJECT_SIGNED_OUT_CODE)],
    );
    expect(statusOf(state)).toEqual({
      text: popupCopy("ja").statusConnected,
      problem: false,
    });
  });

  it.each([
    ["no auth summary", []],
    [
      "a not-connected auth summary",
      [auth(PROJECT_PROVIDER_ID, "not-connected")],
    ],
  ])("never reports a project as authorization lapsed (%s)", (_name, auths) => {
    const state = read([projectEntry], auths, [
      refresh(PROJECT_PROVIDER_ID, "ok"),
    ]);
    expect(statusOf(state)).toEqual({
      text: popupCopy("ja").statusConnected,
      problem: false,
    });
  });

  it.each([
    ["project first", [projectEntry, s3Entry]],
    ["s3 first", [s3Entry, projectEntry]],
  ])(
    "lets an expired Identity Center authorization win (%s)",
    (_name, providers) => {
      const state = read(
        providers,
        [auth("s3", "expired")],
        [refresh(PROJECT_PROVIDER_ID, "failed", PROJECT_SIGNED_OUT_CODE)],
      );
      expect(statusOf(state).text).toBe(popupCopy("ja").statusAuth);
    },
  );

  it.each([
    ["project first", [projectEntry, s3Entry]],
    ["s3 first", [s3Entry, projectEntry]],
  ])(
    "shows the signed-out text over a failed Identity Center fetch (%s)",
    (_name, providers) => {
      const state = read(
        providers,
        [auth("s3", "connected")],
        [
          refresh("s3", "failed", "S3_ACCESS_DENIED"),
          refresh(PROJECT_PROVIDER_ID, "failed", PROJECT_SIGNED_OUT_CODE),
        ],
      );
      expect(statusOf(state).text).toBe(popupCopy("ja").statusProjectSignedOut);
    },
  );
});
