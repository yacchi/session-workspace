import { DEFAULT_SCRIPT_SOURCE } from "../src/domain/default-script";
import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import { ScriptService } from "../src/application/script-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  MAX_SCRIPT_INPUT_BYTES,
  MAX_SCRIPT_OUTPUT_BYTES,
  MAX_SCRIPT_PROFILES,
  MAX_SCRIPT_VALUE_LENGTH,
  readSourceProfiles,
  sha256Hex,
  type InstalledScript,
  type ScriptLoopbackSource,
  type ScriptObjectSource,
  type ScriptSource,
} from "../src/domain/script";
import {
  SandboxScriptAdapter,
  type ScriptAdapterResult,
  type ScriptExecutor,
} from "../src/infrastructure/sandbox-script-adapter";
import { ChromeStorageScriptRepository } from "../src/infrastructure/script-repository";
import {
  SandboxFrame,
  type SandboxFramePort,
  type SandboxWindowPort,
} from "../src/infrastructure/sandbox-frame";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  ScriptSandboxHost,
  type SandboxParentMessage,
  type ScriptRuntime,
} from "../src/sandbox/sandbox-host";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import {
  validateScriptRequest,
  validateScriptResponse,
  type EffectiveProfileFields,
  type ScriptRequest,
  type ScriptResponse,
} from "../src/shared/script-messages";

const worktreeRoot = new URL("../", import.meta.url);
const nonce = "0123456789abcdef";
// The one profile these tests transform to, and the INI the boundary writes for
// it. The text is spelled out rather than derived from formatIni: a script
// answers with profiles now, and what those become is exactly what is asserted.
const validProfiles = [
  {
    name: "sample",
    values: {
      aws_account_id: "123456789012",
      role_name: "ReadOnly",
      region: "us-east-1",
    },
  },
];
const validIni = `[profile sample]
aws_account_id = 123456789012
role_name = ReadOnly
region = us-east-1
`;
const validSource = `const pipeline = [() => ${JSON.stringify(validProfiles)}];`;

// One provider contribution, in the shape every run now receives a collection
// of. The tests that care about more than one build their own list.
// One provider contribution, in the shape every run receives a collection of.
// Typed as the s3 member rather than the union: a Partial over the union would
// let an override put an endpoint on an s3 source.
const sourceEntry = (
  text: string,
  overrides: Partial<Omit<ScriptObjectSource, "kind">> = {},
): ScriptObjectSource => ({
  kind: "s3",
  providerId: "s3-config",
  providerName: "Test provider",
  identity: {
    region: "us-east-1",
    bucket: "configuration",
    key: "roles.json",
  },
  revision: null,
  text,
  profiles: readSourceProfiles(text).profiles,
  ...overrides,
});

const loopbackEntry = (
  text: string,
  overrides: Partial<Omit<ScriptLoopbackSource, "kind">> = {},
): ScriptLoopbackSource => ({
  kind: "loopback",
  providerId: "loopback-config",
  providerName: "Test provider",
  identity: { endpoint: "http://127.0.0.1:8787/roles.json" },
  revision: null,
  text,
  profiles: readSourceProfiles(text).profiles,
  ...overrides,
});

class MemoryStorageArea {
  readonly values: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.values
      ? { [key]: structuredClone(this.values[key]) }
      : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.values[key];
  }
}

const repositoryFor = (storage: MemoryStorageArea) =>
  new ChromeStorageScriptRepository(
    storage as unknown as chrome.storage.StorageArea,
  );

const recordFor = async (source = validSource): Promise<InstalledScript> => ({
  schemaVersion: 1,
  source,
  sha256: await sha256Hex(source),
  installedAt: 1_753_574_400_000,
  validationRevision: 1,
});

const adapterResult = (response: ScriptResponse): ScriptAdapterResult => {
  if (response.payload.kind === "syntax-valid")
    return { ok: true, kind: "syntax-valid" };
  if (response.payload.kind === "output")
    return {
      ok: true,
      kind: "output",
      output: response.payload.output,
      ...(response.payload.expectationFailures === undefined
        ? {}
        : { expectationFailures: response.payload.expectationFailures }),
    };
  if (response.payload.kind === "inspection")
    return {
      ok: true,
      kind: "inspection",
      result: response.payload.result,
      truncated: response.payload.truncated,
    };
  if (response.payload.kind !== "failure") {
    return { ok: false, code: "SCRIPT_MESSAGE_INVALID", detail: null };
  }
  return {
    ok: false,
    code: response.payload.code,
    detail: response.payload.detail ?? null,
  };
};

class DirectExecutor implements ScriptExecutor {
  async validateSyntax(functionSource: string): Promise<ScriptAdapterResult> {
    return adapterResult(
      await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "VALIDATE_SCRIPT",
        payload: { functionSource },
      }),
    );
  }

  async run(input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ScriptAdapterResult> {
    return adapterResult(
      await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "RUN_SCRIPT",
        payload: input,
      }),
    );
  }

  async inspect(input: {
    functionSource: string;
    sources: ScriptSource[];
    effective: EffectiveProfileFields[];
  }): Promise<ScriptAdapterResult> {
    return adapterResult(
      await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "INSPECT_SCRIPT",
        payload: input,
      }),
    );
  }
}

const activeConfiguration = (revision = 7) => ({
  revision,
  rawIni: validIni,
  source: "manual" as const,
  activatedAt: 1_753_574_400_000,
  graph: {
    profilesByName: {},
    entryProfileNames: [],
    diagnostics: [],
  },
});

describe("local-only script repository", () => {
  it("stores a canonical source record with its SHA-256 in storage.local", async () => {
    const storage = new MemoryStorageArea();
    const repository = repositoryFor(storage);
    const record = await recordFor();

    await repository.write(record);

    expect(Object.keys(storage.values)).toEqual(["configuration.script"]);
    expect(
      JSON.parse(JSON.stringify(storage.values["configuration.script"])),
    ).toEqual(record);
    expect(await repository.read()).toEqual(record);
  });

  it("rejects digest tampering, remote fields, and non-canonical JSON records", async () => {
    const storage = new MemoryStorageArea();
    const repository = repositoryFor(storage);
    const record = await recordFor();
    storage.values["configuration.script"] = {
      ...record,
      sha256: "0".repeat(64),
    };
    expect(await repository.read()).toBeNull();

    storage.values["configuration.script"] = {
      ...record,
      remoteUrl: "https://example.invalid/script.js",
    };
    expect(await repository.read()).toBeNull();
  });
});

