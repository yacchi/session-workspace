import { roleOfValues } from "../domain/configuration";
import { parseIamName, type IamName } from "../domain/iam-names";
import {
  MAX_EXPECTATION_FAILURES,
  MAX_EXPECTATION_REASON_LENGTH,
  MAX_INSPECT_RESULT_BYTES,
  MAX_SCRIPT_OUTPUT_BYTES,
  describeScriptError,
  isBoundedUtf8,
  isWellFormedUnicode,
  resolveScriptOutput,
  utf8Size,
  type ScriptOutput,
  type ScriptSource,
} from "../domain/script";
import {
  scriptFailure,
  validateScriptRequest,
  type EffectiveProfileFields,
  type InspectScriptRequest,
  type ScriptRequest,
  type ScriptResponse,
} from "../shared/script-messages";
import type { ScriptProfileEntry } from "../domain/script";
import {
  namesOfVisibleReturn,
  normalizeControls,
  type ControlsRequestPayload,
  type PopupViewContextWire,
  type VisibleProfilesRequestPayload,
} from "../domain/view-hooks";
import {
  assign,
  decorate,
  defaults,
  expectCount,
  expectNoProfile,
  expectProfile,
  profilesFromSources,
  tag,
  type Expectation,
  type SourceParser,
  nameAccounts,
  type Stage,
} from "./script-stages";

const forbiddenIdentifier =
  /\b(?:import|importScripts|eval)\b|\b(?:Function|AsyncFunction|GeneratorFunction)\b/;
const unicodeEscape = /\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})/g;
const decodeUnicodeEscapes = (source: string): string =>
  source.replace(unicodeEscape, (match, braced?: string, plain?: string) => {
    const codePoint = Number.parseInt(braced ?? plain ?? "", 16);
    if (!Number.isFinite(codePoint) || codePoint > 0x10ffff) return match;
    return String.fromCodePoint(codePoint);
  });
const isForbiddenSource = (source: string): boolean =>
  forbiddenIdentifier.test(source) ||
  forbiddenIdentifier.test(decodeUnicodeEscapes(source));

class ScriptContractError extends Error {}

const COLLECTION_MESSAGE =
  "The script receives a collection of provider sources as its " +
  "argument, not one payload. Read each source: sources[i].profiles for an " +
  "INI, sources[i].assignments for an Identity Center listing, " +
  "sources[i].projects for AWS projects, or sources[i].text for anything else.";

const sealSource = (source: ScriptSource): ScriptSource => {
  const base = {
    providerId: source.providerId,
    providerName: source.providerName,
    revision: source.revision,
    tags: Object.freeze([...(source.tags ?? [])]),
  };
  if (source.kind === "identity-center") {
    return Object.freeze({
      ...base,
      kind: source.kind,
      identity: Object.freeze({ ...source.identity }),
      assignments: Object.freeze(
        source.assignments.map((assignment) =>
          Object.freeze({
            accountId: assignment.accountId,
            accountName: assignment.accountName,
            emailAddress: assignment.emailAddress,
            roles: Object.freeze([...assignment.roles]),
          }),
        ),
      ),
    });
  }
  if (source.kind === "project")
    return Object.freeze({
      ...base,
      kind: source.kind,
      projects: Object.freeze(
        source.projects.map((project) =>
          Object.freeze({
            accountId: project.accountId,
            accountName: project.accountName,
            roleArn: project.roleArn,
            idcInstanceArn: project.idcInstanceArn,
          }),
        ),
      ),
    });
  const profiles =
    source.profiles === null
      ? null
      : Object.freeze(
          source.profiles.map((profile) =>
            Object.freeze({
              name: profile.name,
              values: Object.freeze({ ...profile.values }),
            }),
          ),
        );
  switch (source.kind) {
    case "manual":
      return Object.freeze({
        ...base,
        kind: source.kind,
        text: source.text,
        profiles,
      });
    case "s3":
      return Object.freeze({
        ...base,
        kind: source.kind,
        identity: Object.freeze({ ...source.identity }),
        text: source.text,
        profiles,
      });
    case "loopback":
      return Object.freeze({
        ...base,
        kind: source.kind,
        identity: Object.freeze({ ...source.identity }),
        text: source.text,
        profiles,
      });
  }
};

