import { describe, expect, it } from "vitest";

import { describePopupStatus } from "../src/application/popup-status-line";
import { popupCopy } from "../src/application/popup-localization";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import { loaded } from "../src/domain/read-state";
import { requestUpdateCheckOnce } from "../src/infrastructure/update-check";

const readWith = (failed: boolean) =>
  loaded({
    settings: {
      ...defaultProviderIntegrationSettings(),
      providers: [
        { id: "projects", name: "Projects", kind: "project", enabled: true },
      ],
    } as never,
    auths: [],
    refreshes: [
      {
        schemaVersion: 1 as const,
        providerId: "projects",
        lastAttemptAt: 1_000,
        lastOutcome: failed ? ("failed" as const) : ("ok" as const),
        lastSuccessAt: failed ? null : 1_000,
        lastFailureCode: failed ? "404" : null,
      },
    ],
  });

describe("the popup when synced data comes from a newer version", () => {
  it("says so instead of an empty line when nothing else is wrong", () => {
    for (const locale of ["ja", "en"] as const)
      expect(
        describePopupStatus({
          locale,
          read: readWith(false),
          updateRequired: true,
        }),
      ).toStrictEqual({
        text: popupCopy(locale).statusUpdateRequired,
        problem: true,
      });
  });

  it("still says so with no provider configured", () => {
    expect(
      describePopupStatus({
        locale: "en",
        read: loaded({
          settings: defaultProviderIntegrationSettings(),
          auths: [],
          refreshes: [],
        }),
        updateRequired: true,
      }).text,
    ).toBe(popupCopy("en").statusUpdateRequired);
  });

  it("does not hide a failing provider behind it", () => {
    expect(
      describePopupStatus({
        locale: "en",
        read: readWith(true),
        updateRequired: true,
      }).text,
    ).toBe(popupCopy("en").statusFetchFailed);
  });
});

describe("asking Chrome for an extension update", () => {
  it("asks once per service-worker lifetime, however often newer data is seen", () => {
    let calls = 0;
    const ask = requestUpdateCheckOnce(async () => {
      calls += 1;
      return { status: "throttled" };
    });

    ask();
    ask();
    ask();

    expect(calls).toBe(1);
  });

  it("stays quiet when the check is refused", async () => {
    const throwing = requestUpdateCheckOnce(() => {
      throw new Error("unavailable");
    });
    const rejecting = requestUpdateCheckOnce(() =>
      Promise.reject(new Error("throttled")),
    );

    expect(() => throwing()).not.toThrow();
    expect(() => rejecting()).not.toThrow();
    await new Promise((done) => setTimeout(done, 0));
  });
});
