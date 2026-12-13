import { describe, expect, it } from "vitest";

import {
  buildScriptAiMessage,
  renderScriptAiInput,
  type ScriptAiMessageInput,
} from "../src/application/script-ai-message";
import type { ScriptSource } from "../src/domain/script";

const projectSource: ScriptSource = {
  kind: "project",
  providerId: "projects",
  providerName: "Projects",
  revision: null,
  projects: [
    {
      accountId: "210987654321",
      accountName: "Sample Project",
      roleArn: "arn:aws:iam::210987654321:role/managed/AccountFullAccessRole",
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    },
    {
      accountId: "111111111111",
      accountName: "Second Project",
      roleArn: "arn:aws:iam::111111111111:role/managed/AccountFullAccessRole",
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    },
  ],
};

const base = (
  sources: readonly ScriptSource[],
  patch: Partial<ScriptAiMessageInput> = {},
): ScriptAiMessageInput => ({
  includeValues: false,
  browserLanguage: "en-US",
  currentScript: "const pipeline = [];",
  diagnostic: null,
  input: { sources, previousIni: "" },
  ...patch,
});

describe("The AI message describes a project source", () => {
  it("shows only the shape of a project source without its values", () => {
    const message = buildScriptAiMessage(base([projectSource]));

    expect(message).toContain("Source 1: project");
    expect(message).toContain("projects: 2");
    expect(message).toContain(
      "fields: accountId, accountName, roleArn, idcInstanceArn",
    );
    expect(message).not.toContain("Sample Project");
    expect(message).not.toContain("210987654321");
  });

  it("includes the project values when they are allowed", () => {
    const rendered = renderScriptAiInput(
      { sources: [projectSource], previousIni: "" },
      true,
    );

    expect(rendered).toContain("Sample Project");
    expect(rendered).toContain(
      "arn:aws:iam::210987654321:role/managed/AccountFullAccessRole",
    );
  });

  it("limits the project values to fit the value budget", () => {
    const longName = "N".repeat(100);
    const projects = Array.from({ length: 400 }, (_, index) => ({
      accountId: String(100_000_000_000 + index),
      accountName: longName,
      roleArn: `arn:aws:iam::${100_000_000_000 + index}:role/managed/AccountFullAccessRole`,
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    }));
    const rendered = renderScriptAiInput(
      {
        sources: [{ ...projectSource, projects }],
        previousIni: "",
      },
      true,
    );

    expect(rendered).toContain("At most");
    expect(rendered).not.toContain("were omitted");
    const shown = rendered.match(/"accountId"/g)?.length ?? 0;
    expect(shown).toBeGreaterThan(0);
    expect(shown).toBeLessThan(400);
  });

  it("lists a project source beside identity-center and manual sources", () => {
    const identityCenter: ScriptSource = {
      kind: "identity-center",
      providerId: "sso",
      providerName: "Company SSO",
      revision: null,
      identity: {
        startUrl: "https://example-start.invalid/start",
        region: "us-east-1",
      },
      assignments: [],
    };
    const manual: ScriptSource = {
      kind: "manual",
      providerId: "manual",
      providerName: "My manual",
      revision: null,
      text: "",
      profiles: [],
    };

    const message = buildScriptAiMessage(
      base([identityCenter, projectSource, manual]),
    );

    expect(message).toContain("Source 1: identity-center");
    expect(message).toContain("Source 2: project");
    expect(message).toContain("Source 3: manual");
  });
});
