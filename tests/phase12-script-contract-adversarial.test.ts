import { describe, expect, it, vi } from "vitest";

import { resolveScriptOutput, readSourceProfiles } from "../src/domain/script";
import { parseIni } from "../src/domain/ini";
import type { ScriptObjectSource } from "../src/domain/script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import { ScriptSandboxHost } from "../src/sandbox/sandbox-host";
import { SandboxScriptAdapter } from "../src/infrastructure/sandbox-script-adapter";
import type {
  SandboxFramePort,
  SandboxWindowPort,
} from "../src/infrastructure/sandbox-frame";
import type { ScriptResponse } from "../src/shared/script-messages";

const nonce = "0123456789abcdef";
// A script answers with profiles, so what it returns and what the sandbox
// writes are two forms of one thing. Both are stated once, here, so an
// expectation never has to re-derive the writer's spacing by hand.
const sampleProfilesSource =
  '[{ name: "sample", values: { aws_account_id: "123456789012", role_name: "ReadOnly", region: "us-east-1" } }]';
const sampleIni =
  "[profile sample]\naws_account_id = 123456789012\nrole_name = ReadOnly\nregion = us-east-1\n";

const validateSyntax = async (functionSource: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "VALIDATE_SCRIPT",
    payload: { functionSource },
  });

const sourceEntry = (text: string): ScriptObjectSource => ({
  kind: "s3",
  providerId: "s3-config",
  providerName: "Test provider",
  identity: { region: "us-east-1", bucket: "configuration", key: "roles.json" },
  revision: null,
  text,
  // The payload these tests hand over is JSON, so the extension read no
  // profiles out of it — which is a real state, not a missing field.
  profiles: null,
});

// The shape a script takes is not what these tests are about — they are about
// what a run may reach, return and be told. A test writes the body it cares
// about as a function of the sources, and this puts it in a pipeline; the ones
// that ARE about the shape build their own script.
const asPipeline = (functionSource: string): string =>
  `const pipeline = [(profiles, context) => (${functionSource})(context.sources)];`;

const run = async (functionSource: string, sourceText = "{}") =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: {
      functionSource: asPipeline(functionSource),
      sources: [sourceEntry(sourceText)],
      previousIni: "",
    },
  });