const sealSources = (
  sources: readonly ScriptSource[],
): readonly ScriptSource[] => {
  const sealed = sources.map(sealSource);
  Object.defineProperty(sealed, Symbol.toPrimitive, {
    value: () => {
      throw new ScriptContractError(COLLECTION_MESSAGE);
    },
    enumerable: false,
  });
  return Object.freeze(sealed);
};

type ScriptFunction = (
  sources: readonly ScriptSource[],
) => ScriptOutput | Promise<ScriptOutput>;

const roleOf = (profile: {
  readonly values: Record<string, string | undefined>;
}): Readonly<{ accountRef: string; roleName: string }> | null => {
  const target = roleOfValues(profile?.values ?? {});
  return target ? Object.freeze(target) : null;
};

const parseName = (text: string): Readonly<IamName> | null => {
  const parsed = typeof text === "string" ? parseIamName(text) : null;
  return parsed ? Object.freeze(parsed) : null;
};

const builtInStages = Object.freeze({
  roleOf,
  parseName,
  nameAccounts,
  decorate,
  defaults,
  assign,
  tag,
  expectProfile,
  expectNoProfile,
  expectCount,
});

type Evaluate = (stages: typeof builtInStages) => unknown;

const buildExpression = (source: string): Evaluate =>
  new Function("arw", `"use strict"; return (${source}\n);`) as Evaluate;

const buildBody = (source: string): Evaluate =>
  new Function(
    "arw",
    `"use strict";\n${source}\n;return typeof pipeline !== "undefined" ? { pipeline, parseSource: typeof parseSource === "function" ? parseSource : null, expectations: typeof expectations !== "undefined" ? expectations : undefined } : undefined;`,
  ) as Evaluate;

const buildViewHooksBody = (source: string): Evaluate =>
  new Function(
    "arw",
    `"use strict";\n${source}\n;return { controls: typeof controls !== "undefined" ? controls : undefined, visibleProfiles: typeof visibleProfiles !== "undefined" ? visibleProfiles : undefined };`,
  ) as Evaluate;

const buildInspect = (source: string): Evaluate =>
  new Function(
    "arw",
    `"use strict";\n${source}\n;return typeof inspect === "function" ? inspect : undefined;`,
  ) as Evaluate;

const describeReturn = (value: unknown): string =>
  value === null
    ? "null"
    : value === undefined
      ? "nothing"
      : Array.isArray(value)
        ? "a list"
        : typeof value;

const asScript =
  (
    stages: readonly Stage[],
    parseSource: SourceParser | null,
  ): ScriptFunction =>
  async (sources) => {
    let profiles: readonly ScriptProfileEntry[] = profilesFromSources(
      sources,
      parseSource,
    );
    for (const [index, stage] of stages.entries()) {
      const returned: unknown = await stage(profiles, { sources });
      const at = `Stage ${index + 1} of ${stages.length}`;
      if (!Array.isArray(returned))
        throw new TypeError(
          `${at} returned ${describeReturn(returned)} instead of a list of profiles. A stage that changes nothing returns the list it was given.`,
        );
      const broken = returned.findIndex(
        (entry) => !entry || typeof entry !== "object",
      );
      if (broken >= 0)
        throw new TypeError(
          `${at} returned ${describeReturn(returned[broken])} at position ${broken} instead of a profile. A decorator that changes nothing returns the profile it was given.`,
        );
      profiles = returned as readonly ScriptProfileEntry[];
    }
    return profiles;
  };

const isStageList = (value: unknown): value is readonly Stage[] =>
  Array.isArray(value) && value.every((item) => typeof item === "function");

const isExpectationList = (value: unknown): value is readonly Expectation[] =>
  Array.isArray(value) && value.every((item) => typeof item === "function");

const sealEffective = (
  effective: readonly EffectiveProfileFields[],
): readonly EffectiveProfileFields[] =>
  Object.freeze(effective.map((entry) => Object.freeze({ ...entry })));

const capUtf8 = (
  text: string,
  maximum: number,
): { text: string; truncated: boolean } => {
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength <= maximum) return { text, truncated: false };
  let end = maximum;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end -= 1;
  return {
    text: new TextDecoder().decode(bytes.subarray(0, end)),
    truncated: true,
  };
};

const reasonOf = (verdict: string, index: number): string => {
  const flattened = isWellFormedUnicode(verdict)
    ? [...verdict]
        .map((character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127 ? " " : character;
        })
        .join("")
        .replace(/ {2,}/g, " ")
        .trim()
    : "";
  return flattened.length > 0
    ? [...flattened].slice(0, MAX_EXPECTATION_REASON_LENGTH).join("")
    : `expectation ${index + 1} is not met`;
};