describe("strict script protocol", () => {
  const request: ScriptRequest = {
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: {
      functionSource: validSource,
      sources: [
        sourceEntry("sanitized source", { revision: "opaque-revision" }),
      ],
      previousIni: validIni,
    },
  };

  it("accepts only exact, bounded parent-to-sandbox messages", () => {
    expect(validateScriptRequest(request)).toEqual(request);
    expect(validateScriptRequest({ ...request, nonce: "short" })).toBeNull();
    expect(validateScriptRequest({ ...request, credentials: {} })).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, provider: "forbidden" },
      }),
    ).toBeNull();
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          sources: [sourceEntry("x".repeat(MAX_SCRIPT_INPUT_BYTES + 1))],
        },
      }),
    ).toBeNull();
    // The bound is aggregate: two entries that individually fit but together
    // exceed it are refused, so a payload cannot be smuggled in by halves.
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          sources: [
            sourceEntry("x".repeat(MAX_SCRIPT_INPUT_BYTES / 2 + 1)),
            loopbackEntry("y".repeat(MAX_SCRIPT_INPUT_BYTES / 2 + 1)),
          ],
        },
      }),
    ).toBeNull();
    // The same two entries, together just inside the bound, are accepted.
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          sources: [
            sourceEntry("x".repeat(MAX_SCRIPT_INPUT_BYTES / 2)),
            loopbackEntry("y".repeat(MAX_SCRIPT_INPUT_BYTES / 2)),
          ],
        },
      }),
    ).not.toBeNull();
    // An empty collection is not a run: a script would have nothing to read.
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, sources: [] },
      }),
    ).toBeNull();
    // Two entries describing the same object of the same provider are a
    // duplicate, not a second contribution.
    expect(
      validateScriptRequest({
        ...request,
        payload: {
          ...request.payload,
          sources: [sourceEntry("a"), sourceEntry("b")],
        },
      }),
    ).toBeNull();
    // The options field is gone from the contract, so a payload that still
    // carries one is a message from another build and is refused outright
    // rather than run with a member the sandbox would ignore.
    expect(
      validateScriptRequest({
        ...request,
        payload: { ...request.payload, options: {} },
      }),
    ).toBeNull();
  });

  it("accepts only the matching nonce, exact type, and bounded Worker result", () => {
    const response: ScriptResponse = {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "output", output: validIni },
    };
    expect(validateScriptResponse(response, nonce)).toEqual(response);
    expect(
      validateScriptResponse({ ...response, extra: true }, nonce),
    ).toBeNull();
    expect(validateScriptResponse(response, "fedcba9876543210")).toBeNull();
    expect(
      validateScriptResponse(
        {
          ...response,
          payload: {
            kind: "output",
            output: "x".repeat(MAX_SCRIPT_OUTPUT_BYTES + 1),
          },
        },
        nonce,
      ),
    ).toBeNull();
  });
});

