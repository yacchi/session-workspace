import { describe, expect, it } from "vitest";

import {
  scriptPreviewReply,
  expectationFailuresReply,
  failureReply,
} from "../src/application/assistant-reply";
import {
  providerFetchEvent,
  redactAssistantEvent,
} from "../src/application/assistant-event";
import { ScriptPreview } from "../src/application/script-preview";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import { DEFAULT_SCRIPT_SOURCE } from "../src/domain/default-script";
import {
  MAX_EXPECTATION_FAILURES,
  MAX_EXPECTATION_REASON_LENGTH,
  type ScriptSource,
} from "../src/domain/script";
import {
  expectCount,
  expectNoProfile,
  expectProfile,
} from "../src/sandbox/script-stages";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import { validateScriptResponse } from "../src/shared/script-messages";

const nonce = "expectation-test-nonce-0001";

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

const profile = (name: string) => ({
  name,
  values: { role_arn: "arn:aws:iam::111122223333:role/Admin" },
});

const runWith = (functionSource: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: { functionSource, sources, previousIni: "" },
  });

describe("expectation builders", () => {
  it("expectProfile holds when a profile's name is exactly the string", () => {
    const check = expectProfile("first");

    expect(check([profile("first")])).toBeNull();
    expect(check([profile("first-2")])).toBe('no profile matches "first"');
    expect(check([])).toBe('no profile matches "first"');
  });

  it("expectProfile matches a RegExp against the name, without keeping state between runs", () => {
    const check = expectProfile(/^prod-/g);
    const profiles = [profile("prod-admin")];

    expect(check(profiles)).toBeNull();
    expect(check(profiles)).toBeNull();
    expect(check([profile("dev-admin")])).toBe("no profile matches /^prod-/g");
  });

  it("expectNoProfile holds when no name matches, and names the pattern when one does", () => {
    expect(expectNoProfile("legacy")([profile("first")])).toBeNull();
    expect(expectNoProfile(/legacy/)([profile("legacy-1")])).toBe(
      "a profile matches /legacy/",
    );
  });

  it("expectCount holds between the bounds and says what it expected", () => {
    const between = expectCount(1, 2);

    expect(between([])).toBe("expected 1 to 2 profiles, found 0");
    expect(between([profile("a")])).toBeNull();
    expect(between([profile("a"), profile("b")])).toBeNull();
    expect(between([profile("a"), profile("b"), profile("c")])).toBe(
      "expected 1 to 2 profiles, found 3",
    );
    expect(expectCount(2)([profile("a")])).toBe(
      "expected at least 2 profiles, found 1",
    );
    expect(expectCount(0, 0)([])).toBeNull();
  });

  it("rejects arguments it cannot check, when it is built", () => {
    expect(() => expectProfile("")).toThrow(TypeError);
    expect(() => expectProfile(5 as unknown as string)).toThrow(TypeError);
    expect(() => expectNoProfile("")).toThrow(TypeError);
    expect(() => expectCount(-1)).toThrow(TypeError);
    expect(() => expectCount(1.5)).toThrow(TypeError);
    expect(() => expectCount(3, 2)).toThrow(TypeError);
    expect(() => expectCount(1, 2.5)).toThrow(TypeError);
    expect(() => expectCount(0, Number.POSITIVE_INFINITY)).not.toThrow();
  });
});

describe("expectations declared in a script are evaluated on the final profiles", () => {
  it("reports the failed expectations with the run's output", async () => {
    const response = await runWith(`
      const pipeline = [arw.nameAccounts];
      const expectations = [arw.expectProfile("first"), arw.expectCount(2)];
    `);

    expect(response.payload).toMatchObject({
      kind: "output",
      expectationFailures: ["expected at least 2 profiles, found 1"],
    });
    expect(validateScriptResponse(response, nonce)).not.toBeNull();
  });

  it("checks the profiles the pipeline returns, not the ones it was given", async () => {
    const response = await runWith(`
      const pipeline = [(profiles) => [
        ...profiles,
        { name: "added", values: { role_arn: "arn:aws:iam::111122223333:role/Admin" } },
      ]];
      const expectations = [arw.expectProfile("added"), arw.expectCount(2, 2)];
    `);

    expect(response.payload).toMatchObject({
      kind: "output",
      expectationFailures: [],
    });
  });

  it("counts an expectation that throws as a failure with a fixed reason, and keeps the output", async () => {
    const response = await runWith(`
      const pipeline = [arw.nameAccounts];
      const expectations = [() => { throw new Error("secret-value-xyz"); }];
    `);

    expect(response.payload).toMatchObject({
      kind: "output",
      expectationFailures: ["expectation 1 threw"],
    });
    expect(JSON.stringify(response.payload)).not.toContain("secret-value-xyz");
  });

  it("counts an expectation that returns neither null nor a string as a failure", async () => {
    const response = await runWith(`
      const pipeline = [arw.nameAccounts];
      const expectations = [arw.expectProfile("first"), () => 42, () => undefined];
    `);

    expect(response.payload).toMatchObject({
      kind: "output",
      expectationFailures: [
        "expectation 2 returned number instead of null or a reason",
        "expectation 3 returned nothing instead of null or a reason",
      ],
    });
  });

  it("flattens and bounds each reason, and keeps at most the first twenty", async () => {
    const long = "x".repeat(MAX_EXPECTATION_REASON_LENGTH + 50);
    const many = Array.from(
      { length: MAX_EXPECTATION_FAILURES + 5 },
      () => `() => ${JSON.stringify(long)}`,
    ).join(", ");
    const response = await runWith(`
      const pipeline = [arw.nameAccounts];
      const expectations = [${many}, () => "line one\\nline\\ttwo"];
    `);

    expect(response.payload.kind).toBe("output");
    if (response.payload.kind !== "output") return;
    const failures = response.payload.expectationFailures ?? [];
    expect(failures).toHaveLength(MAX_EXPECTATION_FAILURES);
    expect(failures[0]).toBe("x".repeat(MAX_EXPECTATION_REASON_LENGTH));
    expect(validateScriptResponse(response, nonce)).not.toBeNull();
  });

  it("refuses expectations that are not a list of functions, as a contract error", async () => {
    const response = await runWith(`
      const pipeline = [arw.nameAccounts];
      const expectations = "not a list";
    `);

    expect(response.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_SYNTAX_INVALID",
      detail:
        "expectations has to be an array of functions, each taking the profiles and returning null or the reason they are not met.",
    });
  });

  it("reports no expectations at all when the script declares none", async () => {
    const response = await runWith("const pipeline = [arw.nameAccounts];");

    expect(response.payload).toEqual({
      kind: "output",
      output: expect.any(String),
    });
  });

  it("gives the default script no expectations and no change in its reply", async () => {
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource: DEFAULT_SCRIPT_SOURCE,
        sources,
        previousIni: "",
      },
    });

    expect(response.payload.kind).toBe("output");
    expect(response.payload).not.toHaveProperty("expectationFailures");
  });
});