describe("phase12 script contract adversarial", () => {
  it("accepts scripts declaring `function` and named inner helpers, but still rejects every dynamic-code escape", async () => {
    const acceptedSource = `
      function helper(name) {
        return name.toUpperCase();
      }
      function AsyncFunctionLookingName() {
        return helper("sample");
      }
      const pipeline = [() => ${sampleProfilesSource}];
    `;
    const accepted = await validateSyntax(acceptedSource);
    expect(accepted.payload).toEqual({ kind: "syntax-valid" });
    // A BODY, so it goes in as written rather than through the wrapper the
    // other tests use.
    const ran = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource: acceptedSource,
        sources: [sourceEntry("{}")],
        previousIni: "",
      },
    });
    expect(ran.payload).toEqual({ kind: "output", output: sampleIni });

    const rejections = [
      `() => { const F = new Function("return 1"); return F(); }`,
      `() => eval("1")`,
      `() => import("./evil.js")`,
      `() => { importScripts("./evil.js"); return ${sampleProfilesSource}; }`,
      // Escaped spellings must not slip past a literal-string check: the
      // engine reads these as the dynamic-code constructors themselves.
      `() => { const f = new \\u0046unction("return 1"); return f(); }`,
      `() => { const f = new \\u{46}unction("return 1"); return f(); }`,
      `() => new Async\\u0046unction("return 1")`,
      `() => new Generator\\u0046unction("return 1")`,
      `() => \\u0065val("1")`,
      `() => \\u0069mport("./evil.js")`,
    ];
    for (const source of rejections) {
      const result = await validateSyntax(source);
      expect(result.payload).toEqual({
        kind: "failure",
        code: "SCRIPT_IMPORT_UNSUPPORTED",
      });
    }
  });

  // The script runs INSIDE the sandbox frame now, so nothing in the sandbox
  // can interrupt it: the parent's timer is the whole of the runaway
  // protection, and it works by destroying the frame the script is wedged in.
  it("cuts off a script that hangs on a promise that never settles, and still works on the next attempt", async () => {
    vi.useFakeTimers();
    try {
      const parentListeners = new Set<(event: MessageEvent<unknown>) => void>();
      const parentWindow = {
        addEventListener: (
          _type: "message",
          listener: (event: MessageEvent<unknown>) => void,
        ) => parentListeners.add(listener),
        removeEventListener: (
          _type: "message",
          listener: (event: MessageEvent<unknown>) => void,
        ) => parentListeners.delete(listener),
      };
      // A frame wired to a real sandbox host running the real runtime: what
      // the extension does, minus the browser.
      class WiredFrame implements SandboxFramePort {
        recreated = 0;
        created = 0;
        private window: SandboxWindowPort | null = null;

        ready(): Promise<SandboxWindowPort | null> {
          if (!this.window) {
            this.created += 1;
            this.window = this.build();
          }
          return Promise.resolve(this.window);
        }

        recreate(): void {
          this.recreated += 1;
          this.window = null;
        }

        private build(): SandboxWindowPort {
          const window: SandboxWindowPort = {
            postMessage: (message) => {
              host.handleParentMessage({
                source: "parent-window",
                origin: "chrome-extension://abcdefghijklmnopqrstuvwxyzabcdef",
                data: message,
              });
            },
          };
          const host = new ScriptSandboxHost(
            "parent-window",
            executeScriptRequest,
            (response: ScriptResponse) => {
              for (const listener of [...parentListeners])
                listener({
                  source: window,
                  origin: "null",
                  data: response,
                } as unknown as MessageEvent<unknown>);
            },
          );
          return window;
        }
      }
      const frame = new WiredFrame();
      const adapter = new SandboxScriptAdapter(
        parentWindow,
        frame,
        () => nonce,
        2_000,
      );

      const hanging = adapter.run({
        functionSource: "const pipeline = [async () => new Promise(() => {})];",
        sources: [sourceEntry("{}")],
        previousIni: "",
      });
      await vi.advanceTimersByTimeAsync(2_001);
      expect(await hanging).toEqual({
        ok: false,
        code: "SCRIPT_TIMEOUT",
        detail: null,
      });
      expect(frame.recreated).toBe(1);

      const next = await adapter.run({
        functionSource: `const pipeline = [() => (${sampleProfilesSource})];`,
        sources: [sourceEntry("{}")],
        previousIni: "",
      });
      expect(next).toEqual({ ok: true, kind: "output", output: sampleIni });
      expect(frame.created).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects structured output carrying a prototype-polluting key without touching Object.prototype", async () => {
    const before = Object.getPrototypeOf({}) as Record<string, unknown>;
    expect((before as Record<string, unknown>).polluted).toBeUndefined();

    const pollutingSource = `() => ([
      { name: "sample", values: { __proto__: { polluted: "yes" }, region: "us-east-1" } },
    ])`;
    const response = await run(pollutingSource);
    expect(response.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_OUTPUT_INVALID",
    });
    expect(
      (Object.getPrototypeOf({}) as Record<string, unknown>).polluted,
    ).toBeUndefined();

    // Same attack, exercised directly against the domain-level resolver.
    const direct = resolveScriptOutput(
      JSON.parse(
        '[{"name":"sample","values":{"__proto__":{"polluted":"yes"},"region":"us-east-1"}}]',
      ),
    );
    expect(direct.ok).toBe(false);
    expect(
      (Object.getPrototypeOf({}) as Record<string, unknown>).polluted,
    ).toBeUndefined();
  });

  it("writes structured output faithfully, and rejects the retired INI-text and wrapper forms rather than reconciling them", async () => {
    const structuredSource = `() => ([{ name: "sample", values: { region: "eu-west-1" } }])`;
    const structuredForm = await run(structuredSource);
    expect(structuredForm.payload.kind).toBe("output");
    const structuredOutput =
      structuredForm.payload.kind === "output"
        ? structuredForm.payload.output
        : "";
    expect(structuredOutput).toContain("region = eu-west-1");

    // A script written against a retired output form must be told so. Both
    // used to be accepted, and silently reconciling either one would make the
    // returned configuration depend on which form the author happened to use.
    // Caught a step earlier now, and named by stage: a pipeline checks what
    // each stage returned before the next one is handed it, so the answer says
    // WHERE the wrong shape came from rather than only that one arrived.
    const iniTextForm = await run(`() => ${JSON.stringify(sampleIni)}`);
    expect(iniTextForm.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
      detail:
        "TypeError: Stage 1 of 1 returned string instead of a list of profiles. A stage that changes nothing returns the list it was given.",
    });
    const wrapperForm = await run(
      `() => ({ kind: "profiles", profiles: [{ name: "sample", values: { region: "eu-west-1" } }], sections: [] })`,
    );
    expect(wrapperForm.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
    });
  });

  it("gives the sandboxed script no host-capable surface, and no second argument to find one in", async () => {
    // A script that enumerates what it was handed must find one argument and
    // no host namespace: the capability-carrying context is gone, so there is
    // nothing there to discover a way out of the sandbox through.
    const introspectionSource = `(...args) => {
      const hasChrome = typeof chrome !== "undefined";
      const hasWindow = typeof window !== "undefined";
      return [
        {
          name: "sample",
          values: {
            argument_count: String(args.length),
            second_argument: String(typeof args[1]),
            has_chrome: String(hasChrome),
            has_window: String(hasWindow),
            frozen: String(Object.isFrozen(args[0])),
          },
        },
      ];
    }`;
    const result = await run(introspectionSource);
    expect(result.payload.kind).toBe("output");
    const output =
      result.payload.kind === "output" ? result.payload.output : "";
    expect(output).toContain("argument_count = 1");
    expect(output).toContain("second_argument = undefined");
    expect(output).toContain("has_chrome = false");
    expect(output).toContain("has_window = false");
    expect(output).toContain("frozen = true");
  });

  it("rejects a structured profile count over the documented bound instead of building an unbounded object", async () => {
    const oversizedSource = `() => (
      Array.from({ length: 4097 }, (unused, index) => ({
        name: "p" + index,
        values: { region: "us-east-1" },
      }))
    )`;
    const result = await run(oversizedSource);
    expect(result.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_OUTPUT_OVERSIZED",
    });
  });

  it("rejects structured output containing a lone UTF-16 surrogate rather than passing it to the writer", async () => {
    // A lone surrogate is not well-formed Unicode, and the check belongs to
    // the value field rather than to the text the writer produces from it —
    // there is no longer a second, text-shaped output path to compare against.
    const loneSurrogateSource = `() => ([
      { name: "sample", values: { region: "us-east-1\\uD800" } },
    ])`;
    const structuredResult = await run(loneSurrogateSource);
    expect(structuredResult.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_OUTPUT_INVALID",
    });
  });

  it("reads the same malformed configuration identically whether read by the extension's own parser or the source-profile reader", () => {
    // readSourceProfiles must be a thin reshape of domain parseIni, not a
    // second implementation: fed the same tricky input (a duplicate key, a
    // malformed line, and a value full of quote characters), both must recover
    // the same profile content and emit the same diagnostic codes.
    const tricky =
      '[default]\nregion = "us-\\"east\\"-1"\nregion = us-west-2\nnot a valid line\n';
    const direct = parseIni(tricky, "tolerant");
    const viaScript = readSourceProfiles(tricky);
    expect(viaScript.profiles).toEqual(
      direct.profiles.map((profile) => ({
        name: profile.name,
        values: { ...profile.values },
      })),
    );
    expect(viaScript.diagnostics.map((entry) => entry.code)).toEqual(
      direct.diagnostics.map((entry) => entry.code),
    );
    // Every character of it, quotes and backslashes included. There is no
    // unescaping step: AWS has none either (spec/aws-config-ini-仕様.md §2.4).
    expect(direct.profiles[0]?.values.region).toBe('"us-\\"east\\"-1"');
  });
});