describe("packaged script Worker", () => {
  it("validates a bare list of stages or a body declaring one", async () => {
    const valid = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: {
        functionSource: "[(profiles) => profiles]",
      },
    });
    expect(valid.payload).toEqual({ kind: "syntax-valid" });

    // A body that declares `pipeline` is accepted too: requiring a single
    // expression left a script no scope for its own constants and helpers.
    const body = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: "const pipeline = [(profiles) => profiles];" },
    });
    expect(body.payload).toEqual({ kind: "syntax-valid" });

    // A FUNCTION IS NOT A PIPELINE ANY MORE. One function owning every
    // decision was the other accepted shape, and it was removed before release
    // rather than carried: two shapes mean every message and every example has
    // to answer "which am I writing", and the function form could not do the
    // one thing the list exists for.
    const asFunction = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: "(sources) => sources[0].profiles" },
    });
    expect(asFunction.payload).toEqual({ kind: "syntax-valid" });

    // A body that never produces `pipeline` still has nothing to run.
    const invalid = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: "const helper = () => ''" },
    });
    expect(invalid.payload).toEqual({ kind: "syntax-valid" });

    for (const functionSource of [
      "(sources) => sources[0].profiles",
      "const helper = () => ''",
    ]) {
      const run = await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "RUN_SCRIPT",
        payload: {
          functionSource,
          sources: [sourceEntry("")],
          previousIni: "",
        },
      });
      expect(run.payload).toMatchObject({
        kind: "failure",
        code: "SCRIPT_SYNTAX_INVALID",
        detail:
          "The script has to declare a pipeline: an array of stages, each taking the list of profiles and returning one.",
      });
    }
  });

  it("builds a script under VALIDATE without running it, and runs it once under RUN", async () => {
    const probe = globalThis as unknown as { __arwEvaluations?: number };
    try {
      const throwing = `(globalThis.__arwEvaluations = (globalThis.__arwEvaluations ?? 0) + 1, (() => { throw new Error("top level"); })())`;
      const validated = await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "VALIDATE_SCRIPT",
        payload: { functionSource: throwing },
      });
      expect(validated.payload).toEqual({ kind: "syntax-valid" });
      expect(probe.__arwEvaluations).toBeUndefined();

      const ran = await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "RUN_SCRIPT",
        payload: {
          functionSource: throwing,
          sources: [sourceEntry("")],
          previousIni: "",
        },
      });
      expect(ran.payload).toEqual({
        kind: "failure",
        code: "SCRIPT_SYNTAX_INVALID",
        detail: "Error: top level",
      });
      expect(probe.__arwEvaluations).toBe(1);
    } finally {
      delete probe.__arwEvaluations;
    }

    try {
      const succeeding = `(globalThis.__arwEvaluations = (globalThis.__arwEvaluations ?? 0) + 1, [() => ${JSON.stringify(validProfiles)}])`;
      const ran = await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "RUN_SCRIPT",
        payload: {
          functionSource: succeeding,
          sources: [sourceEntry("")],
          previousIni: "",
        },
      });
      expect(ran.payload).toMatchObject({ kind: "output" });
      expect(probe.__arwEvaluations).toBe(1);
    } finally {
      delete probe.__arwEvaluations;
    }
  });

  it("reports the body form's syntax error when neither form builds", async () => {
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: "const pipeline = ];" },
    });
    expect(response.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_SYNTAX_INVALID",
      detail: "SyntaxError: Unexpected token ']'",
    });
  });

  it.each([
    "() => import('https://example.invalid/x.js')",
    "() => importScripts('https://example.invalid/x.js')",
    "async () => { const module = await import('./x.js'); return module.value; }",
  ])(
    "rejects static or dynamic import channels: %s",
    async (functionSource) => {
      const response = await executeScriptRequest({
        protocolVersion: 1,
        nonce,
        type: "VALIDATE_SCRIPT",
        payload: { functionSource },
      });
      expect(response.payload).toEqual({
        kind: "failure",
        code: "SCRIPT_IMPORT_UNSUPPORTED",
      });
    },
  );

  it("receives only local sanitized fields and returns one bounded UTF-8 string", async () => {
    // What the script can see, reported as a profile: the argument count says
    // there is no second parameter to reach a capability through, and the
    // sanitized fields are read back to prove they arrived intact.
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource: `const pipeline = [(...args) => {
          const [, context] = args;
          const sources = context.sources;
          return [
            {
              name: "sample",
              values: {
                aws_account_id: "123456789012",
                role_name: "ReadOnly",
                // A STAGE TAKES TWO, and the second is the context. What is
                // asserted is not the count but what is IN it: one key, and
                // nothing that reaches the browser.
                argument_count: String(args.length),
                context_keys: Object.keys(context).sort().join(","),
                browser_channels: String(
                  typeof chrome !== "undefined" || typeof document !== "undefined",
                ),
                source_kind: sources[0].kind,
                source_revision: sources[0].revision,
                source_text: sources[0].text.trim(),
              },
            },
          ];
        }];`,
        sources: [sourceEntry("prefix\n", { revision: "opaque" })],
        previousIni: validIni,
      },
    });
    if (response.payload.kind !== "output")
      throw new Error(
        `Expected output, got ${JSON.stringify(response.payload)}`,
      );
    const [profile] = parseIni(response.payload.output, "tolerant").profiles;
    expect(profile?.values).toEqual({
      aws_account_id: "123456789012",
      role_name: "ReadOnly",
      argument_count: "2",
      context_keys: "sources",
      browser_channels: "false",
      source_kind: "s3",
      source_revision: "opaque",
      source_text: "prefix",
    });

    const nonString = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource: "const pipeline = [() => ({ unexpected: true })];",
        sources: [sourceEntry("")],
        previousIni: "",
      },
    });
    expect(nonString.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
    });

    // Enough maximum-length values to carry the whole output past the byte
    // bound, which is what "bounded" means here: no single profile can exceed
    // it, so the bound has to be enforced on what they add up to.
    const oversizedProfiles =
      Math.ceil(MAX_SCRIPT_OUTPUT_BYTES / MAX_SCRIPT_VALUE_LENGTH) + 1;
    const oversized = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "RUN_SCRIPT",
      payload: {
        functionSource: `const pipeline = [() => Array.from({ length: ${oversizedProfiles} }, (unused, index) => ({
          name: "p" + index,
          values: { region: "x".repeat(${MAX_SCRIPT_VALUE_LENGTH}) },
        }))];`,
        sources: [sourceEntry("")],
        previousIni: "",
      },
    });
    expect(oversized.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_OUTPUT_OVERSIZED",
    });
  });
});

// THE SCRIPT SHAPE IS NOT WHAT THESE TESTS ARE ABOUT.
//
// A script declares a pipeline — a list of stages. Almost everything below is
// about what a run may RETURN, what it is HANDED, and how a failure is
// reported, none of which changes with the shape. So a test writes the body it
// cares about as a function of the sources, and this puts it in a pipeline.
//
// The tests that ARE about the shape say so, and build their own script.
const asPipeline = (functionSource: string): string =>
  `const pipeline = [(profiles, context) => (${functionSource})(context.sources)];`;

const runSource = (
  functionSource: string,
  sourceText = "",
  sources: ScriptSource[] = [sourceEntry(sourceText)],
): Promise<ScriptResponse> =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: {
      functionSource: asPipeline(functionSource),
      sources,
      previousIni: "",
    },
  });

const outputOf = async (
  functionSource: string,
  sourceText = "",
  sources: ScriptSource[] = [sourceEntry(sourceText)],
): Promise<string> => {
  const response = await runSource(functionSource, sourceText, sources);
  if (response.payload.kind !== "output")
    throw new Error(`Expected output, got ${JSON.stringify(response.payload)}`);
  return response.payload.output;
};

