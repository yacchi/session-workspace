import { describe, expect, it } from "vitest";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  eventTime,
  formatProviderDiagnostic,
} from "../src/application/provider-ui";

const firstAt = 1_700_000_000_000;
const at = firstAt + 90_000;

const event = (
  overrides: Partial<ProviderDiagnosticEvent> = {},
): ProviderDiagnosticEvent => ({
  at,
  providerId: "p1",
  area: "session",
  level: "info",
  code: "SESSION_LEGACY_CLEANUP",
  ...overrides,
});

describe("formatProviderDiagnostic", () => {
  it("shows neither a count nor a range for a row that happened once", () => {
    const line = formatProviderDiagnostic(event());

    expect(line).toBe(`${eventTime(at)} · info · SESSION_LEGACY_CLEANUP`);
    expect(line).not.toContain("×");
    expect(line).not.toContain("–");
  });

  it("shows neither a count nor a range for a single row with detail", () => {
    const line = formatProviderDiagnostic(event({ detail: "code=x" }));

    expect(line).toBe(
      `${eventTime(at)} · info · SESSION_LEGACY_CLEANUP · code=x`,
    );
    expect(line).not.toContain("×");
    expect(line).not.toContain("–");
  });

  it("shows the count alone when the first time is unknown", () => {
    const line = formatProviderDiagnostic(
      event({ count: 2, detail: "code=x" }),
    );

    expect(line).toBe(
      `${eventTime(at)} · info · SESSION_LEGACY_CLEANUP · ×2 · code=x`,
    );
    expect(line).not.toContain("–");
  });

  it("shows the count with the first and latest times joined by an en dash", () => {
    const line = formatProviderDiagnostic(
      event({ count: 7, firstAt, detail: "code=x" }),
    );

    expect(line).toBe(
      `${eventTime(at)} · info · SESSION_LEGACY_CLEANUP · ×7 ${eventTime(firstAt)}–${eventTime(at)} · code=x`,
    );
  });

  it("ends with the range when there is no detail", () => {
    const line = formatProviderDiagnostic(event({ count: 7, firstAt }));

    expect(line).toBe(
      `${eventTime(at)} · info · SESSION_LEGACY_CLEANUP · ×7 ${eventTime(firstAt)}–${eventTime(at)}`,
    );
    expect(line.endsWith(" · ")).toBe(false);
  });
});
