import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const options = readFileSync(
  resolve(import.meta.dirname, "..", "src/options.ts"),
  "utf8",
);

describe("Where the options page announces user operations to the AI", () => {
  it("redacts every event with the values checkbox before it is posted", () => {
    expect(options).toContain(
      "redactAssistantEvent(event, aiMessagePanel.includeValues())",
    );
    expect(options).toContain("agentSession.notify(");
  });

  it("announces a fetch from the provider list as the user's, and one from refresh as the AI's", () => {
    expect(options).toContain(
      'announceFetch(providerId, outcome.ok, outcome.code, "user")',
    );
    expect(options).toContain(
      'announceFetch(entry.id, outcome.ok, outcome.code, "ai")',
    );
  });

  it("announces a save made in the form for each of the four items", () => {
    for (const item of ["manualIni", "script", "settings", "providers"])
      expect(options).toContain(`announce({ type: "saved", item: "${item}" })`);
  });

  it("hands panel events to the same announcer and offers apply and refresh to the session", () => {
    expect(options).toContain("onEvent: (event) => {");
    expect(options).toContain("apply: async (proposal) =>");
    expect(options).toContain("refresh: async (providerId) =>");
    expect(options).toContain("aiMessagePanel.applyByAgent(");
  });

  it("checks, and does not request, the host permission when the AI adopts providers", () => {
    expect(options).toContain("agentGates: {");
    expect(options).toContain("hasExactS3ObjectHostPermissions(targets)");
  });

  it("asks the user to confirm provider changes the AI adopts, before checking the permission", () => {
    const bodyOf = (declaration: string): string => {
      const start = options.indexOf(declaration);
      expect(start).toBeGreaterThanOrEqual(0);
      return options.slice(start, options.indexOf("\n};\n", start));
    };
    const check = bodyOf("const checkProviderAccess = async");
    expect(check).toContain("providersPlanNeedsConfirmation(plan)");
    expect(check.indexOf("providersPlanNeedsConfirmation(plan)")).toBeLessThan(
      check.indexOf("hasExactS3ObjectHostPermissions(targets)"),
    );
    const adopt = bodyOf("const adoptProviders = async");
    const gate = adopt.indexOf("if (requireGrantedAccess) {");
    expect(gate).toBeGreaterThanOrEqual(0);
    expect(
      adopt.indexOf("providersPlanNeedsConfirmation(plan)"),
    ).toBeGreaterThan(gate);
    expect(adopt.indexOf("providersPlanNeedsConfirmation(plan)")).toBeLessThan(
      adopt.indexOf("hasExactS3ObjectHostPermissions(targets)"),
    );
    expect(bodyOf("const requestProviderAccess = async")).not.toContain(
      "providersPlanNeedsConfirmation",
    );
  });

  it("revokes the delegation when the connection is lost and checks the permission against the plan being saved", () => {
    expect(options).toContain(
      "onConnectionLost: () => aiMessagePanel.revokeDelegation()",
    );
    expect(options).toContain("agentAdopters: {");
    expect(options).toContain("adoptProviders(text, true)");
    expect(options).toContain("providerAccessTargets(plan.providers)");
  });
});
