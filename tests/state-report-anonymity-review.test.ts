import { describe, expect, it } from "vitest";
import { anonymizeStateReport } from "../src/domain/state-report-anonymity";
import type { ProviderReportLine } from "../src/domain/state-report";
import { blankReport } from "./state-report-fixture";

const provider = (
  id: string,
  name: string,
  derivedFrom: string | null,
): ProviderReportLine => ({
  id,
  name,
  kind: "s3",
  enabled: true,
  method: null,
  authState: null,
  originsGranted: null,
  expiresAt: null,
  phase: null,
  failureCode: null,
  fetch: null,
  derivedFrom,
  tags: [],
});

describe("state report anonymity, review cases", () => {
  it("resolves derivedFrom to a provider listed after it", () => {
    const out = anonymizeStateReport({
      ...blankReport(),
      providers: [
        provider("first", "first", "second"),
        provider("second", "second", null),
      ],
    });
    expect(out.providers?.[0]?.derivedFrom).toBe(out.providers?.[1]?.name);
  });

  it("hides a lifecycle or recovery value outside the known vocabulary", () => {
    const out = anonymizeStateReport({
      ...blankReport(),
      lifecycle: [{ kind: "zqkind", state: "zqstate", profile: "—" }],
      recoveries: [{ state: "zqrecovery", profile: "—", slot: "—" }],
    });
    expect(JSON.stringify([out.lifecycle, out.recoveries])).not.toContain("zq");
  });

  it("assigns an ambiguous name cut at the detail limit to neither", () => {
    const detail = `code=${"A".repeat(63)} field=${"B".repeat(63)} status=${"C".repeat(42)} profile=dev`;
    expect(detail).toHaveLength(200);
    const out = anonymizeStateReport({
      ...blankReport(),
      profilesOfInterest: ["dev", "dev-admin"].map((name) => ({
        name,
        usable: true,
        hasSource: false,
        route: "assignment",
        lengthIsConfigurable: false,
      })),
      diagnostics: [
        {
          at: 1,
          providerId: "switch-role",
          area: "switch",
          level: "info",
          code: "X",
          detail,
        },
      ],
    });
    expect(out.diagnostics[0]?.detail).toMatch(/profile=other-\d+$/);
  });

  it("keeps a list of codes and hides a code value that identifies an account", () => {
    const event = (detail: string) => ({
      at: 1,
      providerId: "manual",
      area: "fetch" as const,
      level: "error" as const,
      code: "CANDIDATE_INVALID",
      detail,
    });
    const out = anonymizeStateReport({
      ...blankReport(),
      diagnostics: [
        event("status=CODE_A,CODE_B"),
        event("status=arn:aws:iam::999999999999:role/zq"),
        event("status=CODE_A,zq-999999999999"),
      ],
    });
    expect(out.diagnostics.map((item) => item.detail)).toEqual([
      "status=CODE_A,CODE_B",
      "status=other-1",
      "status=other-2",
    ]);
  });
});
