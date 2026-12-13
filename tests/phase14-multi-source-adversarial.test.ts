import { describe, expect, it } from "vitest";
import {
  providerSourceRefKey,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import type { ProviderSourceScriptResult } from "../src/application/configuration-provider-coordinator";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type {
  CachedScriptResult,
  StoredScriptSource,
} from "../src/domain/script-cache";
import {
  MAX_SCRIPT_INPUT_BYTES,
  validateScriptSources,
  type ScriptLoopbackSource,
  type ScriptObjectSource,
  type ScriptSource,
} from "../src/domain/script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const nonce = "0123456789abcdef";

const textOf = (source: ScriptSource): string =>
  "text" in source ? source.text : "";

// One source per kind, because a source IS its kind now: a Partial over the
// union would let a test write an s3 source carrying an endpoint, which is the
// state the union exists to forbid.
const source = (
  overrides: Partial<Omit<ScriptObjectSource, "kind">> = {},
): ScriptObjectSource => ({
  kind: "s3",
  providerId: "s3-config",
  providerName: "Test provider",
  identity: { region: "us-east-1", bucket: "b", key: "k" },
  revision: "rev-1",
  text: "one",
  profiles: null,
  ...overrides,
});

const loopbackSource = (
  overrides: Partial<Omit<ScriptLoopbackSource, "kind">> = {},
): ScriptLoopbackSource => ({
  kind: "loopback",
  providerId: "loopback-config",
  providerName: "Test provider",
  identity: { endpoint: "http://localhost" },
  revision: "rev-1",
  text: "one",
  profiles: null,
  ...overrides,
});

const runRequest = (functionSource: string, sources: ScriptSource[]) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce,
    type: "RUN_SCRIPT",
    payload: {
      functionSource,
      sources,
      previousIni: "",
    },
  });

// A tiny in-memory repository, standing in for the local-only storage area
// the real repository wraps: only the read/write behaviour the gateway
// depends on, nothing chrome-specific.
class MemoryCacheRepository implements ScriptCacheRepository {
  sources = new Map<string, StoredScriptSource>();
  cache: CachedScriptResult | null = null;

  async readSource(ref: ProviderSourceRef): Promise<StoredScriptSource | null> {
    return this.sources.get(providerSourceRefKey(ref)) ?? null;
  }
  async readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]> {
    return refs
      .map((ref) => this.sources.get(providerSourceRefKey(ref)))
      .filter((entry): entry is StoredScriptSource => Boolean(entry));
  }
  async writeSource(value: StoredScriptSource): Promise<void> {
    this.sources.set(`${value.providerId}:${value.identity.kind}`, value);
  }
  async removeSource(providerId: string): Promise<void> {
    for (const [key, entry] of [...this.sources])
      if (entry.providerId === providerId) this.sources.delete(key);
  }
  async retainSources(refs: readonly ProviderSourceRef[]): Promise<void> {
    const keep = new Set(refs.map(providerSourceRefKey));
    for (const key of [...this.sources.keys()])
      if (!keep.has(key)) this.sources.delete(key);
  }
  async readCache(): Promise<CachedScriptResult | null> {
    return this.cache;
  }
  async writeCache(value: CachedScriptResult): Promise<void> {
    this.cache = value;
  }
  async clearCache(): Promise<void> {
    this.cache = null;
  }
  async clear(): Promise<void> {
    this.sources.clear();
    this.cache = null;
  }
}

const inputsFor = (
  scriptSha256: string,
  providerIds: string[] = [],
): ScriptInputs => ({
  scriptSha256: async () => scriptSha256,
  providerSources: async () =>
    providerIds.map((providerId) => ({
      providerId,
      providerName: "Test provider",
      sourceKind: "s3" as const,
    })),
});

