import { describe, expect, it } from "vitest";

import {
  describeProviderLastFetch,
  providerCopy,
} from "../src/application/provider-ui";
import { SUPPORTED_LOCALES } from "../src/domain/locale";
import type { ProviderRefreshSummary } from "../src/shared/provider-integration-messages";

const CODES = [
  "STATUS_REJECTED",
  "ACCESS_DENIED",
  "CONTENT_TYPE_REJECTED",
  "CONTENT_LENGTH_REJECTED",
  "UTF8_REJECTED",
] as const;

const VERBATIM_TERMS = [
  "s3:GetObject",
  "s3:ListBucket",
  "Content-Type",
  "text/plain",
  "UTF-8",
  "S3",
] as const;

const at = Date.UTC(2026, 0, 2, 3, 4, 5);

const failedSummary = (lastFailureCode: string): ProviderRefreshSummary => ({
  schemaVersion: 1,
  providerId: "p",
  lastAttemptAt: at,
  lastOutcome: "failed",
  lastSuccessAt: null,
  lastFailureCode,
});

describe.each(SUPPORTED_LOCALES)(
  "locale %s explains a failed fetch",
  (locale) => {
    const copy = providerCopy(locale);
    const english = providerCopy("en");

    it("has a reason for each failure code and no others", () => {
      expect(Object.keys(copy.fetchFailureReasons).sort()).toEqual(
        [...CODES].sort(),
      );
    });

    it("gives each failure code a non-empty reason", () => {
      for (const code of CODES) {
        expect(copy.fetchFailureReasons[code].trim()).not.toBe("");
      }
    });

    it.runIf(locale !== "en")(
      "translates each reason instead of repeating the English one",
      () => {
        for (const code of CODES) {
          expect(copy.fetchFailureReasons[code]).not.toBe(
            english.fetchFailureReasons[code],
          );
        }
      },
    );

    it("keeps the verbatim terms in the reasons", () => {
      const reasons = CODES.map((code) => copy.fetchFailureReasons[code]).join(
        "\n",
      );
      for (const term of VERBATIM_TERMS) {
        expect(reasons).toContain(term);
      }
    });

    it("takes three parameters for the failed-because line", () => {
      expect(copy.lastFetchFailedBecause.length).toBe(3);
    });

    it("shows the reason and the code in the last-fetch text with an alert", () => {
      const result = describeProviderLastFetch(
        copy,
        failedSummary("STATUS_REJECTED"),
        locale,
      );

      expect(result.alert).toBe(true);
      expect(result.text).toContain(copy.fetchFailureReasons.STATUS_REJECTED);
      expect(result.text).toContain("STATUS_REJECTED");
    });
  },
);
