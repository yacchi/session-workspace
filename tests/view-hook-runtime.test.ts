import { describe, expect, it } from "vitest";

import { normalizeControls } from "../src/domain/view-hooks";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const nonce = "0123456789abcdef";
const pipeline = "const pipeline = [];";
const profile = {
  name: "a",
  label: "a",
  accountRef: "210987654321",
  accountName: null,
  roleName: "ExampleRole",
  tags: [],
  source: null,
  priority: null,
  region: null,
};
const profiles = [
  profile,
  { ...profile, name: "b", label: "b" },
  { ...profile, name: "c", label: "c" },
];
const context = {
  controls: { prod: true },
  current: null,
  sessions: [],
  enterable: ["a", "b"],
  tags: ["dev"],
  order: "name" as const,
  tagRules: [{ tag: "dev", listed: "always" as const }],
};

const describeHooks = (functionSource: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "DESCRIBE_VIEW_HOOKS",
    payload: { functionSource },
  });

const runVisible = (functionSource: string, overrides = {}) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_VISIBLE_PROFILES",
    payload: { functionSource, profiles, context, ...overrides },
  });

const runControls = (functionSource: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_CONTROLS",
    payload: { functionSource, context },
  });

const failure = (result: Awaited<ReturnType<typeof describeHooks>>) =>
  result.payload.kind === "failure" ? result.payload : null;

