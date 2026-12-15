import { describe, expect, it } from "vitest";

import {
  describeProviderLastFetch,
  providerCopy,
} from "../src/application/provider-ui";
import type { ProviderRefreshSummary } from "../src/shared/provider-integration-messages";

const copy = providerCopy("en");
const at = Date.UTC(2026, 0, 2, 3, 4, 5);
const when = new Date(at).toLocaleString("en");

const failedSummary = (
  lastFailureCode: string | null,
  lastSuccessAt: number | null = null,
): ProviderRefreshSummary => ({
  schemaVersion: 1,
  providerId: "p",
  lastAttemptAt: at,
  lastOutcome: "failed",
  lastSuccessAt,
  lastFailureCode,
});

describe("a failed fetch says why for the codes that have a reason", () => {
  it.each(["STATUS_REJECTED", "ACCESS_DENIED", "CONTENT_TYPE_REJECTED"])(
    "a %s failure names its reason and keeps the code",
    (code) => {
      const result = describeProviderLastFetch(copy, failedSummary(code), "en");

      expect(result.text).toBe(
        copy.lastFetchFailedBecause(
          when,
          copy.fetchFailureReasons[
            code as keyof typeof copy.fetchFailureReasons
          ],
          code,
        ),
      );
      expect(result.text).toContain(code);
      expect(result.alert).toBe(true);
    },
  );

  it("a STATUS_REJECTED failure starts with the reason sentence", () => {
    const result = describeProviderLastFetch(
      copy,
      failedSummary("STATUS_REJECTED"),
      "en",
    );

    expect(
      result.text.startsWith(
        `Failed ${when}: the server answered with an error status`,
      ),
    ).toBe(true);
  });

  it("a failure with a last success keeps the success suffix and the alert", () => {
    const lastSuccessAt = at - 3600000;
    const result = describeProviderLastFetch(
      copy,
      failedSummary("STATUS_REJECTED", lastSuccessAt),
      "en",
    );

    expect(
      result.text.endsWith(
        ` ${copy.lastFetchLastSuccess(new Date(lastSuccessAt).toLocaleString("en"))}`,
      ),
    ).toBe(true);
    expect(result.text).toContain(copy.fetchFailureReasons.STATUS_REJECTED);
    expect(result.alert).toBe(true);
  });

  it("a code without a reason keeps the plain failure text", () => {
    const result = describeProviderLastFetch(
      copy,
      failedSummary("TIMEOUT"),
      "en",
    );

    expect(result.text).toBe(copy.lastFetchFailed(when, "TIMEOUT"));
  });

  it("a missing failure code falls back to PROVIDER_FAILED without a reason", () => {
    const result = describeProviderLastFetch(copy, failedSummary(null), "en");

    expect(result.text).toBe(copy.lastFetchFailed(when, "PROVIDER_FAILED"));
  });

  it.each(["constructor", "toString"])(
    "the prototype name %s is not taken for a reason",
    (code) => {
      const result = describeProviderLastFetch(copy, failedSummary(code), "en");

      expect(result.text).toBe(copy.lastFetchFailed(when, code));
    },
  );
});