describe("expectations in the replies", () => {
  const succeeded = (expectationFailures?: string[]) => ({
    ok: true as const,
    rawIni:
      "[profile first]\nrole_arn = arn:aws:iam::111122223333:role/Admin\n",
    graph: {} as never,
    sources,
    ...(expectationFailures === undefined ? {} : { expectationFailures }),
  });

  it("adds expectations with ok and the reasons to a successful preview", () => {
    expect(
      scriptPreviewReply(succeeded(['no profile matches "x"']), true),
    ).toMatchObject({
      ok: true,
      expectations: { ok: false, failures: ['no profile matches "x"'] },
    });
    expect(scriptPreviewReply(succeeded([]), true)).toMatchObject({
      expectations: { ok: true, failures: [] },
    });
  });

  it("gives only the count of failures to a preview when values are withheld", () => {
    const reply = scriptPreviewReply(
      succeeded(['no profile matches "x"']),
      false,
    );

    expect(reply).toMatchObject({
      ok: true,
      expectations: { ok: false, count: 1 },
    });
    expect(JSON.stringify(reply)).not.toContain("no profile matches");
  });

  it("leaves expectations out of a preview whose script declares none", () => {
    expect(scriptPreviewReply(succeeded(), true)).not.toHaveProperty(
      "expectations",
    );
    expect(scriptPreviewReply(succeeded(), false)).not.toHaveProperty(
      "expectations",
    );
  });

  it("replies to a failed preview with its code and detail and no expectations", () => {
    expect(
      failureReply({ ok: false, code: "SCRIPT_TIMEOUT", detail: null }, true),
    ).toEqual({ ok: false, code: "SCRIPT_TIMEOUT", detail: null });
  });

  it("attaches the count and reasons to a refresh reply, and nothing when there are none", () => {
    expect(expectationFailuresReply([], true)).toBeNull();
    expect(expectationFailuresReply(["a", "b"], true)).toEqual({
      failures: 2,
      reasons: ["a", "b"],
    });
    expect(expectationFailuresReply(["a", "b"], false)).toEqual({
      failures: 2,
    });
  });

  it("attaches expectations to a provider-fetch event only when there are failures, and redacts the reasons when values are off", () => {
    expect(
      providerFetchEvent({
        providerId: "p",
        ok: true,
        code: null,
        profileCount: 1,
        expectationFailures: [],
        source: "ai",
      }),
    ).not.toHaveProperty("expectations");

    const event = providerFetchEvent({
      providerId: "p",
      ok: true,
      code: null,
      profileCount: 1,
      expectationFailures: ["a", "b"],
      source: "ai",
    });
    expect(event).toMatchObject({
      expectations: { failures: 2, reasons: ["a", "b"] },
    });
    expect(redactAssistantEvent(event, true)).toEqual(event);
    expect(redactAssistantEvent(event, false)).toMatchObject({
      expectations: { failures: 2 },
    });
    expect(
      (redactAssistantEvent(event, false) as { expectations: object })
        .expectations,
    ).not.toHaveProperty("reasons");
  });
});

describe("the preview passes the expectation failures through", () => {
  it("returns them from a successful run", async () => {
    const executor = {
      validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
      run: async () => ({
        ok: true,
        kind: "output",
        output:
          "[profile first]\nrole_arn = arn:aws:iam::111122223333:role/Admin\n",
        expectationFailures: ["expected at least 2 profiles, found 1"],
      }),
      inspect: async () => ({
        ok: false,
        code: "SCRIPT_RESULT_INVALID",
        detail: null,
      }),
    } as ScriptExecutor;
    const preview = new ScriptPreview(executor, {
      read: async () => ({ sources, previousIni: "" }),
    });

    expect(await preview.run("const pipeline = [];")).toMatchObject({
      ok: true,
      expectationFailures: ["expected at least 2 profiles, found 1"],
    });
  });
});
