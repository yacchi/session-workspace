import type { ActiveConfiguration } from "./configuration-service";
import { runInstalledScript, type InstalledScriptResult } from "./run-script";
import {
  DEFAULT_SCRIPT_SOURCE,
  isDefaultScriptSource,
} from "../domain/default-script";
import {
  MAX_SCRIPT_SOURCE_BYTES,
  isBoundedUtf8,
  sha256Hex,
  validateScriptIni,
  validateScriptSources,
  type InstalledScript,
  type ScriptFailureCode,
  type ScriptSource,
} from "../domain/script";
import type { ScriptExecutor } from "../infrastructure/sandbox-script-adapter";
import type { ScriptRepository } from "../infrastructure/script-repository";

export interface ScriptConfirmation {
  sourceSha256: string;
  outputSha256: string;
}

export interface SaveScriptInput {
  functionSource: string;
  sources: ScriptSource[];
  explicitUserAction: boolean;
  confirmation: ScriptConfirmation | null;
}

export type SaveScriptFailureCode = ScriptFailureCode | "SYNC_UPDATE_REQUIRED";

export type SaveScriptResult =
  | {
      ok: true;
      installed: InstalledScript;
      preview: string;
    }
  | {
      ok: false;
      code: SaveScriptFailureCode;
      preview: string | null;
      confirmation: ScriptConfirmation | null;
    };

export type { InstalledScriptResult } from "./run-script";

export interface ScriptConfigurationSource {
  getActive(): Promise<Pick<ActiveConfiguration, "rawIni" | "revision"> | null>;
}

const failure = (
  code: SaveScriptFailureCode,
  preview: string | null = null,
  confirmation: ScriptConfirmation | null = null,
): SaveScriptResult => ({
  ok: false,
  code,
  preview,
  confirmation,
});

export class ScriptService {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly configuration: ScriptConfigurationSource,
    private readonly repository: ScriptRepository,
    private readonly executor: ScriptExecutor,
    private readonly now: () => number = Date.now,
    private readonly subtle: SubtleCrypto = crypto.subtle,
  ) {}

  save(input: SaveScriptInput): Promise<SaveScriptResult> {
    const operation = () => this.saveUnlocked(input);
    const queued = this.queue.then(operation, operation);
    this.queue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }

  async runInstalled(input: {
    sources: ScriptSource[];
  }): Promise<InstalledScriptResult> {
    const installed = await this.repository.read();
    const active = await this.configuration.getActive();
    return runInstalledScript(this.executor, {
      functionSource: installed?.source ?? DEFAULT_SCRIPT_SOURCE,
      sources: input.sources,
      previousIni: active?.rawIni ?? "",
    });
  }

  private async saveUnlocked(
    input: SaveScriptInput,
  ): Promise<SaveScriptResult> {
    if (!input.explicitUserAction) return failure("EXPLICIT_ACTION_REQUIRED");
    if (!(await this.repository.writable()))
      return failure("SYNC_UPDATE_REQUIRED");
    if (
      !isBoundedUtf8(input.functionSource, MAX_SCRIPT_SOURCE_BYTES) ||
      input.functionSource.length === 0 ||
      !validateScriptSources(input.sources)
    )
      return failure("SCRIPT_INPUT_OVERSIZED");

    const activeBefore = await this.configuration.getActive();
    const previousIni = activeBefore?.rawIni ?? "";
    const syntax = await this.executor.validateSyntax(input.functionSource);
    if (!syntax.ok) return failure(syntax.code);
    if (syntax.kind !== "syntax-valid") return failure("SCRIPT_SYNTAX_INVALID");

    const run = () =>
      this.executor.run({
        functionSource: input.functionSource,
        sources: structuredClone(input.sources),
        previousIni,
      });
    const first = await run();
    if (!first.ok) return failure(first.code);
    if (first.kind !== "output") return failure("SCRIPT_RESULT_INVALID");
    const second = await run();
    if (!second.ok) return failure(second.code);
    if (second.kind !== "output") return failure("SCRIPT_RESULT_INVALID");
    if (first.output !== second.output)
      return failure("SCRIPT_NONDETERMINISTIC");
    if (!validateScriptIni(first.output))
      return failure("SCRIPT_RESULT_INVALID");

    const [sourceSha256, outputSha256] = await Promise.all([
      sha256Hex(input.functionSource, this.subtle),
      sha256Hex(first.output, this.subtle),
    ]);
    const confirmation = { sourceSha256, outputSha256 };
    if (
      !input.confirmation ||
      input.confirmation.sourceSha256 !== sourceSha256 ||
      input.confirmation.outputSha256 !== outputSha256
    )
      return failure("CONFIRMATION_REQUIRED", first.output, confirmation);

    const activeAfter = await this.configuration.getActive();
    if (
      activeAfter?.revision !== activeBefore?.revision ||
      activeAfter?.rawIni !== activeBefore?.rawIni
    )
      return failure("CONFIGURATION_CHANGED");
    const previous = await this.repository.read();
    const installed: InstalledScript = {
      schemaVersion: 1,
      source: input.functionSource,
      sha256: sourceSha256,
      installedAt: this.now(),
      validationRevision: (previous?.validationRevision ?? 0) + 1,
    };
    if (isDefaultScriptSource(input.functionSource))
      await this.repository.clear();
    else await this.repository.write(installed);
    return {
      ok: true,
      installed: structuredClone(installed),
      preview: first.output,
    };
  }
}