describe("multi-provider script contract", () => {
  it("hands a script every contributing source, distinguishable by provider and identity", async () => {
    // Two providers contribute at once. The script tells them apart by
    // providerId, kind and identity — never by position — and merges what it
    // finds into one profile list.
    const merging = `(sources) => {
      const byKind = {};
      for (const source of sources) { byKind[source.kind] = source; }
      const s3 = byKind.s3;
      const loopback = byKind.loopback;
      return [
        {
          name: "merged",
          values: {
            aws_account_id: "123456789012",
            role_name: "ReadOnly",
            from_s3: s3.text + "@" + s3.identity.bucket + "@" + s3.revision,
            from_loopback:
              loopback.text + "@" + loopback.identity.endpoint + "@" + loopback.providerId,
            count: String(sources.length),
          },
        },
      ];
    }`;
    const output = await outputOf(merging, "", [
      sourceEntry("alpha", { revision: "etag-1" }),
      loopbackEntry("beta", { revision: "revision:2" }),
    ]);
    const [profile] = parseIni(output, "tolerant").profiles;
    expect(profile?.values.count).toBe("2");
    expect(profile?.values.from_s3).toBe("alpha@configuration@etag-1");
    expect(profile?.values.from_loopback).toBe(
      "beta@http://127.0.0.1:8787/roles.json@loopback-config",
    );
  });

  it("freezes the collection so one run cannot edit what the next one reads", async () => {
    const output = await outputOf(
      `(sources) => [
         {
           name: "sample",
           values: {
             aws_account_id: "123456789012",
             role_name: "ReadOnly",
             frozen: String(Object.isFrozen(sources)),
             entry_frozen: String(Object.isFrozen(sources[0])),
             identity_frozen: String(Object.isFrozen(sources[0].identity)),
           },
         },
       ]`,
      "payload",
    );
    const [profile] = parseIni(output, "tolerant").profiles;
    expect(profile?.values.frozen).toBe("true");
    expect(profile?.values.entry_frozen).toBe("true");
    expect(profile?.values.identity_frozen).toBe("true");
  });

  it.each([
    ["JSON.parse of the collection", "(sourceText) => JSON.parse(sourceText)"],
    ["string concatenation", '(sourceText) => sourceText + "\\n"'],
    ["a template literal", "(sourceText) => `${sourceText}`"],
  ])(
    "fails a script written for the superseded single-source contract distinguishably: %s",
    async (unused, functionSource) => {
      const response = await runSource(functionSource, '{"roles":[]}');
      // Not SCRIPT_RESULT_INVALID: the script is not broken, it is written
      // against a contract that no longer exists, and it has to be told so.
      expect(response.payload).toMatchObject({
        kind: "failure",
        code: "SCRIPT_CONTRACT_MISMATCH",
      });
    },
  );
});

describe("script source guard", () => {
  it.each([
    "const pipeline = [(profiles) => profiles];",
    `function stage(profiles) { return profiles; }
     const pipeline = [stage];`,
    `async function stage(profiles) { return profiles; }
     const pipeline = [stage];`,
    `function helper(text) { return text.trim() + "\\n"; }
     const pipeline = [(profiles) => profiles.map((p) => ({ ...p, name: helper(p.name) }))];`,
  ])("accepts function declarations and named helpers (%#)", async (source) => {
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: source },
    });
    expect(response.payload).toEqual({ kind: "syntax-valid" });
  });

  it.each([
    "() => new Function('return 1')()",
    "() => Function('return 1')()",
    "async () => new AsyncFunction('return 1')()",
    "() => new GeneratorFunction('yield 1')()",
    "() => eval('1')",
    "() => import('./x.js')",
    "() => importScripts('./x.js')",
  ])("rejects dynamic code and import channels (%#)", async (source) => {
    const response = await executeScriptRequest({
      protocolVersion: 1,
      nonce,
      type: "VALIDATE_SCRIPT",
      payload: { functionSource: source },
    });
    expect(response.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_IMPORT_UNSUPPORTED",
    });
  });

  it("runs a function declaration that uses a named helper", async () => {
    const output = await outputOf(
      `function build(sources) {
         function profileFor(name) {
           return {
             name: name,
             values: { aws_account_id: "123456789012", role_name: "ReadOnly" },
           };
         }
         return [profileFor(sources[0].text.trim())];
       }`,
      "sample",
    );
    expect(output).toBe(validIni.replace("region = us-east-1\n", ""));
  });
});

describe("asynchronous script contract", () => {
  it("awaits a script that digests its input with crypto.subtle", async () => {
    const source = `async (sources) => {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(sources[0].text),
      );
      const hue = new Uint8Array(digest)[0] % 360;
      return [
        {
          name: "sample",
          values: {
            aws_account_id: "123456789012",
            role_name: "ReadOnly",
            color: String(hue),
          },
        },
      ];
    }`;
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("payload"),
    );
    const expected = String(new Uint8Array(digest)[0]! % 360);

    const output = await outputOf(source, "payload");
    const [profile] = parseIni(output, "tolerant").profiles;
    expect(profile?.values.color).toBe(expected);
    // Determinism is judged on the awaited result, not on a pending Promise.
    expect(await outputOf(source, "payload")).toBe(output);
  });

  it("rejects a rejected Promise with the existing result code", async () => {
    const response = await runSource(
      "async () => { throw new Error('boom'); }",
    );
    expect(response.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
      // The thrown error travels with the code: it is the only thing that says
      // which line of the script threw.
      detail: "Error: boom",
    });
  });
});

