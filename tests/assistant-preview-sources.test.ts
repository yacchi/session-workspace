import { describe, expect, it } from "vitest";

import {
  ScriptPreview,
  scriptPreviewSources,
} from "../src/application/script-preview";
import type { ProviderSourceRef } from "../src/domain/provider-integration";
import type { ScriptSource } from "../src/domain/script";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

const REF: ProviderSourceRef = {
  providerId: "s3-provider",
  providerName: "Provider",
  sourceKind: "s3",
};

const STORED: StoredScriptSource = {
  schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
  providerId: REF.providerId,
  providerName: REF.providerName,
  identity: {
    kind: "s3",
    region: "us-east-1",
    bucket: "bucket",
    key: "config.ini",
  },
  sourceRevision: "rev-1",
  sourceText:
    "[profile from-provider]\nrole_arn = arn:aws:iam::000000000000:role/R\n",
  fetchedAt: 1,
};

const refuse = (name: string) => async (): Promise<never> => {
  throw new Error(`${name} must not be called by a preview`);
};

const readOnlyRepository = (): ScriptCacheRepository => ({
  readSource: async () => STORED,
  readSources: async (refs) =>
    refs.some((ref) => ref.providerId === STORED.providerId) ? [STORED] : [],
  readCache: async () => null,
  writeSource: refuse("writeSource"),
  removeSource: refuse("removeSource"),
  retainSources: refuse("retainSources"),
  writeCache: refuse("writeCache"),
  clearCache: refuse("clearCache"),
  clear: refuse("clear"),
});

const recordingExecutor = () => {
  const seen: Array<{ sources: ScriptSource[]; previousIni: string }> = [];
  const executor = {
    validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
    run: async (input: { sources: ScriptSource[]; previousIni: string }) => {
      seen.push({ sources: input.sources, previousIni: input.previousIni });
      return {
        ok: true,
        kind: "output",
        output: "[profile out]\nrole_arn = arn:aws:iam::000000000000:role/R\n",
      };
    },
  } as unknown as ScriptExecutor;
  return { executor, seen };
};

const sourcesWith = (manualIni: string | null | undefined) =>
  scriptPreviewSources({
    repository: readOnlyRepository(),
    providerSources: async () => [REF],
    savedManualIni: refuse("savedManualIni"),
    previousIni: async () => "[profile active]\n",
    manualIni,
  });

describe("A preview on a proposed manual configuration", () => {
  it("reads the proposal instead of the saved manual configuration and writes nothing", async () => {
    const { executor, seen } = recordingExecutor();
    const proposed =
      "[profile proposed]\nrole_arn = arn:aws:iam::000000000000:role/P\n";

    const result = await new ScriptPreview(executor, sourcesWith(proposed)).run(
      "const pipeline = [];",
    );

    expect(result.ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(
      seen[0].sources.map((source) => [source.providerId, source.kind]),
    ).toEqual([
      ["manual", "manual"],
      ["s3-provider", "s3"],
    ]);
    const manual = seen[0].sources[0];
    expect(manual.kind === "manual" ? manual.text : null).toBe(proposed);
    expect(seen[0].previousIni).toBe("[profile active]\n");
  });

  it("drops the manual source for an empty proposal without reading the saved one", async () => {
    const { executor, seen } = recordingExecutor();

    await new ScriptPreview(executor, sourcesWith("")).run(
      "const pipeline = [];",
    );

    expect(seen[0].sources.map((source) => source.providerId)).toEqual([
      "s3-provider",
    ]);
  });

  it("reads the saved manual configuration when nothing is proposed", async () => {
    const { executor, seen } = recordingExecutor();
    let reads = 0;

    await new ScriptPreview(
      executor,
      scriptPreviewSources({
        repository: readOnlyRepository(),
        providerSources: async () => [REF],
        savedManualIni: async () => {
          reads += 1;
          return "[profile saved]\nrole_arn = arn:aws:iam::000000000000:role/S\n";
        },
        previousIni: async () => "",
      }),
    ).run("const pipeline = [];");

    expect(reads).toBe(1);
    const manual = seen[0].sources[0];
    expect(manual.kind === "manual" ? manual.text : null).toContain(
      "[profile saved]",
    );
  });
});
