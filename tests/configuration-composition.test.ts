import { describe, expect, it } from "vitest";

import { CachedSourceScript } from "../src/application/cached-source-script";
import type { ConfigCandidate } from "../src/domain/configuration-provider";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type { ProviderSourceRef } from "../src/domain/provider-integration";

// THE defect this file exists for: a fetch belongs to ONE provider, but the
// active configuration belongs to all of them plus whatever the user wrote by
// hand. Activating only what a fetch returned meant every refresh silently
// discarded the manual INI and every other provider — and since the manual INI
// was only ever persisted as the active configuration, an automatic refresh
// nobody asked for could destroy it outright.
//
// The second half: EVERY contributor goes through the script, the manual INI
// included. There used to be a setting that decided which payloads were
// transformed and which were activated as they arrived, which made the pipeline
// conditional — a colour rule applied to some of your profiles and not others,
// and the reason lived in a dropdown rather than in the script. What the script
// returns is now the whole configuration.

class FakeCache implements ScriptCacheRepository {
  sources: StoredScriptSource[] = [];
  cache: CachedScriptResult | null = null;
  async readSource(): Promise<StoredScriptSource | null> {
    return this.sources[0] ?? null;
  }
  async readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]> {
    const keys = new Set(
      refs.map((ref) => `${ref.providerId}:${ref.sourceKind}`),
    );
    return this.sources.filter((entry) =>
      keys.has(`${entry.providerId}:${entry.identity.kind}`),
    );
  }
  async writeSource(value: StoredScriptSource): Promise<void> {
    this.sources = [
      ...this.sources.filter(
        (entry) =>
          entry.providerId !== value.providerId ||
          entry.identity.kind !== value.identity.kind,
      ),
      value,
    ];
  }
  async removeSource(): Promise<void> {}
  async retainSources(): Promise<void> {}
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
    this.sources = [];
    this.cache = null;
  }
}

const payload = (providerId: string, sourceText: string): ConfigCandidate => ({
  schemaVersion: 1,
  providerId,
  candidateId: `${providerId}-candidate`,
  sourceText,
  digestSha256: `${providerId}-digest`,
  providerRevision: `${providerId}-revision`,
  fetchedAt: 1_700_000_000_000,
  // What a connection stamps on a candidate: which kind of source this is and
  // which object it came from, in one value.
  sourceIdentity: {
    providerName: providerId,
    kind: "s3",
    region: "us-east-1",
    bucket: "b",
    key: `${providerId}.ini`,
  },
});

const build = (options: {
  manual?: string | null;
  refs: ProviderSourceRef[];
  run?: (input: {
    sources: unknown[];
  }) => Promise<{ ok: true; rawIni: string } | { ok: false; code: string }>;
}) => {
  const repository = new FakeCache();
  const runs: unknown[][] = [];
  const gateway = new CachedSourceScript(
    {
      run: async (input) => {
        runs.push(input.sources);
        return (
          (await options.run?.(input)) ?? {
            ok: true as const,
            rawIni:
              "[from-script]\nrole_arn = arn:aws:iam::333333333333:role/S\n",
          }
        );
      },
    },
    repository,
    {
      scriptSha256: async () => "script-digest",
      providerSources: async () => options.refs,
      manualIni: async () => options.manual ?? null,
    },
    undefined,
    () => 1_700_000_000_000,
  );
  return { gateway, repository, runs };
};

const refs = (
  ...entries: Array<[string, ProviderSourceRef["sourceKind"]]>
): ProviderSourceRef[] =>
  entries.map(([providerId, sourceKind]) => ({
    providerId,
    providerName: providerId,
    sourceKind,
  }));