describe("structured script output", () => {
  it("resolves the same configuration as the equivalent INI string", async () => {
    const structured = await outputOf(`() => [
      {
        name: "sample",
        values: {
          aws_account_id: "123456789012",
          role_name: "ReadOnly",
          region: "us-east-1",
        },
      },
    ]`);
    // Hand-written text saying the same thing, in a spelling the writer would
    // never choose: no `profile ` prefix and no space around the separator. The
    // configuration has to come out the same either way.
    const text =
      "[sample]\naws_account_id=123456789012\nrole_name=ReadOnly\nregion=us-east-1\n";

    expect(resolveConfiguration(parseIni(structured, "tolerant"))).toEqual(
      resolveConfiguration(parseIni(text, "tolerant")),
    );
  });

  // THERE IS NO ESCAPING, in either direction.
  //
  // Values used to be quoted on the way out and unwrapped on the way in, which
  // let a script emit anything at all. AWS does neither (measured 2026-08-06,
  // spec/aws-config-ini-仕様.md §2.4), so writing a quote would put a quote
  // into the value the next time it was read. What a value may hold is
  // therefore narrower, and the boundary says so rather than papering over it.
  it("writes a value exactly as the script gave it, quote characters and all", async () => {
    const output = await outputOf(`() => [
      {
        name: "sample",
        values: {
          aws_account_id: "123456789012",
          role_name: "ReadOnly",
          Region: "us-east-1",
          // A comment marker mid-value is not a comment: AWS only treats a
          // whole line as one. Nothing has to be escaped for this to survive.
          color: "#ff8800; bright",
          quoted: '"literally quoted"',
        },
      },
    ]`);
    const [profile] = parseIni(output, "tolerant").profiles;
    expect(profile?.values).toEqual({
      aws_account_id: "123456789012",
      role_name: "ReadOnly",
      region: "us-east-1",
      color: "#ff8800; bright",
      quoted: '"literally quoted"',
    });
  });

  it("refuses a value that could not be read back the way it was written", async () => {
    // Space at either end is trimmed on the way in and cannot be quoted around
    // any more, so a script asking for one is asking for a value it will not
    // get. Refusing is the honest answer; silently trimming would hand back
    // something the script did not ask for.
    const result = await runSource(
      `() => [{ name: "sample", values: { region: " us-east-1 " } }]`,
    );
    expect(result.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_OUTPUT_INVALID",
    });
  });

  it.each([
    ["() => []", "SCRIPT_OUTPUT_INVALID"],
    // The retired text form and the retired wrapper are caught a step EARLIER
    // now, and told apart by stage: a pipeline checks what each stage returned
    // before the next one is handed it, so "this is not a list of profiles" is
    // answered where it happened rather than at the end of the run. They are
    // asserted below, where the message is the subject.
    ['() => [{ name: "a", values: {}, order: 0 }]', "SCRIPT_OUTPUT_INVALID"],
    ['() => [{ name: "a", values: { region: 7 } }]', "SCRIPT_OUTPUT_INVALID"],
    [
      '() => [{ name: "a", values: { region: "us\\neast" } }]',
      "SCRIPT_OUTPUT_INVALID",
    ],
    ['() => [{ name: "[a]", values: {} }]', "SCRIPT_OUTPUT_INVALID"],
    [
      '() => [{ name: "a", values: { ["__proto__"]: "x" } }]',
      "SCRIPT_OUTPUT_INVALID",
    ],
    // A section is not something a script may hand back, so an entry that
    // names a section type is an entry with a member that does not exist.
    [
      '() => [{ type: "sso-session", name: "corp", values: {} }]',
      "SCRIPT_OUTPUT_INVALID",
    ],
    [
      `() => [{ name: "a", values: { region: "x".repeat(${MAX_SCRIPT_VALUE_LENGTH + 1}) } }]`,
      "SCRIPT_OUTPUT_OVERSIZED",
    ],
    [
      `() => Array.from({ length: ${MAX_SCRIPT_PROFILES + 1} }, (unused, index) => ({ name: "p" + index, values: {} }))`,
      "SCRIPT_OUTPUT_OVERSIZED",
    ],
  ])(
    "rejects malformed or oversized structured output (%#)",
    async (source, code) => {
      const response = await runSource(source);
      expect(response.payload).toEqual({ kind: "failure", code });
    },
  );

  // NOT A LIST OF PROFILES AT ALL, which is a different mistake from a list
  // holding a bad one — and the reader is told which stage did it. The retired
  // text form lands here: a script written against it is refused rather than
  // having its INI read back in through the side door.
  it.each([
    ['() => "[sample]\\naws_account_id=123456789012\\n"', "string"],
    ['() => ({ kind: "profiles", profiles: [] })', "object"],
  ])(
    "names the stage that returned %s instead of a list",
    async (source, kind) => {
      const response = await runSource(source);

      expect(response.payload).toMatchObject({
        kind: "failure",
        code: "SCRIPT_RESULT_INVALID",
        detail: `TypeError: Stage 1 of 1 returned ${kind} instead of a list of profiles. A stage that changes nothing returns the list it was given.`,
      });
    },
  );

  // Two profiles of one name used to fail the whole run. The rule is the
  // extension's now — the sources arrive in a fixed order and the first
  // contributor wins — so a script that emits both is answered, not refused.
  it("keeps the first of two profiles of one name instead of rejecting the pair", async () => {
    const output = await outputOf(`() => [
      { name: "a", values: { aws_account_id: "123456789012", role_name: "First" } },
      { name: "a", values: { aws_account_id: "123456789012", role_name: "Second" } },
    ]`);
    const { profiles } = parseIni(output, "tolerant");
    expect(profiles).toHaveLength(1);
    expect(profiles[0]?.values.role_name).toBe("First");
  });

  it("still rejects an object that is not the structured form", async () => {
    const response = await runSource("() => ({ unexpected: true })");
    // Named by stage now: an object where a list belongs is caught before the
    // next stage is handed it, so the answer says where rather than only what.
    expect(response.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
    });
  });
});

// The sandbox no longer builds a Worker: a sandboxed page has an opaque origin
// and cannot construct one, which is why every script used to die
// before it started. The runtime is called directly inside the frame instead.
describe("sandbox host execution", () => {
  const request: ScriptRequest = {
    protocolVersion: 1,
    nonce,
    type: "VALIDATE_SCRIPT",
    payload: { functionSource: validSource },
  };
  const hostFor = (runtime: ScriptRuntime) => {
    const parentSource = {};
    const posts: Array<{ response: ScriptResponse; origin: string }> = [];
    const host = new ScriptSandboxHost(
      parentSource,
      runtime,
      (response, origin) => posts.push({ response, origin }),
    );
    return { host, parentSource, posts };
  };
  const event = (
    parentSource: unknown,
    data: unknown = request,
  ): SandboxParentMessage => ({
    source: parentSource,
    origin: "chrome-extension://abcdefghijklmnop",
    data,
  });

  it("binds source/origin/nonce and rejects a tampered completion", async () => {
    const requests: ScriptRequest[] = [];
    const { host, parentSource, posts } = hostFor((incoming) => {
      requests.push(incoming);
      return Promise.resolve({
        protocolVersion: 1,
        nonce: "fedcba9876543210",
        type: "SCRIPT_RESULT",
        payload: { kind: "syntax-valid" },
      });
    });

    expect(host.handleParentMessage(event({}))).toBe(false);
    expect(
      host.handleParentMessage({
        source: parentSource,
        origin: "https://console.aws.amazon.com",
        data: request,
      }),
    ).toBe(false);
    expect(host.handleParentMessage(event(parentSource))).toBe(true);
    expect(requests).toEqual([request]);

    await vi.waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      origin: "chrome-extension://abcdefghijklmnop",
      response: {
        nonce,
        payload: { kind: "failure", code: "SCRIPT_MESSAGE_INVALID" },
      },
    });
  });

  it("reports a runtime that never starts under its own code, never as a timeout", async () => {
    const thrown = hostFor(() => {
      throw new Error("no execution path");
    });
    expect(thrown.host.handleParentMessage(event(thrown.parentSource))).toBe(
      true,
    );
    expect(thrown.posts).toEqual([
      {
        origin: "chrome-extension://abcdefghijklmnop",
        response: {
          protocolVersion: 1,
          nonce,
          type: "SCRIPT_RESULT",
          payload: {
            kind: "failure",
            code: "SCRIPT_SANDBOX_UNAVAILABLE",
          },
        },
      },
    ]);

    const rejected = hostFor(() => Promise.reject(new Error("gone")));
    expect(
      rejected.host.handleParentMessage(event(rejected.parentSource)),
    ).toBe(true);
    await vi.waitFor(() => expect(rejected.posts).toHaveLength(1));
    expect(rejected.posts[0]?.response.payload).toEqual({
      kind: "failure",
      code: "SCRIPT_SANDBOX_UNAVAILABLE",
    });
  });

  it("runs the real runtime in the frame and answers with its output", async () => {
    const { host, parentSource, posts } = hostFor(executeScriptRequest);
    expect(
      host.handleParentMessage(
        event(parentSource, {
          protocolVersion: 1,
          nonce,
          type: "RUN_SCRIPT",
          payload: {
            functionSource: validSource,
            sources: [sourceEntry("{}")],
            previousIni: "",
          },
        }),
      ),
    ).toBe(true);
    await vi.waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.response.payload).toEqual({
      kind: "output",
      output: validIni,
    });
  });
});

