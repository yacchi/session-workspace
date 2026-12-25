import { describe, expect, it } from "vitest";

import {
  buildAgentContextReply,
  manualIniContext,
  scriptPreviewReply,
} from "../src/application/assistant-reply";
import { ScriptPreview } from "../src/application/script-preview";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import type { ScriptSource } from "../src/domain/script";
import { scriptTypesSourceOf } from "../src/domain/script-types";
import { MAX_AI_MESSAGE_VALUES_CHARS } from "../src/application/script-ai-message";

const manual: ScriptSource = {
  kind: "manual",
  providerId: "manual",
  providerName: "My manual",
  revision: null,
  text: "[profile secret-profile-name]\nrole_arn = arn:aws:iam::111122223333:role/ProdAdminRole\n",
  profiles: null,
};

const INI = [
  "[profile secret-profile-name]",
  "role_arn = arn:aws:iam::111122223333:role/ProdAdminRole",
  "color = #cc0000",
  "custom_key = secret-value-xyz",
  "secret-value-xyz! = nope",
  `${"k".repeat(65)} = too-long-name`,
  "",
  "[profile second-profile]",
  "role_arn = arn:aws:iam::111122223333:role/Other",
  "",
].join("\n");

const previewOf = async (
  outcome: Awaited<ReturnType<ScriptExecutor["run"]>>,
) => {
  const executor = {
    validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
    run: async () => outcome,
  } as unknown as ScriptExecutor;
  return new ScriptPreview(executor, {
    read: async () => ({ sources: [manual], previousIni: "" }),
  }).run("const pipeline = [];");
};

describe("The script part of the preview reply", () => {
  it("with the checkbox off carries only the shape of the result", async () => {
    const result = await previewOf({ ok: true, kind: "output", output: INI });
    const reply = scriptPreviewReply(result, false);
    const text = JSON.stringify(reply);

    for (const value of [
      "secret-profile-name",
      "secret-value-xyz",
      "111122223333",
      "ProdAdminRole",
      "cc0000",
      "second-profile",
      "My manual",
      "providerName",
      "rawIni",
    ])
      expect(text).not.toContain(value);
    expect(reply).toEqual({
      ok: true,
      profileCount: 2,
      keys: [
        { name: "color", profiles: 1 },
        { name: "role_arn", profiles: 2 },
      ],
      otherKeys: 3,
    });
  });

  it("with the checkbox off withholds the detail of a failure and says it was withheld", () => {
    const detail = "no colour for arn:aws:iam::111122223333:role/secret-role";
    const reply = scriptPreviewReply(
      { ok: false, code: "SCRIPT_RESULT_INVALID", detail },
      false,
    );

    expect(reply).toEqual({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detailWithheld: true,
    });
    expect(JSON.stringify(reply)).not.toContain("111122223333");
  });

  it("with the checkbox on includes the raw result and the failure detail", async () => {
    const result = await previewOf({ ok: true, kind: "output", output: INI });
    const reply = scriptPreviewReply(result, true);

    expect(reply).toEqual({
      ok: true,
      profileCount: 2,
      rawIni: INI,
    });
    expect(
      scriptPreviewReply(
        { ok: false, code: "SCRIPT_RESULT_INVALID", detail: "why" },
        true,
      ),
    ).toEqual({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: "why",
    });
  });

  it("cuts a large raw result and says so", async () => {
    const big = `[profile p]\nrole_arn = ${"x".repeat(MAX_AI_MESSAGE_VALUES_CHARS + 100)}\n`;
    const result = await previewOf({ ok: true, kind: "output", output: big });
    const reply = scriptPreviewReply(result, true) as {
      rawIni: string;
      truncated?: boolean;
    };

    expect(reply.rawIni.length).toBe(MAX_AI_MESSAGE_VALUES_CHARS);
    expect(reply.truncated).toBe(true);
  });
});

