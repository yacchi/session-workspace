import { validateScriptSources } from "../domain/script";
import type { EffectiveProfileFields } from "../shared/script-messages";
import type { ScriptExecutor } from "../infrastructure/sandbox-script-adapter";
import type {
  ScriptPreviewFailureCode,
  ScriptPreviewInput,
  ScriptPreviewSources,
} from "./script-preview";

export type ScriptInspectionResult =
  | { ok: true; result: string; truncated: boolean }
  | {
      ok: false;
      code: ScriptPreviewFailureCode;
      detail: string | null;
    };

export class ScriptInspection {
  constructor(
    private readonly executor: ScriptExecutor,
    private readonly sources: ScriptPreviewSources,
  ) {}

  async run(
    functionSource: string,
    effective: EffectiveProfileFields[],
  ): Promise<ScriptInspectionResult> {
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
    const result = await this.executor.inspect({
      functionSource,
      sources: structuredClone(input.sources),
      effective,
    });
    if (!result.ok)
      return { ok: false, code: result.code, detail: result.detail };
    if (result.kind !== "inspection")
      return { ok: false, code: "SCRIPT_RESULT_INVALID", detail: null };
    return { ok: true, result: result.result, truncated: result.truncated };
  }
}