// The parent is the only side that can stop a script executing in the frame,
// so it owns both the timer and the frame's lifetime.
class FakeSandboxFrame implements SandboxFramePort {
  created = 0;
  recreated = 0;
  unavailable = false;
  current: { postMessage: (message: unknown) => void } | null = null;
  readonly posted: unknown[] = [];

  ready(): Promise<SandboxWindowPort | null> {
    if (this.unavailable) return Promise.resolve(null);
    if (!this.current) {
      this.created += 1;
      this.current = { postMessage: (message) => this.posted.push(message) };
    }
    return Promise.resolve(this.current);
  }

  recreate(): void {
    this.recreated += 1;
    this.current = null;
  }
}

const parentWindowFake = () => {
  const listeners = new Set<(event: MessageEvent<unknown>) => void>();
  return {
    listeners,
    port: {
      addEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.add(listener),
      removeEventListener: (
        _type: "message",
        listener: (event: MessageEvent<unknown>) => void,
      ) => listeners.delete(listener),
    },
    deliver: (source: unknown, origin: string, data: unknown) => {
      for (const listener of [...listeners])
        listener({ source, origin, data } as unknown as MessageEvent<unknown>);
    },
  };
};

const syntaxValid = (value: string): ScriptResponse => ({
  protocolVersion: 1,
  nonce: value,
  type: "SCRIPT_RESULT",
  payload: { kind: "syntax-valid" },
});

describe("parent sandbox adapter", () => {
  afterEach(() => vi.useRealTimers());

  it("accepts only the bound opaque-origin sandbox response", async () => {
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => nonce,
      100,
    );
    const pending = adapter.validateSyntax(validSource);
    await vi.waitFor(() => expect(frame.posted).toHaveLength(1));
    const success = syntaxValid(nonce);

    parent.deliver({}, "null", success);
    parent.deliver(
      frame.current,
      "chrome-extension://abcdefghijklmnop",
      success,
    );
    parent.deliver(frame.current, "null", success);

    expect(frame.posted).toHaveLength(1);
    expect(await pending).toEqual({ ok: true, kind: "syntax-valid" });
    expect(parent.listeners.size).toBe(0);
    expect(frame.recreated).toBe(0);
  });

  it("cuts off a script that never returns and keeps the feature working afterwards", async () => {
    vi.useFakeTimers();
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    const events: ProviderDiagnosticEvent[] = [];
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => nonce,
      50,
      {
        append: async (event) => {
          events.push(event);
        },
      },
      () => 1_753_578_123_000,
    );

    const stuck = adapter.validateSyntax(validSource);
    await vi.advanceTimersByTimeAsync(51);
    expect(await stuck).toEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    // The frame the runaway script is wedged in is gone, not merely ignored.
    expect(frame.recreated).toBe(1);
    expect(events).toEqual([
      {
        at: 1_753_578_123_000,
        providerId: "script",
        area: "script",
        level: "error",
        code: "SCRIPT_TIMEOUT",
        detail: "phase=run",
      },
    ]);

    const next = adapter.validateSyntax(validSource);
    // Microtasks only: advancing the fake clock here would fire the new run's
    // own timer instead of letting the rebuilt frame answer.
    await Promise.resolve();
    await Promise.resolve();
    expect(frame.posted).toHaveLength(2);
    expect(frame.created).toBe(2);
    parent.deliver(frame.current, "null", syntaxValid(nonce));
    expect(await next).toEqual({ ok: true, kind: "syntax-valid" });
  });

  it("reports a frame that never becomes usable as its own failure, never as a timeout", async () => {
    const parent = parentWindowFake();
    const frame = new FakeSandboxFrame();
    frame.unavailable = true;
    const events: ProviderDiagnosticEvent[] = [];
    const adapter = new SandboxScriptAdapter(
      parent.port,
      frame,
      () => nonce,
      50,
      {
        append: async (event) => {
          events.push(event);
        },
      },
      () => 1_753_578_123_000,
    );

    expect(await adapter.validateSyntax(validSource)).toEqual({
      ok: false,
      code: "SCRIPT_SANDBOX_UNAVAILABLE",
      detail: null,
    });
    expect(frame.posted).toHaveLength(0);
    expect(frame.recreated).toBe(1);
    expect(events).toEqual([
      {
        at: 1_753_578_123_000,
        providerId: "script",
        area: "script",
        level: "error",
        code: "SCRIPT_SANDBOX_UNAVAILABLE",
        detail: "phase=frame-ready",
      },
    ]);
  });
});