describe("view-hook script runtime", () => {
  it("describes absent and expression-form hooks", async () => {
    await expect(describeHooks(pipeline)).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: false, visibleProfiles: false },
    });
    await expect(
      describeHooks("({ pipeline: [], visibleProfiles: (p) => p })"),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: false, visibleProfiles: true },
    });
  });

  it("describes controls functions without executing them", async () => {
    for (const functionSource of [
      `${pipeline}\nconst controls = 42;`,
      `${pipeline}\nfunction controls() { return 1; }`,
    ]) {
      await expect(describeHooks(functionSource)).resolves.toEqual({
        protocolVersion: 1,
        nonce,
        type: "SCRIPT_RESULT",
        payload: {
          kind: "view-hooks",
          controls: false,
          visibleProfiles: false,
        },
      });
    }
    await expect(
      describeHooks(
        `${pipeline}\nfunction controls() { throw new Error("x"); }\nfunction visibleProfiles(p) { return p; }`,
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: true, visibleProfiles: true },
    });
    await expect(
      describeHooks(
        "({ pipeline: [], controls(context) { return []; }, visibleProfiles(p, c) { return p; } })",
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: true, visibleProfiles: true },
    });
  });

  it("rejects array-form controls when visibility is declared", async () => {
    for (const value of ['[{ kind: "toggle", id: "a", label: "A" }]', "null"]) {
      await expect(
        describeHooks(
          `${pipeline}\nconst controls = ${value};\nfunction visibleProfiles(p) { return p; }`,
        ),
      ).resolves.toEqual({
        protocolVersion: 1,
        nonce,
        type: "SCRIPT_RESULT",
        payload: {
          kind: "failure",
          code: "SCRIPT_RESULT_INVALID",
          detail:
            "controls has to be a function taking the context and returning the controls to show.",
        },
      });
      await expect(
        runControls(`${pipeline}\nconst controls = ${value};`),
      ).resolves.toEqual({
        protocolVersion: 1,
        nonce,
        type: "SCRIPT_RESULT",
        payload: {
          kind: "failure",
          code: "SCRIPT_RESULT_INVALID",
          detail: "The script has to declare function controls(context).",
        },
      });
    }
  });

  it("reports invalid declarations and source failures", async () => {
    await expect(
      describeHooks(`${pipeline}\nconst visibleProfiles = 1;`),
    ).resolves.toMatchObject({
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
      },
    });

    const invalidControls = [
      { kind: "toggle", id: "a", label: "A" },
      { kind: "toggle", id: "a", label: "B" },
    ];
    const normalized = normalizeControls(invalidControls);
    if (normalized.ok) {
      throw new Error("expected invalid controls");
    }
    await expect(
      runControls(
        `function controls() { return ${JSON.stringify(invalidControls)}; }`,
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: normalized.detail,
      },
    });

    for (const functionSource of ['eval("x")', "const pipeline = ["]) {
      const code = functionSource.startsWith("eval")
        ? "SCRIPT_IMPORT_UNSUPPORTED"
        : "SCRIPT_SYNTAX_INVALID";
      await expect(describeHooks(functionSource)).resolves.toMatchObject({
        payload: { kind: "failure", code },
      });
      await expect(runVisible(functionSource)).resolves.toMatchObject({
        payload: { kind: "failure", code },
      });
      await expect(runControls(functionSource)).resolves.toMatchObject({
        payload: { kind: "failure", code },
      });
    }
    await expect(
      describeHooks(`${pipeline}\nthrow new Error("x");`),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "failure",
        code: "SCRIPT_SYNTAX_INVALID",
        detail: "Error: x",
      },
    });
  });

  it("returns names from profiles and preserves their order", async () => {
    await expect(
      runVisible(
        `${pipeline}\nfunction visibleProfiles(profiles) { return [profiles[2], "a", "a", "zzz"]; }`,
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "visible-profiles", names: ["c", "a", "a", "zzz"] },
    });
    await expect(
      runVisible(
        `${pipeline}\nasync function visibleProfiles(p, c) { return p.filter((x) => c.enterable.has(x.name)).map((x) => x.name); }`,
      ),
    ).resolves.toMatchObject({
      payload: { kind: "visible-profiles", names: ["a", "b"] },
    });
  });

  it("rejects missing, malformed, and rejected visible-profile results", async () => {
    await expect(runVisible(pipeline)).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail:
          "The script has to declare function visibleProfiles(profiles, context).",
      },
    });
    for (const functionSource of [
      `${pipeline}\nfunction visibleProfiles() { return "a"; }`,
      `${pipeline}\nfunction visibleProfiles() { return [""]; }`,
      `${pipeline}\nfunction visibleProfiles() { return [{ label: "a" }]; }`,
      `${pipeline}\nfunction visibleProfiles() { return Array(4097).fill("a"); }`,
    ]) {
      const result = await runVisible(functionSource);
      expect(failure(result)).toEqual({
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail:
          "visibleProfiles has to return a list of profile names or profiles.",
      });
    }
    await expect(
      runVisible(
        `${pipeline}\nasync function visibleProfiles() { throw new Error("no"); }`,
      ),
    ).resolves.toMatchObject({
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: "Error: no",
      },
    });
    await expect(
      runVisible(
        `${pipeline}\nfunction visibleProfiles() { return Promise.reject(new Error("no")); }`,
      ),
    ).resolves.toMatchObject({
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: "Error: no",
      },
    });
  });

  it("runs controls and normalizes their returned list", async () => {
    await expect(
      runControls(
        `${pipeline}\nfunction controls(context) { return [{ kind: "toggle", id: "prod", label: "  Prod  ", default: context.controls.prod ?? false, extra: 1 }]; }\nfunction visibleProfiles(p) { return p; }`,
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "controls",
        controls: [
          { kind: "toggle", id: "prod", label: "Prod", default: true },
        ],
      },
    });
    await expect(
      runControls(
        '({ pipeline: [], controls(context) { return context.enterable.has("a") && !context.enterable.has("c") ? [{ kind: "toggle", id: "t", label: "T" }] : []; }, visibleProfiles(p) { return p; } })',
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "controls",
        controls: [{ kind: "toggle", id: "t", label: "T", default: false }],
      },
    });
    await expect(
      runControls(
        'async function controls() { await null; return [{ kind: "select", id: "env", label: "Env", options: [{ value: "dev", label: "Dev" }, { value: "prd", label: "Prd" }] }]; }',
      ),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "controls",
        controls: [
          {
            kind: "select",
            id: "env",
            label: "Env",
            options: [
              { value: "dev", label: "Dev" },
              { value: "prd", label: "Prd" },
            ],
            default: "dev",
          },
        ],
      },
    });
  });

  it("rejects missing and malformed controls results", async () => {
    for (const functionSource of [
      `${pipeline}\nfunction visibleProfiles(p) { return p; }`,
    ]) {
      await expect(runControls(functionSource)).resolves.toEqual({
        protocolVersion: 1,
        nonce,
        type: "SCRIPT_RESULT",
        payload: {
          kind: "failure",
          code: "SCRIPT_RESULT_INVALID",
          detail: "The script has to declare function controls(context).",
        },
      });
    }
    await expect(
      runControls("function controls() { return 42; }"),
    ).resolves.toEqual({
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: "controls has to return an array of controls.",
      },
    });
  });

  it("reports controls errors and protects their context", async () => {
    await expect(
      runControls('function controls() { throw new Error("no"); }'),
    ).resolves.toMatchObject({
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: "Error: no",
      },
    });
    await expect(
      runControls('async function controls() { throw new Error("no"); }'),
    ).resolves.toMatchObject({
      payload: {
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: "Error: no",
      },
    });
    for (const functionSource of [
      "function controls(context) { context.controls.prod = false; return []; }",
      "function controls(context) { context.sessions.push(1); return []; }",
    ]) {
      await expect(runControls(functionSource)).resolves.toMatchObject({
        payload: {
          kind: "failure",
          code: "SCRIPT_RESULT_INVALID",
          detail: expect.stringContaining("TypeError"),
        },
      });
    }
    expect(Object.isFrozen(context.controls)).toBe(false);
  });

  it("hands visibleProfiles the selected tags, the order and the tag rules", async () => {
    await expect(
      runVisible(
        `${pipeline}\nfunction visibleProfiles(p, c) { return c.order === "name" && c.tagRules[0].listed === "always" ? p.filter((x) => c.tags.every((t) => x.tags.includes(t))) : []; }`,
        {
          profiles: [
            { ...profile, name: "a", tags: ["dev"] },
            { ...profile, name: "b", tags: [] },
          ],
        },
      ),
    ).resolves.toMatchObject({
      payload: { kind: "visible-profiles", names: ["a"] },
    });
    for (const functionSource of [
      `${pipeline}\nfunction visibleProfiles(p, c) { c.tags.push("x"); return []; }`,
      `${pipeline}\nfunction visibleProfiles(p, c) { c.tagRules[0].listed = "search"; return []; }`,
    ]) {
      const result = await runVisible(functionSource);
      expect(failure(result)).toMatchObject({ code: "SCRIPT_RESULT_INVALID" });
    }
    expect(Object.isFrozen(context.tags)).toBe(false);
  });

  it("hands visibleProfiles frozen copies and a Set of enterable names", async () => {
    const mutationSources = [
      `${pipeline}\nfunction visibleProfiles(profiles) { profiles.push(profiles[0]); return []; }`,
      `${pipeline}\nfunction visibleProfiles(profiles) { profiles[0].tags.push("x"); return []; }`,
      `${pipeline}\nfunction visibleProfiles(profiles, context) { context.controls.prod = false; return []; }`,
    ];
    for (const functionSource of mutationSources) {
      const result = await runVisible(functionSource);
      expect(failure(result)).toEqual({
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: expect.stringContaining("TypeError"),
      });
    }
    expect(Object.isFrozen(profiles[0])).toBe(false);
    expect(Object.isFrozen(profiles[0].tags)).toBe(false);
    expect(Object.isFrozen(context.controls)).toBe(false);
  });
});
