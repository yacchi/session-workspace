import { describe, expect, it } from "vitest";
import { createDiagnosticStateGate } from "../src/domain/diagnostic-state-gate";

describe("createDiagnosticStateGate", () => {
  it("reports the first state for a subject as changed and a repeat as unchanged", () => {
    const g = createDiagnosticStateGate();
    expect(g.changed("a", "x")).toBe(true);
    expect(g.changed("a", "x")).toBe(false);
  });

  it("reports a different state as changed, then its repeat as unchanged", () => {
    const g = createDiagnosticStateGate();
    g.changed("a", "x");
    expect(g.changed("a", "y")).toBe(true);
    expect(g.changed("a", "y")).toBe(false);
  });

  it("remembers only the last state, so returning to an earlier state is a change", () => {
    const g = createDiagnosticStateGate();
    expect(g.changed("a", "x")).toBe(true);
    expect(g.changed("a", "y")).toBe(true);
    expect(g.changed("a", "x")).toBe(true);
  });

  it("treats the empty string as a state", () => {
    const g = createDiagnosticStateGate();
    expect(g.changed("a", "")).toBe(true);
    expect(g.changed("a", "")).toBe(false);
  });

  it("keeps subjects independent of each other", () => {
    const g = createDiagnosticStateGate();
    expect(g.changed("a", "x")).toBe(true);
    expect(g.changed("b", "x")).toBe(true);
    expect(g.changed("a", "x")).toBe(false);
  });

  it("shares no state between gates", () => {
    const g1 = createDiagnosticStateGate();
    const g2 = createDiagnosticStateGate();
    expect(g1.changed("a", "x")).toBe(true);
    expect(g2.changed("a", "x")).toBe(true);
  });
});