describe("phase14 multi-source adversarial", () => {
  it("merges two distinct-provider sources through one shared script and proves both contributed", async () => {
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: "rev-a",
      text: "alpha",
    });
    const b = loopbackSource({
      providerId: "loopback-config",
      identity: { endpoint: "http://localhost" },
      revision: "rev-b",
      text: "beta",
    });
    const mergeScript = `const pipeline = [(profiles, context) => {
      const sources = context.sources;
      const merged = sources.map((s) => s.providerId + ":" + s.text).join(",");
      return [
        {
          name: "merged",
          values: {
            aws_account_id: "000000000000",
            role_name: "ReadOnly",
            contributors: merged,
          },
        },
      ];
    }];`;
    const result = await runRequest(mergeScript, [a, b]);
    expect(result.type).toBe("SCRIPT_RESULT");
    if (result.payload.kind !== "output")
      throw new Error(`expected output, got ${JSON.stringify(result.payload)}`);
    expect(result.payload.output).toContain("s3-config:alpha");
    expect(result.payload.output).toContain("loopback-config:beta");
  });

  it("re-runs the script through the cache when exactly one contributing source revision changes", async () => {
    const repository = new MemoryCacheRepository();
    let runCount = 0;
    const runner: ScriptRunner = {
      run: async ({ sources }) => {
        runCount += 1;
        const merged = sources
          .map((entry) => ("text" in entry ? entry.text : ""))
          .join("+");
        return {
          ok: true,
          rawIni: `[m]\naws_account_id=000000000000\nrole_name=${merged}\n`,
        } satisfies ProviderSourceScriptResult;
      },
    };
    const gateway = new CachedSourceScript(
      runner,
      repository,
      inputsFor("script-sha"),
    );
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: "rev-a-1",
      text: "alpha1",
    });
    const b = loopbackSource({
      providerId: "loopback-config",
      identity: { endpoint: "http://localhost" },
      revision: "rev-b-1",
      text: "beta1",
    });

    const first = await gateway.resolveSources([a, b]);
    expect(first.ok).toBe(true);
    expect(runCount).toBe(1);

    // Same two sources, unchanged: must be served from cache, not re-run.
    const second = await gateway.resolveSources([a, b]);
    expect(second.ok).toBe(true);
    expect(runCount).toBe(1);

    // Change ONLY b's revision (and, consistently, its text) — a's revision
    // is untouched. The cache tag covers the whole collection, so this must
    // still be a miss and the script must run again.
    const bRevised = { ...b, revision: "rev-b-2", text: "beta2" };
    const third = await gateway.resolveSources([a, bRevised]);
    expect(third.ok).toBe(true);
    expect(runCount).toBe(2);
    if (third.ok) expect(third.rawIni).toContain("alpha1+beta2");
  });

  it("rejects an empty source collection distinguishably rather than transforming nothing", async () => {
    expect(validateScriptSources([])).toBe(false);

    const repository = new MemoryCacheRepository();
    const runner: ScriptRunner = {
      run: async () => ({ ok: true, rawIni: "[x]\n" }),
    };
    const gateway = new CachedSourceScript(
      runner,
      repository,
      inputsFor("script-sha"),
    );
    const result = await gateway.resolveSources([]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("SCRIPT_SOURCE_MISSING");
  });

  it("rejects two entries that claim the same provider id, kind, and identity as a duplicate, not a second source", () => {
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: "rev-1",
      text: "one",
    });
    const duplicate = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: "rev-1",
      text: "one",
    });
    expect(validateScriptSources([a, duplicate])).toBe(false);
  });

  it("enforces the input bound across the whole collection, not per entry: two under-limit entries whose total exceeds it are rejected", () => {
    const half = "x".repeat(Math.floor(MAX_SCRIPT_INPUT_BYTES * 0.6));
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k1" },
      revision: "rev-1",
      text: half,
    });
    const b = loopbackSource({
      providerId: "loopback-config",
      identity: { endpoint: "e" },
      revision: "rev-2",
      text: half,
    });
    // Each entry alone is comfortably under the limit...
    expect(a.text.length).toBeLessThan(MAX_SCRIPT_INPUT_BYTES);
    expect(b.text.length).toBeLessThan(MAX_SCRIPT_INPUT_BYTES);
    // ...but together they exceed it, and that must be caught in aggregate.
    expect(validateScriptSources([a, b])).toBe(false);
  });

  it("prevents a script from mutating the frozen sources collection or any entry other code sees", async () => {
    const mutatingScript = `const pipeline = [(profiles, context) => {
      const sources = context.sources;
      let threw = null;
      try { sources[0].text = "tampered"; } catch (e) { threw = e; }
      try { sources.push(sources[0]); } catch (e) { threw = threw || e; }
      try { sources[0].identity.bucket = "tampered"; } catch (e) { threw = threw || e; }
      return [
        {
          name: "proof",
          values: {
            aws_account_id: "000000000000",
            role_name:
              (sources[0].text === "one" ? "unchanged" : "MUTATED") +
              "-len" + sources.length +
              "-id" + sources[0].identity.bucket,
          },
        },
      ];
    }];`;
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: "rev-1",
      text: "one",
    });
    const result = await runRequest(mutatingScript, [a]);
    expect(result.type).toBe("SCRIPT_RESULT");
    if (result.payload.kind !== "output")
      throw new Error(`expected output, got ${JSON.stringify(result.payload)}`);
    // Whether the assignments silently no-op (non-strict-mode-like) or throw,
    // the collection and its entries as seen by later code must be untouched.
    // The spacing is the INI writer's, not the script's: the script returns
    // profiles now and the boundary is what writes them out.
    expect(result.payload.output).toContain("role_name = unchanged-len1-idb");
  });

  it("distinguishes a null-revision source from a stale one, still producing a valid cache key", async () => {
    const a = source({
      providerId: "s3-config",
      providerName: "Test provider",
      identity: { region: "us-east-1", bucket: "b", key: "k" },
      revision: null,
      text: "one",
    });
    expect(validateScriptSources([a])).toBe(true);

    const repository = new MemoryCacheRepository();
    let runCount = 0;
    const runner: ScriptRunner = {
      run: async ({ sources }) => {
        runCount += 1;
        return {
          ok: true,
          rawIni: `[m]\naws_account_id=000000000000\nrole_name=${textOf(sources[0])}\n`,
        };
      },
    };
    const gateway = new CachedSourceScript(
      runner,
      repository,
      inputsFor("script-sha"),
    );
    const first = await gateway.resolveSources([a]);
    expect(first.ok).toBe(true);
    expect(runCount).toBe(1);
    // Same null-revision source again: still a cache hit, a null revision is
    // not itself a permanent cache-miss trigger.
    const second = await gateway.resolveSources([a]);
    expect(second.ok).toBe(true);
    expect(runCount).toBe(1);
  });
});
