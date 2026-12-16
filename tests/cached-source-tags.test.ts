import { describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  sourceFor,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import type { ProviderSourceScriptResult } from "../src/application/configuration-provider-coordinator";
import type { ConfigCandidate } from "../src/domain/configuration-provider";
import type { ProviderSourceRef } from "../src/domain/provider-integration";
import type { ScriptSource } from "../src/domain/script";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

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

const iniText = [
  "[profile safe]",
  "sso_account_id=210987654321",
  "sso_role_name=ReadOnly",
  "",
].join("\n");

const s3Identity = {
  kind: "s3" as const,
  region: "ap-northeast-1",
  bucket: "example-config-bucket",
  key: "profiles.ini",
};

const s3Candidate = (): ConfigCandidate => ({
  schemaVersion: 1,
  providerId: "s3-config",
  candidateId: "s3-candidate",
  sourceText: iniText,
  digestSha256: "a".repeat(64),
  providerRevision: null,
  fetchedAt: 1_753_574_500_000,
  sourceIdentity: s3Identity,
});

const s3Ref = (tags?: string[]): ProviderSourceRef => ({
  providerId: "s3-config",
  providerName: "Test provider",
  sourceKind: "s3",
  ...(tags === undefined ? {} : { tags }),
});

const runnerFor = () => {
  const calls: { sources: ScriptSource[] }[] = [];
  const runner: ScriptRunner = {
    run: async (input): Promise<ProviderSourceScriptResult> => {
      calls.push({ sources: [...input.sources] });
      return { ok: true, rawIni: iniText };
    },
  };
  return { runner, calls };
};

const inputsFor = (state: {
  refs: ProviderSourceRef[];
  manualIni?: string | null;
}): ScriptInputs => ({
  scriptSha256: async () => "d".repeat(64),
  providerSources: async () => state.refs.map((ref) => ({ ...ref })),
  manualIni: async () => state.manualIni ?? null,
});

const scriptWith = (
  refs: ProviderSourceRef[],
  runner: ScriptRunner,
  manualIni?: string | null,
) => {
  const state = { refs, manualIni };
  const script = new CachedSourceScript(
    runner,
    new ChromeStorageScriptCacheRepository(new MemoryArea()),
    inputsFor(state),
  );
  return { script, state };
};

describe("cached source tags", () => {
  it("gives the stored source the tags of its provider ref, in order", async () => {
    const { runner } = runnerFor();
    const { script } = scriptWith([s3Ref(["prod", "team-a"])], runner);
    await script.run([s3Candidate()]);
    const sources = await script.contributors();
    expect(sources).toHaveLength(1);
    expect(sources[0]?.tags).toEqual(["prod", "team-a"]);
  });

  it("hands the tags of a freshly fetched source to the runner", async () => {
    const { runner, calls } = runnerFor();
    const { script } = scriptWith([s3Ref(["team-a", "prod"])], runner);
    await script.run([s3Candidate()]);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.sources[0]?.tags).toEqual(["team-a", "prod"]);
  });

  it("leaves the tags key off sources of an untagged or empty-tag provider", async () => {
    const { runner } = runnerFor();
    for (const ref of [s3Ref(), s3Ref([])]) {
      const { script } = scriptWith([ref], runner);
      await script.run([s3Candidate()]);
      const [source] = await script.contributors();
      expect("tags" in (source ?? {})).toBe(false);
      expect(JSON.stringify(source)).not.toContain("tags");
    }
  });

  it("never gives the manual source tags", async () => {
    const { runner } = runnerFor();
    const { script } = scriptWith([s3Ref(["team-a"])], runner, iniText);
    await script.run([s3Candidate()]);
    const sources = await script.contributors();
    const manual = sources.find((source) => source.kind === "manual");
    expect(manual).toBeDefined();
    expect("tags" in (manual ?? {})).toBe(false);
    expect(sources.find((source) => source.kind === "s3")?.tags).toEqual([
      "team-a",
    ]);
  });

  it("gives each ref of one provider its own tags", async () => {
    const { runner } = runnerFor();
    const idcCandidate: ConfigCandidate = {
      ...s3Candidate(),
      candidateId: "idc-candidate",
      sourceText: "{}",
      sourceIdentity: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        region: "ap-northeast-1",
      },
    };
    const { script } = scriptWith(
      [
        {
          providerId: "s3-config",
          providerName: "Test provider",
          sourceKind: "identity-center",
          tags: ["idc"],
        },
        s3Ref(["s3"]),
      ],
      runner,
    );
    await script.run([idcCandidate, s3Candidate()]);
    const sources = await script.contributors();
    expect(sources.map((source) => [source.kind, source.tags])).toEqual([
      ["identity-center", ["idc"]],
      ["s3", ["s3"]],
    ]);
  });

  it("misses the cache when only a provider's tags change", async () => {
    const { runner, calls } = runnerFor();
    const { script, state } = scriptWith([s3Ref(["a"])], runner);
    await script.run([s3Candidate()]);
    expect(calls).toHaveLength(1);

    await script.resolveStored();
    expect(calls).toHaveLength(1);

    state.refs = [s3Ref(["b"])];
    await script.resolveStored();
    expect(calls).toHaveLength(2);
    expect(calls[1]?.sources[0]?.tags).toEqual(["b"]);

    await script.resolveStored();
    expect(calls).toHaveLength(2);
  });
});

describe("sourceFor tags", () => {
  it("omits the tags key when no tags are given", () => {
    const source = sourceFor({
      providerId: "s3-config",
      sourceIdentity: s3Identity,
      revision: "r",
      text: iniText,
      tags: [],
    });
    expect("tags" in source).toBe(false);
  });

  it("ignores tags on a manual identity", () => {
    const source = sourceFor({
      providerId: "manual",
      revision: "r",
      text: iniText,
      tags: ["team-a"],
    });
    expect("tags" in source).toBe(false);
  });
});