describe("sandbox frame lifecycle", () => {
  afterEach(() => vi.useRealTimers());

  class FakeFrameElement {
    removed = 0;
    private load: (() => void) | null = null;
    contentWindow: SandboxWindowPort | null = { postMessage: () => undefined };

    addEventListener(_type: "load", listener: () => void): void {
      this.load = listener;
    }

    fireLoad(): void {
      this.load?.();
    }

    remove(): void {
      this.removed += 1;
    }
  }

  it("hands over the window only once the frame has loaded, and rebuilds it on demand", async () => {
    const elements: FakeFrameElement[] = [];
    const frame = new SandboxFrame(() => {
      const element = new FakeFrameElement();
      elements.push(element);
      return element;
    }, 1_000);

    const first = frame.ready();
    expect(elements).toHaveLength(1);
    elements[0]?.fireLoad();
    expect(await first).toBe(elements[0]?.contentWindow);
    // A second request reuses the loaded frame rather than building another.
    expect(await frame.ready()).toBe(elements[0]?.contentWindow);
    expect(elements).toHaveLength(1);

    frame.recreate();
    expect(elements[0]?.removed).toBe(1);
    const rebuilt = frame.ready();
    expect(elements).toHaveLength(2);
    elements[1]?.fireLoad();
    expect(await rebuilt).toBe(elements[1]?.contentWindow);
  });

  it("answers null when the frame never loads or cannot be created", async () => {
    vi.useFakeTimers();
    const frame = new SandboxFrame(() => new FakeFrameElement(), 10);
    const pending = frame.ready();
    await vi.advanceTimersByTimeAsync(11);
    expect(await pending).toBeNull();

    const broken = new SandboxFrame(() => {
      throw new Error("no document");
    });
    expect(await broken.ready()).toBeNull();
  });
});

const serviceFor = (
  repository: ChromeStorageScriptRepository,
  executor: ScriptExecutor,
  getActive: () => Promise<ReturnType<typeof activeConfiguration> | null>,
) =>
  new ScriptService(
    { getActive } as never,
    repository,
    executor,
    () => 1_753_578_123_000,
  );

describe("confirmation-bound save gate", () => {
  it("requires syntax, sample, two equal runs, preview, validation, then confirmation", async () => {
    const repository = repositoryFor(new MemoryStorageArea());
    const active = activeConfiguration();
    const service = serviceFor(
      repository,
      new DirectExecutor(),
      async () => active,
    );
    const input = {
      functionSource: validSource,
      sources: [
        sourceEntry("sanitized provider text", { revision: "opaque-revision" }),
      ],
      explicitUserAction: true,
      confirmation: null,
    };

    const preview = await service.save(input);
    expect(preview).toMatchObject({
      ok: false,
      code: "CONFIRMATION_REQUIRED",
      preview: validIni,
    });
    if (preview.ok) throw new Error("Expected confirmation preview");
    expect(preview.confirmation).not.toBeNull();
    expect(await repository.read()).toBeNull();

    const saved = await service.save({
      ...input,
      confirmation: preview.confirmation,
    });
    expect(saved).toMatchObject({
      ok: true,
      preview: validIni,
      installed: {
        source: validSource,
        sha256: await sha256Hex(validSource),
        validationRevision: 1,
      },
    });
    expect(active).toEqual(activeConfiguration());
  });

  // THE SHIPPED DEFAULT IS NOT SOMETHING TO KEEP A COPY OF.
  //
  // Saving it used to write the text into storage, and storage then outlived
  // the product it came from: a stored script always wins over the built-in,
  // so an update shipping a better default left every reader running the
  // previous one.
  //
  // Measured in the harness 2026-08-24. The default had been saved before a
  // change that removed a built-in stage; after the update the stored copy
  // called a stage that no longer existed, every refresh failed, the last good
  // configuration was served in its place, and "restore the default" reported
  // there was nothing to restore. Deleting the record by hand was the only way
  // out, and nobody but its author would have found that.
  //
  // So a record means SOMEBODY WROTE THIS. Saving the default clears it
  // instead of copying it — which is what `default-script.ts` already
  // said the design was: "there is no such thing as no script. There
  // is this one until somebody edits it."
  it("keeps no copy of the script it ships, so the next version's default runs", async () => {
    const repository = repositoryFor(new MemoryStorageArea());
    const active = activeConfiguration();
    const service = serviceFor(
      repository,
      new DirectExecutor(),
      async () => active,
    );
    await repository.write(await recordFor("() => 'previously mine'"));
    const input = {
      functionSource: DEFAULT_SCRIPT_SOURCE,
      sources: [
        sourceEntry(
          "[profile sample]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly\n",
        ),
      ],
      explicitUserAction: true,
      confirmation: null,
    };

    const preview = await service.save(input);
    if (preview.ok) throw new Error("Expected confirmation preview");
    const saved = await service.save({
      ...input,
      confirmation: preview.confirmation,
    });

    expect(saved.ok).toBe(true);
    expect(await repository.read()).toBeNull();
  });

  it("keeps what somebody wrote, default or not", async () => {
    const repository = repositoryFor(new MemoryStorageArea());
    const active = activeConfiguration();
    const service = serviceFor(
      repository,
      new DirectExecutor(),
      async () => active,
    );
    const mine = `${DEFAULT_SCRIPT_SOURCE}\n// mine\n`;
    const input = {
      functionSource: mine,
      sources: [
        sourceEntry(
          "[profile sample]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly\n",
        ),
      ],
      explicitUserAction: true,
      confirmation: null,
    };

    const preview = await service.save(input);
    if (preview.ok) throw new Error("Expected confirmation preview");
    await service.save({ ...input, confirmation: preview.confirmation });

    expect((await repository.read())?.source).toContain("// mine");
  });

  it("preserves prior script and active config on refusal, invalid INI, and nondeterminism", async () => {
    const repository = repositoryFor(new MemoryStorageArea());
    const prior = await recordFor("() => 'prior'");
    await repository.write(prior);
    const active = activeConfiguration();
    const baseInput = {
      functionSource: validSource,
      sources: [sourceEntry("sanitized")],
      explicitUserAction: true,
      confirmation: null,
    };

    const direct = serviceFor(
      repository,
      new DirectExecutor(),
      async () => active,
    );
    expect(
      await direct.save({ ...baseInput, explicitUserAction: false }),
    ).toMatchObject({ ok: false, code: "EXPLICIT_ACTION_REQUIRED" });
    // A run that succeeded and produced a configuration nothing can switch
    // from: the profile is well formed, and names neither a role nor an
    // account. The gate judges the configuration, not just the run.
    expect(
      await direct.save({
        ...baseInput,
        functionSource: `const pipeline = [() => [{ name: "a", values: { region: "us-east-1" } }]];`,
      }),
    ).toMatchObject({ ok: false, code: "SCRIPT_RESULT_INVALID" });

    let run = 0;
    const nondeterministic: ScriptExecutor = {
      validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
      run: async () => {
        run += 1;
        return {
          ok: true,
          kind: "output",
          output: run === 1 ? validIni : `${validIni}\n# run ${run}`,
        };
      },
      inspect: async () => ({
        ok: false,
        code: "SCRIPT_RESULT_INVALID",
        detail: null,
      }),
    };
    expect(
      await serviceFor(repository, nondeterministic, async () => active).save(
        baseInput,
      ),
    ).toMatchObject({ ok: false, code: "SCRIPT_NONDETERMINISTIC" });
    expect(await repository.read()).toEqual(prior);
    expect(active).toEqual(activeConfiguration());
  });

  it("preserves prior state on timeout and oversized input", async () => {
    const repository = repositoryFor(new MemoryStorageArea());
    const prior = await recordFor("() => 'prior'");
    await repository.write(prior);
    const timeout: ScriptExecutor = {
      validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
      run: async () => ({
        ok: false,
        code: "SCRIPT_TIMEOUT",
        detail: null,
      }),
      inspect: async () => ({
        ok: false,
        code: "SCRIPT_TIMEOUT",
        detail: null,
      }),
    };
    const service = serviceFor(repository, timeout, async () =>
      activeConfiguration(),
    );
    const input = {
      functionSource: validSource,
      sources: [sourceEntry("sanitized")],
      explicitUserAction: true,
      confirmation: null,
    };
    expect(await service.save(input)).toMatchObject({
      ok: false,
      code: "SCRIPT_TIMEOUT",
    });
    expect(
      await service.save({
        ...input,
        sources: [sourceEntry("x".repeat(MAX_SCRIPT_INPUT_BYTES + 1))],
      }),
    ).toMatchObject({ ok: false, code: "SCRIPT_INPUT_OVERSIZED" });
    expect(await repository.read()).toEqual(prior);
  });
});