describe("The context reply the agent receives", () => {
  it("shows the shape of the input and no values unless the checkbox is on", () => {
    const input = {
      sources: [manual],
      previousIni: "[profile secret-profile-name]\n",
    };
    const off = buildAgentContextReply({
      extensionVersion: "1.2.3",
      script: "const pipeline = [];",
      input,
      manualIni: "",
      effective: null,
      includeValues: false,
    });
    const on = buildAgentContextReply({
      extensionVersion: "1.2.3",
      script: "const pipeline = [];",
      input,
      manualIni: "",
      effective: null,
      includeValues: true,
    });

    expect(off.input).not.toContain("111122223333");
    expect(off.includesValues).toBe(false);
    expect(on.input).toContain("111122223333");
    expect(off.types).toBe(scriptTypesSourceOf("en"));
    expect(off.typesPath).toBe("examples/script.d.ts");
    expect(off).not.toHaveProperty("scriptTruncated");
  });

  it("shows who is signed in only when the values are shown", () => {
    const base = {
      accountId: "123456789012",
      roleName: "ExampleAdmin",
      sessionName: "example-session",
    };
    const common = {
      script: "const pipeline = [];",
      input: { sources: [manual], previousIni: "" },
      manualIni: "",
      effective: null,
    };
    const on = buildAgentContextReply({
      extensionVersion: "1.2.3",
      ...common,
      signedIn: base,
      includeValues: true,
    });
    const off = buildAgentContextReply({
      extensionVersion: "1.2.3",
      ...common,
      signedIn: base,
      includeValues: false,
    });

    expect(on.signedIn).toEqual(base);
    expect(off.signedIn).toEqual({ observed: true });
    expect(JSON.stringify(off)).not.toContain("123456789012");
    expect(JSON.stringify(off)).not.toContain("ExampleAdmin");
    expect(JSON.stringify(off)).not.toContain("example-session");
    expect(on.input).not.toContain("123456789012");
  });

  it("reports nothing observed as null, or as not observed without values", () => {
    const common = {
      script: "const pipeline = [];",
      input: null,
      manualIni: "",
      effective: null,
      signedIn: null,
    };

    expect(
      buildAgentContextReply({
        extensionVersion: "1.2.3",
        ...common,
        includeValues: true,
      }).signedIn,
    ).toBeNull();
    expect(
      buildAgentContextReply({
        extensionVersion: "1.2.3",
        ...common,
        includeValues: false,
      }).signedIn,
    ).toEqual({
      observed: false,
    });
  });

  it("omits signedIn when the caller did not read it", () => {
    const reply = buildAgentContextReply({
      extensionVersion: "1.2.3",
      script: "const pipeline = [];",
      input: null,
      manualIni: "",
      effective: null,
      includeValues: true,
    });

    expect(reply).not.toHaveProperty("signedIn");
  });

  it("says when there is no input yet and when the script was cut, in English", () => {
    const reply = buildAgentContextReply({
      extensionVersion: "1.2.3",
      script: "a".repeat(120_010),
      input: null,
      manualIni: "",
      effective: null,
      includeValues: false,
    });

    expect(reply.input).toContain("No input is available yet");
    expect(reply.scriptTruncated).toBe(true);
    expect(reply.script.length).toBe(120_000);
    expect(reply.typesPath).toBe("examples/script.d.ts");
    expect(reply.types).toBe(scriptTypesSourceOf("en"));
    expect(reply).not.toHaveProperty("locale");
  });
});

describe("The manual configuration in the context", () => {
  it("counts key names that are not known and never shows them", () => {
    const text = [
      "[profile one]",
      "region = us-east-1",
      "acct_210987654321 = x",
      "",
      "[profile two]",
      "acct_210987654321 = y",
      "",
      "[sso-session s]",
      "sso_region = us-east-1",
      "",
    ].join("\n");
    const reply = manualIniContext(text, false);

    expect(JSON.stringify(reply)).not.toContain("210987654321");
    expect(reply).toStrictEqual({
      bytes: new TextEncoder().encode(text).byteLength,
      sections: [
        { kind: "profile", count: 2, keys: ["region"], otherKeys: 1 },
        { kind: "sso-session", count: 1, keys: ["sso_region"] },
      ],
    });
  });
});