const expectationFailuresOf = (
  expectations: readonly Expectation[],
  profiles: ScriptOutput,
): string[] => {
  const failures: string[] = [];
  expectations.forEach((expectation, index) => {
    let verdict: unknown;
    try {
      verdict = expectation(structuredClone(profiles));
    } catch {
      failures.push(`expectation ${index + 1} threw`);
      return;
    }
    if (verdict === null) return;
    failures.push(
      typeof verdict === "string"
        ? reasonOf(verdict, index)
        : `expectation ${index + 1} returned ${describeReturn(verdict)} instead of null or a reason`,
    );
  });
  return failures.slice(0, MAX_EXPECTATION_FAILURES);
};

type CompileResult =
  | { kind: "built"; evaluate: Evaluate }
  | { kind: "import-unsupported" }
  | { kind: "invalid"; detail: string | null };

const compile = (
  source: string,
  buildBodyForm: (source: string) => Evaluate = buildBody,
): CompileResult => {
  if (isForbiddenSource(source)) return { kind: "import-unsupported" };
  try {
    return { kind: "built", evaluate: buildExpression(source) };
  } catch {
    try {
      return { kind: "built", evaluate: buildBodyForm(source) };
    } catch (error) {
      return { kind: "invalid", detail: describeScriptError(error) };
    }
  }
};

type DeclaredPipeline =
  | {
      kind: "function";
      value: ScriptFunction;
      expectations: readonly Expectation[] | null;
    }
  | { kind: "invalid"; detail: string | null };

const declarePipeline = (evaluate: Evaluate): DeclaredPipeline => {
  let candidate: unknown;
  try {
    candidate = evaluate(builtInStages);
  } catch (error) {
    return { kind: "invalid", detail: describeScriptError(error) };
  }
  const declared = Array.isArray(candidate)
    ? candidate
    : (candidate as { pipeline?: unknown } | undefined)?.pipeline;
  const parseSource = Array.isArray(candidate)
    ? null
    : ((candidate as { parseSource?: unknown } | undefined)?.parseSource ??
      null);
  const expectations = Array.isArray(candidate)
    ? undefined
    : (candidate as { expectations?: unknown } | undefined)?.expectations;
  if (declared === undefined)
    return {
      kind: "invalid",
      detail:
        "The script has to declare a pipeline: an array of stages, each taking the list of profiles and returning one.",
    };
  if (!isStageList(declared))
    return {
      kind: "invalid",
      detail: "A pipeline has to be an array of functions.",
    };
  if (expectations !== undefined && !isExpectationList(expectations))
    return {
      kind: "invalid",
      detail:
        "expectations has to be an array of functions, each taking the profiles and returning null or the reason they are not met.",
    };
  return {
    kind: "function",
    value: asScript(declared, parseSource as SourceParser | null),
    expectations: expectations ?? null,
  };
};

type DeclaredViewHooks =
  | { kind: "declared"; controls: unknown; visibleProfiles: unknown }
  | { kind: "invalid"; detail: string | null };

const declareViewHooks = (evaluate: Evaluate): DeclaredViewHooks => {
  try {
    const candidate: unknown = evaluate(builtInStages);
    if (
      candidate !== null &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      const object = candidate as {
        controls?: unknown;
        visibleProfiles?: unknown;
      };
      return {
        kind: "declared",
        controls: object.controls,
        visibleProfiles: object.visibleProfiles,
      };
    }
    return {
      kind: "declared",
      controls: undefined,
      visibleProfiles: undefined,
    };
  } catch (error) {
    return { kind: "invalid", detail: describeScriptError(error) };
  }
};

const loadViewHooks = (
  nonce: string,
  functionSource: string,
):
  | { kind: "declared"; controls: unknown; visibleProfiles: unknown }
  | { kind: "failed"; response: ScriptResponse } => {
  const compiled = compile(functionSource, buildViewHooksBody);
  if (compiled.kind === "import-unsupported")
    return {
      kind: "failed",
      response: scriptFailure(nonce, "SCRIPT_IMPORT_UNSUPPORTED"),
    };
  if (compiled.kind === "invalid")
    return {
      kind: "failed",
      response: scriptFailure(nonce, "SCRIPT_SYNTAX_INVALID", compiled.detail),
    };
  const declared = declareViewHooks(compiled.evaluate);
  if (declared.kind === "invalid")
    return {
      kind: "failed",
      response: scriptFailure(nonce, "SCRIPT_SYNTAX_INVALID", declared.detail),
    };
  return declared;
};

