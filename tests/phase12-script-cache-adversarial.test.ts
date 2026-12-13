// Adversarial coverage for the local raw-payload cache and its on-demand
// script, beyond what phase13-script-cache.test.ts already
// exercises: storage corruption that bypasses the repository's own writer,
// concurrent readers racing the same cache entry, and the exact-size boundary
// the validators are supposed to allow.

import { describe, expect, it } from "vitest";
import { type ProviderSourceRef } from "../src/domain/provider-integration";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
  sourceFor,
} from "../src/application/cached-source-script";
import type { ProviderSourceScriptResult } from "../src/application/configuration-provider-coordinator";
import {
  MAX_READY_INI_BYTES,
  MAX_SOURCE_DATA_BYTES,
  sha256Hex,
  type ConfigCandidate,
} from "../src/domain/configuration-provider";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  scriptInputsRevision,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

// One contribution of one provider, in the terms the source collection is
// keyed by. Every payload these tests write is an S3 source of its provider.
const sourceRefOf = (providerId: string): ProviderSourceRef => ({
  providerId,
  providerName: "Test provider",
  sourceKind: "s3",
});

const SOURCE_KEY = "configuration.script.source";
const CACHE_KEY = "configuration.script.cache";

class MemoryArea {
  readonly value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

const sourceText = '{"roles":[{"name":"admin"}]}';

const iniFor = (roleName: string): string =>
  `[safe]\naws_account_id=000000000000\nrole_name=${roleName}\n`;

const candidateFor = async (revision: string | null, text = sourceText) =>
  ({
    schemaVersion: 1,
    providerId: "s3-config",
    candidateId: "candidate-1",
    sourceText: text,
    digestSha256: await sha256Hex(text),
    providerRevision: revision,
    fetchedAt: 1_753_574_400_000,
    // What a connection stamps on every candidate it hands back: which kind of
    // provider, which of its sources, and what the user called it.
    sourceIdentity: {
      kind: "s3",
      providerName: "Test provider",
      region: "us-east-1",
      bucket: "b",
      key: "k",
    },
  }) satisfies ConfigCandidate;

const runnerFor = (
  outputs: () => ProviderSourceScriptResult,
  delayMs = 0,
): ScriptRunner & { calls: number } => {
  const state = { calls: 0 };
  return {
    get calls() {
      return state.calls;
    },
    run: async () => {
      state.calls += 1;
      if (delayMs > 0) await new Promise((r) => setTimeout(r, delayMs));
      return outputs();
    },
  };
};

// A stored payload the way the cache keeps it: the provider's identity travels
// with the text, because a re-run of the script from storage has to hand the
// script the same entry a fetch would have.
const storedSourceFor = (input: {
  providerId?: string;
  sourceRevision: string;
  sourceText: string;
  fetchedAt?: number;
}): StoredScriptSource => ({
  schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
  providerId: input.providerId ?? "s3-config",
  providerName: "Test provider",
  // A stored record carries its kind INSIDE the identity: the field is a
  // ProviderSourceIdentity, so "which kind" and "which object" are one value.
  identity: { kind: "s3", region: "us-east-1", bucket: "b", key: "k" },
  sourceRevision: input.sourceRevision,
  sourceText: input.sourceText,
  fetchedAt: input.fetchedAt ?? 1_753_574_400_000,
});

// The stored shape: one entry per contribution, keyed by provider and source.
const storedSourceMapFor = (input: {
  providerId?: string;
  sourceRevision: string;
  sourceText: string;
  fetchedAt?: number;
}) => ({ [`${input.providerId ?? "s3-config"}:s3`]: storedSourceFor(input) });

// The digest the cache is keyed on, for the single-source collections these
// tests work with.
// The whole source goes into the tag now, payload included, so a helper that
// leaves the text blank computes a tag the extension never would.
const sourcesRevisionFor = (
  sourceRevision: string,
  providerId = "s3-config",
  text = sourceText,
): Promise<string> =>
  scriptInputsRevision({
    product: __ARW_PRODUCT_REVISION__,
    sources: [
      sourceFor({
        providerId,
        sourceIdentity: {
          kind: "s3",
          providerName: "Test provider",
          region: "us-east-1",
          bucket: "b",
          key: "k",
        },
        revision: sourceRevision,
        text,
      }),
    ],
  });

const inputsFor = (state: { sha256: string | null }): ScriptInputs => ({
  scriptSha256: async () => state.sha256,
  providerSources: async () => [
    {
      providerId: "s3-config",
      providerName: "Test provider",
      sourceKind: "s3" as const,
    },
  ],
});

describe("Phase 12/13 script cache adversarial", () => {
  it("treats a cache entry with a matching revision but a corrupted payload as a miss, and re-transforms", async () => {
    const candidate = await candidateFor("etag-1");
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    const inputs = { sha256: "a".repeat(64) };

    // Seed a source and a cache entry directly into storage, bypassing the
    // repository's writer, the way real storage corruption (a partial write,
    // a hand edit, a bug in another version) would show up: the revision and
    // the script digest line up, but the payload itself no longer validates.
    await local.set({
      [SOURCE_KEY]: storedSourceMapFor({
        sourceRevision: "etag-1",
        sourceText: candidate.sourceText,
      }),
    });
    await local.set({
      [CACHE_KEY]: {
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "s3-config",
        sourcesRevision: await sourcesRevisionFor("etag-1"),
        scriptSha256: inputs.sha256,
        // Corrupt: rawIni must be a string.
        rawIni: 12345,
        runAt: 1_753_574_450_000,
        staleSince: null,
        lastFailureCode: null,
      },
    });

    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }));
    const script = new CachedSourceScript(
      runner,
      repository,
      inputsFor(inputs),
      undefined,
      () => 1_753_574_500_000,
    );

    const result = await script.resolveStored();

    // A corrupt entry must never be served as if it were good data, and it
    // must not make the request fail either: it is a cache miss, so the
    // script runs and produces a fresh, valid result.
    expect(result).toEqual({ ok: true, rawIni: iniFor("Admin") });
    expect(runner.calls).toBe(1);
    expect(local.value[CACHE_KEY]).toMatchObject({ rawIni: iniFor("Admin") });
  });

  it("runs the script at most once for concurrent reads of the same revision, script, and options", async () => {
    const candidate = await candidateFor("etag-1");
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    await repository.writeSource(
      storedSourceFor({
        providerId: candidate.providerId,
        sourceRevision: "etag-1",
        sourceText: candidate.sourceText,
        fetchedAt: candidate.fetchedAt,
      }),
    );
    const inputs = { sha256: "a".repeat(64), options: { user: "alice" } };
    // A runner slow enough that three readers are all in flight before any
    // of them could have written the cache back.
    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }), 20);
    const script = new CachedSourceScript(
      runner,
      repository,
      inputsFor(inputs),
    );

    const [a, b, c] = await Promise.all([
      script.resolveStored(),
      script.resolveStored(),
      script.resolveStored(),
    ]);

    expect(a).toEqual({ ok: true, rawIni: iniFor("Admin") });
    expect(b).toEqual({ ok: true, rawIni: iniFor("Admin") });
    expect(c).toEqual({ ok: true, rawIni: iniFor("Admin") });
    // Three concurrent popup opens for an identical, already-cached
    // configuration must not pay the script budget three times over.
    expect(runner.calls).toBe(1);
  });

  it("accepts a stored source payload and a cached result at exactly the documented size limits", async () => {
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);

    // Exactly at MAX_SOURCE_DATA_BYTES (all ASCII, so byte length == char
    // length): the boundary itself must be accepted, not just values below it.
    const exactSourceText = "a".repeat(MAX_SOURCE_DATA_BYTES);
    await expect(
      repository.writeSource(
        storedSourceFor({
          sourceRevision: "etag-1",
          sourceText: exactSourceText,
        }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      repository.readSource(sourceRefOf("s3-config")),
    ).resolves.toMatchObject({
      sourceText: exactSourceText,
    });

    // One byte over must be rejected, proving the check is a real boundary
    // and not an approximation.
    await expect(
      repository.writeSource(
        storedSourceFor({
          sourceRevision: "etag-1",
          sourceText: exactSourceText + "a",
        }),
      ),
    ).rejects.toThrow();

    // Same pair of checks for the transformed-result side, at
    // MAX_READY_INI_BYTES.
    const scriptSha256 = "a".repeat(64);
    const exactRawIni = "a".repeat(MAX_READY_INI_BYTES);
    const sourcesRevision = await sourcesRevisionFor("etag-1");
    await expect(
      repository.writeCache({
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "s3-config",
        sourcesRevision,
        scriptSha256,
        rawIni: exactRawIni,
        expectationFailures: null,
        runAt: 1_753_574_450_000,
        staleSince: null,
        lastFailureCode: null,
      }),
    ).resolves.toBeUndefined();
    await expect(repository.readCache()).resolves.toMatchObject({
      rawIni: exactRawIni,
    });

    await expect(
      repository.writeCache({
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "s3-config",
        sourcesRevision,
        scriptSha256,
        rawIni: exactRawIni + "a",
        expectationFailures: null,
        runAt: 1_753_574_450_000,
        staleSince: null,
        lastFailureCode: null,
      }),
    ).rejects.toThrow();
  });

  it("re-transforms when the installed script is edited, and only then, through the full resolve path", async () => {
    const candidate = await candidateFor("etag-1");
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    // The script is now the ONLY user-controlled input to a run — a script
    // holds its own constants — so its digest is the whole of "the user
    // changed something", and this is the path that has to prove it.
    const inputs = { sha256: "a".repeat(64) };
    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }));
    const script = new CachedSourceScript(
      runner,
      repository,
      inputsFor(inputs),
    );

    await script.run([candidate]);
    expect(runner.calls).toBe(1);

    // Nothing changed: the same script, the same sources. A second resolve
    // must not pay the two-second execution budget again.
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(runner.calls).toBe(1);

    // The script was edited on this machine or another one. Same sources,
    // same everything else, and the run happens again.
    inputs.sha256 = "b".repeat(64);
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(runner.calls).toBe(2);

    // And the entry written under the edited script is itself a hit.
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(runner.calls).toBe(2);
  });

  it("keeps the last good cached configuration intact, byte for byte, after a script fails following a successful fetch", async () => {
    const candidate = await candidateFor("etag-1");
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    const inputs = { sha256: "a".repeat(64) };
    let outcome: ProviderSourceScriptResult = {
      ok: true,
      rawIni: iniFor("Admin"),
    };
    const runner: ScriptRunner = { run: async () => outcome };
    const script = new CachedSourceScript(
      runner,
      repository,
      inputsFor(inputs),
      undefined,
      () => 1_753_574_500_000,
    );

    await script.run([candidate]);
    const goodCacheBefore = structuredClone(local.value[CACHE_KEY]);
    expect(goodCacheBefore).toMatchObject({ rawIni: iniFor("Admin") });

    // The script is edited (still the same revision), and the run under the
    // edited script fails outright.
    inputs.sha256 = "b".repeat(64);
    outcome = { ok: false, code: "SCRIPT_RUNTIME_ERROR" };
    const result = await script.resolveStored();

    // The caller still gets a usable configuration: the last good one.
    expect(result).toEqual({ ok: true, rawIni: iniFor("Admin") });
    // And the payload bytes of that last-good entry are untouched — only the
    // staleness bookkeeping may change.
    expect((local.value[CACHE_KEY] as { rawIni: string }).rawIni).toBe(
      iniFor("Admin"),
    );
    expect(local.value[CACHE_KEY]).toMatchObject({
      staleSince: 1_753_574_500_000,
      lastFailureCode: "SCRIPT_RUNTIME_ERROR",
    });
    // The stored source payload itself was never touched by this failure.
    expect(
      (local.value[SOURCE_KEY] as Record<string, unknown>)["s3-config:s3"],
    ).toMatchObject({
      sourceText: candidate.sourceText,
      sourceRevision: "etag-1",
    });
  });
});
