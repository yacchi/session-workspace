import { describe, expect, it } from "vitest";

import {
  describeProviderTerminal,
  failureText,
  portalSessionRemaining,
  providerCopy,
  remainingSpan,
} from "../src/application/provider-ui";
import type { ProviderIntegrationResponse } from "../src/shared/provider-integration-messages";

const PORTAL_CODES = [
  "PORTAL_SIGN_IN_TIMEOUT",
  "PORTAL_WINDOW_REFUSED",
  "PORTAL_API_BROKEN",
] as const;

const DAY_MS = 86_400_000;
const NOW = 1_000_000;

describe("portal failure text", () => {
  for (const locale of ["ja", "en"] as const) {
    const copy = providerCopy(locale);

    for (const code of PORTAL_CODES) {
      it(`${locale} ${code} uses its own entry with the code in parentheses`, () => {
        expect(failureText(copy, code)).toBe(
          `${copy.portalFailures[code]} (${code})`,
        );
        expect(failureText(copy, code)).toContain(`(${code})`);
      });
    }

    it(`${locale} portal entries are distinct from the generic failure`, () => {
      const texts = PORTAL_CODES.map((code) => copy.portalFailures[code]);
      expect(new Set([...texts, copy.failure]).size).toBe(4);
    });

    it(`${locale} other codes keep the generic failure text`, () => {
      expect(failureText(copy, "SOME_OTHER")).toBe(
        `${copy.failure} (SOME_OTHER)`,
      );
      expect(failureText(copy, null)).toBe(
        `${copy.failure} (UNSPECIFIED_FAILURE)`,
      );
      expect(failureText(copy, "")).toBe(
        `${copy.failure} (UNSPECIFIED_FAILURE)`,
      );
      expect(failureText(copy, "toString")).toBe(`${copy.failure} (toString)`);
      expect(failureText(copy, "constructor")).toBe(
        `${copy.failure} (constructor)`,
      );
    });
  }

  it("ja PORTAL_API_BROKEN ends with the switch hint and the code", () => {
    expect(failureText(providerCopy("ja"), "PORTAL_API_BROKEN")).toMatch(
      /切り替えられます。 \(PORTAL_API_BROKEN\)$/,
    );
  });

  it("describeProviderTerminal uses the portal entry for a portal code", () => {
    const copy = providerCopy("en");
    const status = { phase: "failure", failureCode: "PORTAL_API_BROKEN" };
    const described = describeProviderTerminal(copy, {
      ok: false,
      code: "PORTAL_WINDOW_REFUSED",
      status,
    } as unknown as ProviderIntegrationResponse);
    expect(described).toEqual({
      text: failureText(copy, "PORTAL_API_BROKEN"),
      alert: true,
    });
  });

  it("describeProviderTerminal uses the response code for a portal failure without status", () => {
    const copy = providerCopy("en");
    expect(
      describeProviderTerminal(copy, {
        ok: false,
        code: "PORTAL_WINDOW_REFUSED",
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({
      text: failureText(copy, "PORTAL_WINDOW_REFUSED"),
      alert: true,
    });
  });

  it("describeProviderTerminal falls back to UNSPECIFIED_FAILURE without a code", () => {
    const copy = providerCopy("ja");
    expect(
      describeProviderTerminal(copy, {
        ok: false,
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({
      text: `${copy.failure} (UNSPECIFIED_FAILURE)`,
      alert: true,
    });
  });

  it("describeProviderTerminal keeps the generic text for a non-portal code", () => {
    const copy = providerCopy("en");
    expect(
      describeProviderTerminal(copy, {
        ok: false,
        code: "X",
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({ text: `${copy.failure} (X)`, alert: true });
  });

  it("describeProviderTerminal keeps success, empty and cancelled texts", () => {
    const copy = providerCopy("en");
    expect(
      describeProviderTerminal(copy, {
        ok: true,
        status: { phase: "success" },
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({ text: copy.success, alert: false });
    expect(
      describeProviderTerminal(copy, {
        ok: true,
        status: { phase: "empty" },
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({ text: copy.empty, alert: false });
    expect(
      describeProviderTerminal(copy, {
        ok: true,
        status: { phase: "cancelled" },
      } as unknown as ProviderIntegrationResponse),
    ).toEqual({ text: copy.cancelled, alert: false });
  });

  it("the portal keys match in both locales", () => {
    const ja = providerCopy("ja");
    const en = providerCopy("en");
    expect(Object.keys(ja.portalFailures).sort()).toEqual(
      [...PORTAL_CODES].sort(),
    );
    expect(Object.keys(en.portalFailures).sort()).toEqual(
      [...PORTAL_CODES].sort(),
    );
    expect(typeof ja.identityCenterMethod).toBe(typeof en.identityCenterMethod);
    expect(typeof ja.portalSwitchToOidc).toBe(typeof en.portalSwitchToOidc);
    expect(typeof ja.portalSessionRemaining).toBe(
      typeof en.portalSessionRemaining,
    );
  });
});

describe("portalSessionRemaining", () => {
  it("shows minutes below one day, same as remainingSpan", () => {
    expect(portalSessionRemaining(NOW, "ja", NOW)).toBe("0分");
    expect(portalSessionRemaining(NOW - 5_000, "en", NOW)).toBe("0m");
    const justUnderDay = NOW + DAY_MS - 60_000;
    expect(portalSessionRemaining(justUnderDay, "ja", NOW)).toBe(
      remainingSpan(justUnderDay, "ja", NOW),
    );
    expect(portalSessionRemaining(justUnderDay, "ja", NOW)).toBe("23時間59分");
    expect(portalSessionRemaining(justUnderDay, "en", NOW)).toBe("23h 59m");
  });

  it("shows whole days from one day up", () => {
    expect(portalSessionRemaining(NOW + DAY_MS, "ja", NOW)).toBe("1日");
    expect(portalSessionRemaining(NOW + DAY_MS, "en", NOW)).toBe("1 day");
    expect(
      portalSessionRemaining(NOW + 3 * DAY_MS + 5 * 3_600_000, "ja", NOW),
    ).toBe("3日");
    expect(
      portalSessionRemaining(NOW + 3 * DAY_MS + 5 * 3_600_000, "en", NOW),
    ).toBe("3 days");
    expect(portalSessionRemaining(NOW + 2 * DAY_MS, "en", NOW)).toBe("2 days");
  });

  it("uses the current time when nowMs is omitted", () => {
    expect(portalSessionRemaining(Date.now() + 3 * DAY_MS + 60_000, "ja")).toBe(
      "3日",
    );
  });
});