const frozenContextOf = (context: PopupViewContextWire) =>
  Object.freeze({
    controls: Object.freeze({ ...context.controls }),
    current:
      context.current === null ? null : Object.freeze({ ...context.current }),
    sessions: Object.freeze(
      context.sessions.map((session) => Object.freeze({ ...session })),
    ),
    enterable: new Set(context.enterable),
    tags: Object.freeze([...context.tags]),
    order: context.order,
    tagRules: Object.freeze(
      context.tagRules.map((rule) =>
        Object.freeze({ tag: rule.tag, listed: rule.listed }),
      ),
    ),
  });

const describeViewHooks = (
  nonce: string,
  functionSource: string,
): ScriptResponse => {
  const loaded = loadViewHooks(nonce, functionSource);
  if (loaded.kind === "failed") return loaded.response;
  const { controls, visibleProfiles } = loaded;
  if (visibleProfiles === undefined)
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: false, visibleProfiles: false },
    };
  if (typeof visibleProfiles !== "function")
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      "visibleProfiles has to be a function taking the profiles and the context and returning the profiles to list.",
    );
  if (controls === undefined)
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "view-hooks", controls: false, visibleProfiles: true },
    };
  if (typeof controls !== "function")
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      "controls has to be a function taking the context and returning the controls to show.",
    );
  return {
    protocolVersion: 1,
    nonce,
    type: "SCRIPT_RESULT",
    payload: { kind: "view-hooks", controls: true, visibleProfiles: true },
  };
};

const runVisibleProfiles = async (
  nonce: string,
  payload: VisibleProfilesRequestPayload,
): Promise<ScriptResponse> => {
  const loaded = loadViewHooks(nonce, payload.functionSource);
  if (loaded.kind === "failed") return loaded.response;
  if (typeof loaded.visibleProfiles !== "function")
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      "The script has to declare function visibleProfiles(profiles, context).",
    );
  const profiles = Object.freeze(
    payload.profiles.map((profile) =>
      Object.freeze({ ...profile, tags: Object.freeze([...profile.tags]) }),
    ),
  );
  const context = frozenContextOf(payload.context);
  try {
    const returned: unknown = await (
      loaded.visibleProfiles as (
        profiles: readonly unknown[],
        context: unknown,
      ) => unknown
    )(profiles, context);
    const names = namesOfVisibleReturn(returned);
    if (names === null) {
      return scriptFailure(
        nonce,
        "SCRIPT_RESULT_INVALID",
        "visibleProfiles has to return a list of profile names or profiles.",
      );
    }
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "visible-profiles", names },
    };
  } catch (error) {
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      describeScriptError(error),
    );
  }
};

const runControls = async (
  nonce: string,
  payload: ControlsRequestPayload,
): Promise<ScriptResponse> => {
  const loaded = loadViewHooks(nonce, payload.functionSource);
  if (loaded.kind === "failed") return loaded.response;
  let declared = loaded;
  if (
    declared.controls === undefined &&
    declared.visibleProfiles === undefined
  ) {
    let bodyEvaluate: Evaluate;
    try {
      bodyEvaluate = buildViewHooksBody(payload.functionSource);
    } catch (error) {
      return scriptFailure(
        nonce,
        "SCRIPT_SYNTAX_INVALID",
        describeScriptError(error),
      );
    }
    const bodyDeclared = declareViewHooks(bodyEvaluate);
    if (bodyDeclared.kind === "invalid")
      return scriptFailure(nonce, "SCRIPT_SYNTAX_INVALID", bodyDeclared.detail);
    declared = bodyDeclared;
  }
  if (typeof declared.controls !== "function")
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      "The script has to declare function controls(context).",
    );
  try {
    const returned: unknown = await (
      declared.controls as (context: unknown) => unknown
    )(frozenContextOf(payload.context));
    const normalized = normalizeControls(returned);
    if (!normalized.ok)
      return scriptFailure(nonce, "SCRIPT_RESULT_INVALID", normalized.detail);
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "controls", controls: normalized.controls },
    };
  } catch (error) {
    return scriptFailure(
      nonce,
      "SCRIPT_RESULT_INVALID",
      describeScriptError(error),
    );
  }
};

