import { describe, expect, it, vi } from "vitest";

import {
  agentInspectReply,
  effectiveProfilesOf,
} from "../src/application/assistant-reply";
import { ScriptInspection } from "../src/application/script-inspection";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import {
  MAX_INSPECT_RESULT_BYTES,
  type ScriptSource,
} from "../src/domain/script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import {
  validateScriptRequest,
  validateScriptResponse,
  type EffectiveProfileFields,
} from "../src/shared/script-messages";

const nonce = "inspect-test-nonce-0001";

const sources: ScriptSource[] = [
  {
    kind: "manual",
    providerId: "manual",
    providerName: "Manual",
    revision: "revision-1",
    text: "[profile first]\nrole_arn = arn:aws:iam::111122223333:role/Admin\n",
    profiles: [
      {
        name: "first",
        values: { role_arn: "arn:aws:iam::111122223333:role/Admin" },
      },
    ],
  },
];

const effective: EffectiveProfileFields[] = [
  {
    profileName: "first",
    accountRef: "111122223333",
    roleName: "Admin",
    displayName: null,
    region: null,
    color: null,
    usable: true,
    origin: "manual",
  },
];

const inspectRequest = (functionSource: string) => ({
  protocolVersion: 1 as const,
  nonce,
  type: "INSPECT_SCRIPT" as const,
  payload: { functionSource, sources, effective },
});

const run = (functionSource: string) =>
  executeScriptRequest(inspectRequest(functionSource));

describe("inspect runs the script's inspect function in the script sandbox", () => {
  it("returns what inspect returns, as JSON text, with truncated false", async () => {
    const response = await run(`
      function inspect(input) {
        return {
          profiles: input.effective.length,
          kinds: input.sources.map((source) => source.kind),
        };
      }
    `);

    expect(response.payload).toEqual({
      kind: "inspection",
      result: '{"profiles":1,"kinds":["manual"]}',
      truncated: false,
    });
  });

  it("gives inspect every effective profile, not only the first few", async () => {
    const many = Array.from({ length: 400 }, (_, index) => ({
      ...effective[0],
      profileName: `profile-${index}`,
    }));
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "INSPECT_SCRIPT",
      payload: {
        functionSource:
          "function inspect(input) { return input.effective.length; }",
        sources,
        effective: many,
      },
    });

    expect(response.payload).toEqual({
      kind: "inspection",
      result: "400",
      truncated: false,
    });
  });

  it("cuts a result over 64 KiB at a character boundary and says it was cut", async () => {
    const response = await run(
      `function inspect() { return "あ".repeat(${MAX_INSPECT_RESULT_BYTES}); }`,
    );

    expect(response.payload.kind).toBe("inspection");
    if (response.payload.kind !== "inspection") return;
    const bytes = new TextEncoder().encode(response.payload.result);
    expect(bytes.byteLength).toBeLessThanOrEqual(MAX_INSPECT_RESULT_BYTES);
    expect(bytes.byteLength).toBeGreaterThan(MAX_INSPECT_RESULT_BYTES - 4);
    expect(response.payload.truncated).toBe(true);
    expect(response.payload.result.startsWith('"あ')).toBe(true);
    expect(validateScriptResponse(response, nonce)).not.toBeNull();
  });

  it("fails with a code when inspect returns nothing that can be written as JSON", async () => {
    const response = await run("function inspect(input) {}");

    expect(response.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
    });
  });

  it("reports an error thrown by inspect with its code and its detail", async () => {
    const response = await run(
      'function inspect(input) { throw new Error("boom"); }',
    );

    expect(response.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
      detail: "Error: boom",
    });
  });

  it("requires the script to define function inspect(input)", async () => {
    const response = await run("const pipeline = [];");

    expect(response.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_SYNTAX_INVALID",
      detail: "The script has to define function inspect(input).",
    });
  });

  it("reports a syntax error and an import with their own codes", async () => {
    expect((await run("function inspect( {")).payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_SYNTAX_INVALID",
    });
    expect(
      (await run('import x from "y"; function inspect() { return 1; }'))
        .payload,
    ).toMatchObject({ kind: "failure", code: "SCRIPT_IMPORT_UNSUPPORTED" });
  });

  it("accepts only the effective fields as scalars", () => {
    expect(validateScriptRequest(inspectRequest("() => 1"))).not.toBeNull();
    expect(
      validateScriptRequest({
        ...inspectRequest("() => 1"),
        payload: {
          functionSource: "() => 1",
          sources,
          effective: [{ profileName: { nested: true } }],
        },
      }),
    ).toBeNull();
  });
});

