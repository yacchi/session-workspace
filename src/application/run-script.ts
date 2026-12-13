import {
  validateScriptIni,
  validateScriptSources,
  type ScriptFailureCode,
  type ScriptSource,
} from "../domain/script";
import type { ScriptExecutor } from "../infrastructure/sandbox-script-adapter";

export type InstalledScriptResult =
  | { ok: true; output: string; expectationFailures?: string[] }
  | { ok: false; code: ScriptFailureCode };

export const runInstalledScript = async (
  executor: ScriptExecutor,
  input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  },
): Promise<InstalledScriptResult> => {
  if (!validateScriptSources(input.sources))
    return { ok: false, code: "SCRIPT_INPUT_OVERSIZED" };
  const run = () =>
    executor.run({
      functionSource: input.functionSource,
      sources: structuredClone(input.sources),
      previousIni: input.previousIni,
    });
  const first = await run();
  if (!first.ok) return first;
  if (first.kind !== "output" || !validateScriptIni(first.output))
    return { ok: false, code: "SCRIPT_RESULT_INVALID" };
  const second = await run();
  if (!second.ok) return second;
  if (
    second.kind !== "output" ||
    first.output !== second.output ||
    !validateScriptIni(second.output)
  )
    return { ok: false, code: "SCRIPT_NONDETERMINISTIC" };
  return {
    ok: true,
    output: first.output,
    ...(first.expectationFailures === undefined
      ? {}
      : { expectationFailures: first.expectationFailures }),
  };
};
