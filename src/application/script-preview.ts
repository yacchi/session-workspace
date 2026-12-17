import {
  resolveConfiguration,
  type WorkflowGraph,
} from "../domain/configuration";
import { IniParseError, parseIni } from "../domain/ini";
import {
  separateProfileSpacesInIni,
  type ProfileSpaceContext,
} from "../domain/profile-spaces";
import {
  MAX_SCRIPT_SOURCE_BYTES,
  boundedScriptDetail,
  isBoundedUtf8,
  validateScriptSources,
  type ScriptFailureCode,
  type ScriptSource,
} from "../domain/script";
import type {
  ProviderIntegrationSettings,
  ProviderSourceRef,
} from "../domain/provider-integration";
import type { ScriptExecutor } from "../infrastructure/sandbox-script-adapter";
import type { ScriptCacheRepository } from "../infrastructure/script-cache-repository";
import { CachedSourceScript } from "./cached-source-script";

export type ScriptPreviewFailureCode =
  | ScriptFailureCode
  | "SCRIPT_SOURCE_MISSING";

export type ScriptPreviewResult =
  | {
      ok: true;
      rawIni: string;
      graph: WorkflowGraph;
      sources: ScriptSource[];
      expectationFailures?: string[];
    }
  | {
      ok: false;
      code: ScriptPreviewFailureCode;
      detail: string | null;
    };

export interface ScriptPreviewInput {
  sources: ScriptSource[];
  previousIni: string;
  spaces?: ProfileSpaceContext;
}

export interface ScriptPreviewSources {
  read(): Promise<ScriptPreviewInput>;
}

export const scriptPreviewSources = (options: {
  repository: ScriptCacheRepository;
  providerSources(): Promise<ProviderSourceRef[]>;
  savedManualIni(): Promise<string | null>;
  previousIni(): Promise<string>;
  manualIni?: string | null;
  settings?: () => ProviderIntegrationSettings | null;
}): ScriptPreviewSources => ({
  read: async () => {
    const manualIni =
      options.manualIni === undefined
        ? await options.savedManualIni()
        : options.manualIni;
    const sources = await new CachedSourceScript(
      { run: async () => ({ ok: false, code: "SCRIPT_RESULT_INVALID" }) },
      options.repository,
      {
        scriptSha256: async () => null,
        providerSources: options.providerSources,
        manualIni: async () => manualIni,
      },
    ).contributors();
    const settings = options.settings?.() ?? null;
    return {
      sources,
      previousIni: await options.previousIni(),
      ...(settings === null ? {} : { spaces: { settings, manualIni } }),
    };
  },
});

export class ScriptPreview {
  constructor(
    private readonly executor: ScriptExecutor,
    private readonly sources: ScriptPreviewSources,
  ) {}

  async run(functionSource: string): Promise<ScriptPreviewResult> {
    if (functionSource.trim().length === 0)
      return {
        ok: false,
        code: "SCRIPT_SYNTAX_INVALID",
        detail: "The editor is empty.",
      };
    if (!isBoundedUtf8(functionSource, MAX_SCRIPT_SOURCE_BYTES))
      return { ok: false, code: "SCRIPT_INPUT_OVERSIZED", detail: null };
    let input: ScriptPreviewInput;
    try {
      input = await this.sources.read();
    } catch {
      return { ok: false, code: "SCRIPT_SOURCE_MISSING", detail: null };
    }
    if (input.sources.length === 0)
      return { ok: false, code: "SCRIPT_SOURCE_MISSING", detail: null };
    if (!validateScriptSources(input.sources))
      return { ok: false, code: "SCRIPT_INPUT_OVERSIZED", detail: null };
    const result = await this.executor.run({
      functionSource,
      sources: structuredClone(input.sources),
      previousIni: input.previousIni,
    });
    if (!result.ok)
      return { ok: false, code: result.code, detail: result.detail };
    if (result.kind !== "output")
      return { ok: false, code: "SCRIPT_RESULT_INVALID", detail: null };
    try {
      const rawIni =
        input.spaces === undefined
          ? result.output
          : separateProfileSpacesInIni(result.output, input.spaces);
      const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
      return {
        ok: true,
        rawIni,
        graph,
        sources: structuredClone(input.sources),
        ...(result.expectationFailures === undefined
          ? {}
          : { expectationFailures: result.expectationFailures }),
      };
    } catch (error) {
      return {
        ok: false,
        code: "SCRIPT_RESULT_INVALID",
        detail:
          error instanceof IniParseError
            ? boundedScriptDetail(
                error.diagnostics
                  .slice(0, 3)
                  .map((item) => item.message)
                  .join(" "),
              )
            : null,
      };
    }
  }
}