const inspectRequest = async (
  nonce: string,
  request: InspectScriptRequest,
): Promise<ScriptResponse> => {
  if (isForbiddenSource(request.payload.functionSource))
    return scriptFailure(nonce, "SCRIPT_IMPORT_UNSUPPORTED");
  let inspect: unknown;
  try {
    inspect = buildInspect(request.payload.functionSource)(builtInStages);
  } catch (error) {
    return scriptFailure(
      nonce,
      "SCRIPT_SYNTAX_INVALID",
      describeScriptError(error),
    );
  }
  if (typeof inspect !== "function")
    return scriptFailure(
      nonce,
      "SCRIPT_SYNTAX_INVALID",
      "The script has to define function inspect(input).",
    );
  const input = Object.freeze({
    sources: sealSources(request.payload.sources),
    effective: sealEffective(request.payload.effective),
  });
  try {
    const returned: unknown = await (inspect as (input: unknown) => unknown)(
      input,
    );
    const text: unknown = JSON.stringify(returned);
    if (typeof text !== "string")
      return scriptFailure(
        nonce,
        "SCRIPT_RESULT_INVALID",
        "inspect has to return a value that can be written as JSON.",
      );
    const capped = capUtf8(text, MAX_INSPECT_RESULT_BYTES);
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "inspection",
        result: capped.text,
        truncated: capped.truncated,
      },
    };
  } catch (error) {
    return scriptFailure(
      nonce,
      error instanceof ScriptContractError
        ? "SCRIPT_CONTRACT_MISMATCH"
        : "SCRIPT_RESULT_INVALID",
      describeScriptError(error),
    );
  }
};

export const executeScriptRequest = async (
  input: unknown,
): Promise<ScriptResponse> => {
  const request = validateScriptRequest(input);
  const nonce =
    input &&
    typeof input === "object" &&
    "nonce" in input &&
    typeof (input as { nonce?: unknown }).nonce === "string"
      ? (input as { nonce: string }).nonce
      : "invalid-message-nonce";
  if (!request) return scriptFailure(nonce, "SCRIPT_MESSAGE_INVALID");
  if (request.type === "INSPECT_SCRIPT") return inspectRequest(nonce, request);
  if (request.type === "DESCRIBE_VIEW_HOOKS") {
    return describeViewHooks(nonce, request.payload.functionSource);
  }
  if (request.type === "RUN_VISIBLE_PROFILES") {
    return runVisibleProfiles(nonce, request.payload);
  }
  if (request.type === "RUN_CONTROLS") {
    return runControls(nonce, request.payload);
  }
  const compiled = compile(request.payload.functionSource);
  if (compiled.kind === "import-unsupported")
    return scriptFailure(nonce, "SCRIPT_IMPORT_UNSUPPORTED");
  if (compiled.kind === "invalid")
    return scriptFailure(nonce, "SCRIPT_SYNTAX_INVALID", compiled.detail);
  if (request.type === "VALIDATE_SCRIPT")
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "syntax-valid" },
    };
  const pipeline = declarePipeline(compiled.evaluate);
  if (pipeline.kind === "invalid")
    return scriptFailure(nonce, "SCRIPT_SYNTAX_INVALID", pipeline.detail);
  const sources = sealSources(request.payload.sources);
  try {
    const returned: unknown = await pipeline.value(sources);
    const structured = resolveScriptOutput(returned);
    if (!structured.ok) {
      return scriptFailure(nonce, structured.code);
    }
    const output = structured.ini;
    if (!isBoundedUtf8(output, MAX_SCRIPT_OUTPUT_BYTES))
      return scriptFailure(
        nonce,
        isWellFormedUnicode(output) &&
          utf8Size(output) > MAX_SCRIPT_OUTPUT_BYTES
          ? "SCRIPT_OUTPUT_OVERSIZED"
          : "SCRIPT_OUTPUT_INVALID",
      );
    const expectationFailures =
      pipeline.expectations === null
        ? undefined
        : expectationFailuresOf(
            pipeline.expectations,
            returned as ScriptOutput,
          );
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: {
        kind: "output",
        output,
        ...(expectationFailures === undefined ? {} : { expectationFailures }),
      },
    };
  } catch (error) {
    return scriptFailure(
      nonce,
      error instanceof ScriptContractError
        ? "SCRIPT_CONTRACT_MISMATCH"
        : "SCRIPT_RESULT_INVALID",
      describeScriptError(error),
    );
  }
};

export type { ScriptRequest };