describe("the agent's inspect reply", () => {
  it("refuses with VALUES_WITHHELD and never runs the script when values are off", async () => {
    const run = vi.fn(async () => ({
      ok: true as const,
      result: "{}",
      truncated: false,
    }));

    expect(await agentInspectReply({ includeValues: false, run })).toEqual({
      kind: "inspect",
      ok: false,
      code: "VALUES_WITHHELD",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("returns the result and the truncation flag when values are on", async () => {
    expect(
      await agentInspectReply({
        includeValues: true,
        run: async () => ({ ok: true, result: "[1]", truncated: true }),
      }),
    ).toEqual({ kind: "inspect", ok: true, result: "[1]", truncated: true });
  });

  it("returns the code and the detail of a failure when values are on", async () => {
    expect(
      await agentInspectReply({
        includeValues: true,
        run: async () => ({
          ok: false,
          code: "SCRIPT_RESULT_INVALID",
          detail: "Error: boom",
        }),
      }),
    ).toEqual({
      kind: "inspect",
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: "Error: boom",
    });
  });
});

describe("ScriptInspection hands the sources and the effective profiles to the executor", () => {
  const fakeExecutor = (
    answer: Awaited<ReturnType<ScriptExecutor["inspect"]>>,
  ) => {
    const calls: unknown[] = [];
    const executor = {
      validateSyntax: vi.fn(),
      run: vi.fn(),
      inspect: async (input: unknown) => {
        calls.push(input);
        return answer;
      },
    } as unknown as ScriptExecutor;
    return { executor, calls };
  };

  it("passes the sources exactly as the script gets them", async () => {
    const { executor, calls } = fakeExecutor({
      ok: true,
      kind: "inspection",
      result: "1",
      truncated: false,
    });
    const inspection = new ScriptInspection(executor, {
      read: async () => ({ sources, previousIni: "" }),
    });

    expect(
      await inspection.run("function inspect() { return 1; }", effective),
    ).toEqual({ ok: true, result: "1", truncated: false });
    expect(calls).toEqual([
      {
        functionSource: "function inspect() { return 1; }",
        sources,
        effective,
      },
    ]);
  });

  it("reports a missing source before it runs anything", async () => {
    const { executor, calls } = fakeExecutor({
      ok: true,
      kind: "inspection",
      result: "1",
      truncated: false,
    });
    const inspection = new ScriptInspection(executor, {
      read: async () => ({ sources: [], previousIni: "" }),
    });

    expect(await inspection.run("function inspect() {}", effective)).toEqual({
      ok: false,
      code: "SCRIPT_SOURCE_MISSING",
      detail: null,
    });
    expect(calls).toEqual([]);
  });
});

describe("effectiveProfilesOf lists every effective profile's fields", () => {
  it("keeps the same fields as the context reply, for each profile", () => {
    const configuration = {
      revision: 1,
      usableCount: 1,
      unusableCount: 0,
      profiles: [
        {
          profileName: "first",
          accountRef: "111122223333",
          roleName: "Admin",
          displayName: "First",
          region: "ap-northeast-1",
          color: null,
          tags: ["customer-config", "admin"],
          usable: true,
          origin: { kind: "manual" },
        },
      ],
    } as unknown as Parameters<typeof effectiveProfilesOf>[0];

    expect(effectiveProfilesOf(configuration)).toEqual([
      {
        profileName: "first",
        accountRef: "111122223333",
        roleName: "Admin",
        displayName: "First",
        region: "ap-northeast-1",
        color: null,
        tags: "customer-config,admin",
        usable: true,
        origin: "manual",
      },
    ]);
  });
});