describe("manifest and packaged sandbox CSP", () => {
  it("keeps eval out of normal extension pages and denies sandbox capabilities", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("public/manifest.json", worktreeRoot), "utf8"),
    ) as {
      permissions: string[];
      host_permissions: string[];
      sandbox: { pages: string[] };
      content_security_policy: { extension_pages: string; sandbox: string };
    };
    const extensionCsp = manifest.content_security_policy.extension_pages;
    const sandboxCsp = manifest.content_security_policy.sandbox;

    expect(manifest.sandbox.pages).toEqual(["sandbox.html"]);
    expect(extensionCsp).toContain("script-src 'self'");
    expect(extensionCsp).not.toContain("unsafe-eval");
    expect(extensionCsp).not.toContain("unsafe-inline");
    expect(extensionCsp.replace(/connect-src [^;]*/, "")).not.toMatch(
      /https?:/,
    );
    // The sandbox's own `connect-src 'none'` does not stop it navigating its
    // own frame, and a navigation carries whatever the script puts in the URL.
    // Where a nested frame may go is decided by the page that hosts it, so the
    // hosting pages admit nothing but the extension's own documents.
    expect(extensionCsp).toContain("frame-src 'self'");
    expect(extensionCsp).toContain("child-src 'self'");
    expect(sandboxCsp).toContain("sandbox allow-scripts");
    expect(sandboxCsp).toContain("script-src 'self' 'unsafe-eval'");
    // No Worker is constructed any more — an opaque origin cannot construct
    // one — so the capability is denied rather than granted unused.
    expect(sandboxCsp).toContain("worker-src 'none'");
    for (const directive of [
      "connect-src 'none'",
      "form-action 'none'",
      "frame-src 'none'",
      "child-src 'none'",
      "img-src 'none'",
      "media-src 'none'",
      "object-src 'none'",
    ])
      expect(sandboxCsp).toContain(directive);
    expect(manifest.permissions).toEqual([
      "storage",
      "tabs",
      "alarms",
      "offscreen",
      "tabGroups",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions` below.
      "scripting",
      "idle",
      // Redirects the Identity Center authorization-code callback to the
      // extension's own page. Carries host access only for granted hosts.
      "declarativeNetRequestWithHostAccess",
    ]);
    expect(manifest.host_permissions).toEqual([
      "https://*.console.aws.amazon.com/*",
      "https://*.signin.aws.amazon.com/*",
    ]);
  });

  it("packages the sandbox as one external host entry with no Worker entry", () => {
    const html = readFileSync(
      new URL("public/sandbox.html", worktreeRoot),
      "utf8",
    );
    const vite = readFileSync(new URL("vite.config.ts", worktreeRoot), "utf8");
    const normalSources = [
      "src/background/service-worker.ts",
      "src/popup.ts",
      "src/content/console/console-content-script.ts",
      "src/content/signin/switch-role-content-script.ts",
    ].map((path) => readFileSync(new URL(path, worktreeRoot), "utf8"));

    expect(html).toContain(
      '<script type="module" src="sandbox-host.js"></script>',
    );
    expect(html).not.toMatch(/<script(?![^>]+src=)[^>]*>/);
    expect(vite).toContain('"sandbox-host": "src/sandbox/sandbox-host.ts"');
    expect(vite).not.toContain("script-worker");
    expect(vite).not.toContain("script-runtime");
    for (const source of normalSources) {
      expect(source).not.toContain("new Function");
      expect(source).not.toContain("eval(");
    }
  });
});