describe("The active configuration is composed, not replaced", () => {
  it("keeps the manual INI when a provider is fetched from", async () => {
    const { gateway, runs } = build({
      manual: "[hand-written]\nrole_arn = arn:aws:iam::111111111111:role/H\n",
      refs: refs(["alpha", "s3"]),
    });

    const composed = await gateway.compose([
      payload(
        "alpha",
        "[from-alpha]\nrole_arn = arn:aws:iam::222222222222:role/A\n",
      ),
    ]);

    expect(composed.ok).toBe(true);
    const shown = (runs.at(-1) as Array<{ text: string }>).map(
      (source) => source.text,
    );
    expect(shown).toEqual([
      "[hand-written]\nrole_arn = arn:aws:iam::111111111111:role/H\n",
      "[from-alpha]\nrole_arn = arn:aws:iam::222222222222:role/A\n",
    ]);
  });

  it("keeps the OTHER providers when one of them is fetched from", async () => {
    const { gateway, runs } = build({
      refs: refs(["alpha", "s3"], ["bravo", "s3"]),
    });

    await gateway.compose([payload("alpha", "[from-alpha]\nx = 1\n")]);
    const composed = await gateway.compose([
      payload("bravo", "[from-bravo]\ny = 2\n"),
    ]);

    expect(composed.ok).toBe(true);
    const shown = (runs.at(-1) as Array<{ text: string }>).map(
      (source) => source.text,
    );
    expect(shown).toEqual(["[from-alpha]\nx = 1\n", "[from-bravo]\ny = 2\n"]);
  });

  // An organisation that distributes an AESR INI and wants it coloured,
  // filtered or renamed gets that without configuring anything: the extension
  // reads the INI on the way in, so the script is handed both the text and the
  // profiles it yielded.
  it("hands an INI to the script like anything else", async () => {
    const iniPayload =
      "[distributed]\nrole_arn = arn:aws:iam::444444444444:role/D\n";
    const { gateway, runs } = build({
      refs: refs(["alpha", "s3"]),
      run: async () => ({
        ok: true,
        rawIni:
          "[distributed]\nrole_arn = arn:aws:iam::444444444444:role/D\ncolor = 3366ff\n",
      }),
    });

    const composed = await gateway.compose([payload("alpha", iniPayload)]);

    expect(runs).toHaveLength(1);
    expect((runs[0] as Array<{ text: string }>)[0]?.text).toBe(iniPayload);
    expect(composed.ok).toBe(true);
    if (!composed.ok) throw new Error("unreachable");
    expect(composed.rawIni).toContain("color = 3366ff");
  });

  // There is no way to opt a payload out. A configuration where the rule
  // applies to some inputs and not others is one the reader cannot rely on,
  // and the reason it did not apply used to live in a dropdown on another
  // screen entirely.
  it("runs the script once over every contributor, the manual INI included", async () => {
    const { gateway, runs } = build({
      manual: "[hand-written]\nx = 1\n",
      refs: refs(["alpha", "s3"], ["bravo", "s3"], ["charlie", "s3"]),
    });

    await gateway.compose([payload("alpha", '{"a":1}')]);
    await gateway.compose([payload("bravo", "[from-bravo]\ny = 2\n")]);
    const composed = await gateway.compose([payload("charlie", '{"c":3}')]);

    expect(composed.ok).toBe(true);
    if (!composed.ok) throw new Error("unreachable");
    // ONE run over all four — the three payloads and what the user typed — not
    // one run each: a script that merges distributions cannot do it if it never
    // sees them together, and it cannot rename a hand-written profile it is
    // never shown.
    const last = runs.at(-1) as Array<{ providerId: string; text: string }>;
    expect(last).toHaveLength(4);
    expect(last[0].providerId).toBe("manual");
    expect(last[0].text).toBe("[hand-written]\nx = 1\n");
    expect(last.map((source) => source.providerId)).toEqual([
      "manual",
      "alpha",
      "bravo",
      "charlie",
    ]);
    // And the configuration is what the script returned, whole.
    expect(composed.rawIni).toContain("[from-script]");
  });

  it("drops a provider the definition no longer lists", async () => {
    const { gateway } = build({ refs: refs(["alpha", "s3"], ["bravo", "s3"]) });
    void gateway;
    await gateway.compose([payload("alpha", "[from-alpha]\nx = 1\n")]);
    await gateway.compose([payload("bravo", "[from-bravo]\ny = 2\n")]);

    const narrowed = build({ refs: refs(["bravo", "s3"]) });
    // Same stored payloads, a definition that now lists only one of them.
    narrowed.repository.sources = [
      {
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "alpha",
        providerName: "alpha",
        identity: { kind: "s3", region: "us-east-1", bucket: "b", key: "k" },
        sourceRevision: "alpha-revision",
        sourceText: "[from-alpha]\nx = 1\n",
        fetchedAt: 1_700_000_000_000,
      },
      {
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "bravo",
        providerName: "bravo",
        identity: { kind: "s3", region: "us-east-1", bucket: "b", key: "k" },
        sourceRevision: "bravo-revision",
        sourceText: "[from-bravo]\ny = 2\n",
        fetchedAt: 1_700_000_000_000,
      },
    ];

    const composed = await narrowed.gateway.compose([]);

    expect(composed.ok).toBe(true);
    const shown = (narrowed.runs.at(-1) as Array<{ providerId: string }>).map(
      (source) => source.providerId,
    );
    expect(shown).toEqual(["bravo"]);
  });

  // "" would read as "you have no roles", which is a very different claim from
  // "nothing contributed anything this time".
  it("refuses with a code rather than activating an empty configuration", async () => {
    const { gateway } = build({ manual: "   ", refs: [] });

    expect(await gateway.compose([])).toEqual({
      ok: false,
      code: "SCRIPT_SOURCE_MISSING",
    });
  });

  // There is no concatenation left to get wrong. Two INIs are two SOURCES the
  // script is handed separately, so a trailing section header in one of them
  // can no longer swallow the first key of the next.
  it("hands contributors over separately rather than joining their text", async () => {
    const { gateway, runs } = build({
      manual: "[hand-written]\nrole_arn = arn:aws:iam::111111111111:role/H",
      refs: refs(["alpha", "s3"]),
    });

    await gateway.compose([
      payload("alpha", "role_name = NotPartOfTheManualProfile\n"),
    ]);

    const shown = (runs.at(-1) as Array<{ text: string }>).map(
      (source) => source.text,
    );
    expect(shown).toHaveLength(2);
    expect(shown[0]).not.toContain("NotPartOfTheManualProfile");
  });
});
