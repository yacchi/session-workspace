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

  it("revokes the delegation when the connection is lost", () => {
    expect(options).toContain(
      "onConnectionLost: () => aiMessagePanel.revokeDelegation()",
    );
  });
});