describe("phase12 script body form", () => {
  // The expression form alone gave a script no scope: a top-level `const` or a
  // named helper was a syntax error, so every real script had to be wrapped in
  // an IIFE just to declare one palette. A script body declaring `pipeline` is
  // accepted too, and the bare-list form still works unchanged.
  const bodySource = `
const SUFFIX = "-ReadOnly";
function accountFor(entry) {
  return entry.accountId;
}
const pipeline = [
  async (profiles, context) => {
    const parsed = JSON.parse(context.sources[0].text);
    return parsed.entries.map((entry) => ({
      name: entry.alias + SUFFIX,
      values: { aws_account_id: accountFor(entry), role_name: "ReadOnly" },
    }));
  },
];
`;
  const payload = JSON.stringify({
    entries: [{ alias: "prod", accountId: "123456789012" }],
  });

  const runRaw = (functionSource: string, sourceText: string) =>
    executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource,
        sources: [sourceEntry(sourceText)],
        previousIni: "",
      },
    });

  it("compiles a script body that declares a pipeline with helpers and constants", async () => {
    await expect(validateSyntax(bodySource)).resolves.toMatchObject({
      payload: { kind: "syntax-valid" },
    });
    const result = await runRaw(bodySource, payload);
    expect(result.payload).toMatchObject({ kind: "output" });
    expect(JSON.stringify(result.payload)).toContain("prod-ReadOnly");
  });

  it("still compiles the bare list form", async () => {
    const result = await runRaw(
      '[() => [{ name: "x", values: { aws_account_id: "123456789012", role_name: "ReadOnly" } }]]',
      payload,
    );
    expect(result.payload).toMatchObject({ kind: "output" });
  });

  // A FUNCTION IS NOT A PIPELINE. One function owning every decision was the
  // other accepted shape; it was removed before release rather than carried
  // alongside, so that every message and every example has one answer to
  // "which am I writing".
  it("rejects a lone function, a body that declares nothing, and what is not javascript", async () => {
    for (const source of [
      "(sources) => sources[0].profiles",
      "function convert(sources) { return sources[0].profiles; }",
      "const x = 1;",
      "this is not javascript",
    ])
      await expect(runRaw(source, payload)).resolves.toMatchObject({
        payload: { kind: "failure" },
      });
  });

  it("rejects a script body that reaches for dynamic code", async () => {
    await expect(
      runRaw("const pipeline = [(p) => eval(p)];", payload),
    ).resolves.toMatchObject({ payload: { kind: "failure" } });
  });
});
