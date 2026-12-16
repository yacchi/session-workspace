import type {
  ProviderSourceScriptGateway,
  ProviderSourceScriptResult,
} from "./configuration-provider-coordinator";
import {
  sha256Hex,
  type ConfigCandidate,
  type ProviderSourceIdentity,
} from "../domain/configuration-provider";
import { validateIdentityCenterAssignments } from "../domain/identity-center-assignments";
import { validateProjectListing } from "../domain/project-listing";

export const MANUAL_SOURCE_ID = "manual";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  MAX_SCRIPT_INPUT_BYTES,
  readSourceProfiles,
  scriptSourcesBytes,
  utf8Size,
  type ScriptSource,
} from "../domain/script";
import {
  scriptCacheHit,
  scriptSourceRevisionOf,
  scriptInputsRevision,
  SCRIPT_CACHE_SCHEMA_VERSION,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../domain/script-cache";
import type { ScriptCacheRepository } from "../infrastructure/script-cache-repository";
import {
  providerSourceRefKey,
  type ProviderSourceRef,
} from "../domain/provider-integration";

export interface ScriptRunner {
  run(input: { sources: ScriptSource[] }): Promise<ProviderSourceScriptResult>;
}

export interface ScriptInputs {
  scriptSha256(): Promise<string | null>;
  providerSources(): Promise<ProviderSourceRef[]>;
  manualIni?(): Promise<string | null>;
}

export interface ScriptCacheStatus {
  providerId: string | null;
  providerIds: string[];
  sourceKeys: string[];
  sourceRevision: string | null;
  sourceBytes: number;
  fetchedAt: number | null;
  cachedBytes: number;
  runAt: number | null;
  staleSince: number | null;
  lastFailureCode: string | null;
}

export const EMPTY_SCRIPT_CACHE_STATUS: ScriptCacheStatus = {
  providerId: null,
  providerIds: [],
  sourceKeys: [],
  sourceRevision: null,
  sourceBytes: 0,
  fetchedAt: null,
  cachedBytes: 0,
  runAt: null,
  staleSince: null,
  lastFailureCode: null,
};

export const readScriptCacheStatus = async (
  repository: ScriptCacheRepository,
  refs: readonly ProviderSourceRef[] = [],
): Promise<ScriptCacheStatus> => {
  const [sources, cached] = await Promise.all([
    repository.readSources(refs),
    repository.readCache(),
  ]);
  const source = sources[0] ?? null;
  return {
    providerId: source?.providerId ?? cached?.providerId ?? null,
    providerIds: sources.map((entry) => entry.providerId),
    sourceKeys: sources.map(
      (entry) => `${entry.providerId}:${entry.identity.kind}`,
    ),
    sourceRevision: source?.sourceRevision ?? null,
    sourceBytes: sources.reduce(
      (total, entry) => total + utf8Size(entry.sourceText),
      0,
    ),
    fetchedAt: sources.reduce<number | null>(
      (latest, entry) => Math.max(latest ?? 0, entry.fetchedAt) || null,
      null,
    ),
    cachedBytes: cached ? utf8Size(cached.rawIni) : 0,
    runAt: cached?.runAt ?? null,
    staleSince: cached?.staleSince ?? null,
    lastFailureCode: cached?.lastFailureCode ?? null,
  };
};

interface SourceInput {
  providerId: string;
  sourceIdentity?: ProviderSourceIdentity;
  revision: string;
  text: string;
}

const buildSource = (input: SourceInput): ScriptSource => {
  const providerName = input.sourceIdentity?.providerName ?? input.providerId;
  const base = {
    providerId: input.providerId,
    providerName,
    revision: input.revision,
  };
  const identity = input.sourceIdentity ?? { kind: "manual" as const };
  switch (identity.kind) {
    case "manual":
      return {
        ...base,
        kind: "manual",
        text: input.text,
        profiles: readSourceProfiles(input.text).profiles,
      };
    case "identity-center": {
      const parsed: unknown = safeJsonParse(input.text);
      return {
        ...base,
        kind: "identity-center",
        identity: { startUrl: identity.startUrl, region: identity.region },
        assignments: validateIdentityCenterAssignments(parsed)
          ? parsed.accounts.map((account) => ({
              accountId: account.accountId,
              accountName: account.accountName,
              emailAddress: account.emailAddress,
              roles: [...account.roles],
            }))
          : [],
      };
    }
    case "project": {
      const parsed: unknown = safeJsonParse(input.text);
      return {
        ...base,
        kind: "project",
        projects: validateProjectListing(parsed)
          ? parsed.projects.map((project) => ({
              accountId: project.accountId,
              accountName: project.accountName,
              roleArn: project.roleArn,
              idcInstanceArn: project.idcInstanceArn,
            }))
          : [],
      };
    }
    case "s3":
      return {
        ...base,
        kind: "s3",
        identity: {
          region: identity.region,
          bucket: identity.bucket,
          key: identity.key,
        },
        text: input.text,
        profiles: readSourceProfiles(input.text).profiles,
      };
    case "loopback":
      return {
        ...base,
        kind: "loopback",
        identity: { endpoint: identity.endpoint },
        text: input.text,
        profiles: readSourceProfiles(input.text).profiles,
      };
  }
};

const withTags = (
  source: ScriptSource,
  tags: readonly string[] | undefined,
): ScriptSource =>
  tags === undefined || tags.length === 0 || source.kind === "manual"
    ? source
    : { ...source, tags: [...tags] };

export const sourceFor = (
  input: SourceInput & { tags?: readonly string[] },
): ScriptSource => withTags(buildSource(input), input.tags);

const withExpectations = (
  rawIni: string,
  expectationFailures: string[] | null | undefined,
): ProviderSourceScriptResult =>
  expectationFailures === null || expectationFailures === undefined
    ? { ok: true, rawIni }
    : { ok: true, rawIni, expectationFailures };

const safeJsonParse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const sourceRefOf = (source: ScriptSource): string =>
  `${source.providerId}:${source.kind}`;

const candidateRefKey = (
  providerId: string,
  identity: ProviderSourceIdentity | undefined,
): string => `${providerId}:${identity?.kind ?? "manual"}`;

const tagsByRef = (
  refs: readonly ProviderSourceRef[],
): Map<string, readonly string[] | undefined> =>
  new Map(refs.map((ref) => [providerSourceRefKey(ref), ref.tags]));

export class CachedSourceScript implements ProviderSourceScriptGateway {
  private readonly inFlight = new Map<
    string,
    Promise<ProviderSourceScriptResult>
  >();

  constructor(
    private readonly runner: ScriptRunner,
    private readonly repository: ScriptCacheRepository,
    private readonly inputs: ScriptInputs,
    private readonly diagnostics?: ProviderDiagnosticsSink,
    private readonly now: () => number = Date.now,
  ) {}

  async run(
    candidates: readonly ConfigCandidate[],
  ): Promise<ProviderSourceScriptResult> {
    const tags = tagsByRef(await this.inputs.providerSources());
    const fetched: ScriptSource[] = [];
    for (const candidate of candidates) {
      const sourceRevision = scriptSourceRevisionOf(candidate);
      const source = sourceFor({
        providerId: candidate.providerId,
        sourceIdentity: candidate.sourceIdentity,
        revision: sourceRevision,
        text: candidate.sourceText,
        tags: tags.get(
          candidateRefKey(candidate.providerId, candidate.sourceIdentity),
        ),
      });
      const stored: StoredScriptSource = {
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: source.providerId,
        providerName: source.providerName,
        identity: candidate.sourceIdentity ?? { kind: "manual" },
        sourceRevision,
        sourceText: candidate.sourceText,
        fetchedAt: candidate.fetchedAt,
      };
      try {
        await this.repository.writeSource(stored);
      } catch {
        await this.record(
          candidate.providerId,
          "error",
          "SCRIPT_SOURCE_STORE_FAILED",
          { bytes: utf8Size(candidate.sourceText) },
        );
      }
      fetched.push(source);
    }
    return this.resolveSources(await this.collect(fetched));
  }

  async compose(
    candidates: readonly ConfigCandidate[],
  ): Promise<ProviderSourceScriptResult> {
    for (const candidate of candidates) await this.store(candidate);
    const sources = await this.contributors();
    if (sources.length === 0)
      return { ok: false, code: "SCRIPT_SOURCE_MISSING" };
    return this.resolveSources(sources);
  }

  async contributors(): Promise<ScriptSource[]> {
    const refs = await this.inputs.providerSources();
    const stored = await this.repository.readSources(refs);
    const byRef = new Map(
      stored.map((entry) => [
        `${entry.providerId}:${entry.identity.kind}`,
        entry,
      ]),
    );
    const sources: ScriptSource[] = [];
    const manual = (await this.inputs.manualIni?.()) ?? null;
    if (manual !== null && manual.trim().length > 0) {
      sources.push(
        sourceFor({
          providerId: MANUAL_SOURCE_ID,
          revision: await sha256Hex(manual),
          text: manual,
        }),
      );
    }
    for (const ref of refs) {
      const entry = byRef.get(providerSourceRefKey(ref));
      if (!entry) {
        continue;
      }
      sources.push(
        sourceFor({
          providerId: entry.providerId,
          sourceIdentity: entry.identity,
          revision: entry.sourceRevision,
          text: entry.sourceText,
          tags: ref.tags,
        }),
      );
    }
    return sources;
  }

  private async store(candidate: ConfigCandidate): Promise<void> {
    const sourceText = candidate.sourceText;
    const source = sourceFor({
      providerId: candidate.providerId,
      sourceIdentity: candidate.sourceIdentity,
      revision: scriptSourceRevisionOf(candidate),
      text: sourceText,
    });
    try {
      await this.repository.writeSource({
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: source.providerId,
        providerName: source.providerName,
        identity: candidate.sourceIdentity ?? { kind: "manual" },
        sourceRevision: scriptSourceRevisionOf(candidate),
        sourceText,
        fetchedAt: candidate.fetchedAt,
      });
    } catch {
      await this.record(
        candidate.providerId,
        "error",
        "SCRIPT_SOURCE_STORE_FAILED",
        { bytes: utf8Size(sourceText) },
      );
    }
  }

  private async collect(
    fetched: readonly ScriptSource[] = [],
  ): Promise<ScriptSource[]> {
    const refs = await this.inputs.providerSources();
    const stored = await this.repository.readSources(refs);
    const bySource = new Map<string, ScriptSource>(
      stored.map((entry) => {
        const source = sourceFor({
          providerId: entry.providerId,
          sourceIdentity: entry.identity,
          revision: entry.sourceRevision,
          text: entry.sourceText,
        });
        return [sourceRefOf(source), source];
      }),
    );
    for (const source of fetched) bySource.set(sourceRefOf(source), source);
    return refs
      .map((ref) => {
        const source = bySource.get(providerSourceRefKey(ref));
        return source && withTags(source, ref.tags);
      })
      .filter((entry): entry is ScriptSource => Boolean(entry));
  }

  async forget(providerId: string): Promise<void> {
    await this.repository.removeSource(providerId);
    await this.repository.clearCache();
  }

  async retain(refs: readonly ProviderSourceRef[]): Promise<void> {
    await this.repository.retainSources(refs);
  }

  async resolveSources(
    sources: readonly ScriptSource[],
  ): Promise<ProviderSourceScriptResult> {
    if (sources.length === 0)
      return { ok: false, code: "SCRIPT_SOURCE_MISSING" };
    if (scriptSourcesBytes(sources) > MAX_SCRIPT_INPUT_BYTES)
      return { ok: false, code: "SCRIPT_INPUT_OVERSIZED" };
    return this.resolve(sources);
  }

  async resolveStored(): Promise<ProviderSourceScriptResult> {
    return this.resolveSources(await this.collect());
  }

  async status(): Promise<ScriptCacheStatus> {
    return readScriptCacheStatus(
      this.repository,
      await this.inputs.providerSources(),
    );
  }

  private async resolve(
    sources: readonly ScriptSource[],
  ): Promise<ProviderSourceScriptResult> {
    const [scriptSha256, sourcesRevision] = await Promise.all([
      this.inputs.scriptSha256(),
      scriptInputsRevision({
        product: __ARW_PRODUCT_REVISION__,
        sources,
      }),
    ]);
    const tag = { providerId: sources[0]?.providerId ?? "", sourcesRevision };
    const key = `${tag.providerId}\u0000${sourcesRevision}\u0000${scriptSha256 ?? ""}`;
    const running = this.inFlight.get(key);
    if (running) return running;
    const pending = this.resolveUncached(sources, tag, scriptSha256)
      .then(async (result) => {
        await this.reportExpectations(tag.providerId, result);
        return result;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });
    this.inFlight.set(key, pending);
    return pending;
  }

  private async resolveUncached(
    sources: readonly ScriptSource[],
    tag: { providerId: string; sourcesRevision: string },
    scriptSha256: string | null,
  ): Promise<ProviderSourceScriptResult> {
    const cached = await this.repository.readCache();
    if (
      scriptSha256 !== null &&
      scriptCacheHit(cached, {
        providerId: tag.providerId,
        sourcesRevision: tag.sourcesRevision,
        scriptSha256,
      }) &&
      cached.staleSince === null
    ) {
      await this.record(tag.providerId, "info", "SCRIPT_CACHE_HIT", {
        bytes: utf8Size(cached.rawIni),
      });
      return withExpectations(cached.rawIni, cached.expectationFailures);
    }
    const result = await this.runner.run({ sources: [...sources] });
    if (result.ok) {
      if (scriptSha256 !== null)
        await this.write({
          schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
          providerId: tag.providerId,
          sourcesRevision: tag.sourcesRevision,
          scriptSha256,
          rawIni: result.rawIni,
          expectationFailures: result.expectationFailures ?? null,
          runAt: this.now(),
          staleSince: null,
          lastFailureCode: null,
        });
      await this.record(tag.providerId, "info", "SCRIPT_CACHE_REFRESHED", {
        bytes: utf8Size(result.rawIni),
      });
      return result;
    }
    if (!cached) {
      await this.record(tag.providerId, "error", "SCRIPT_FAILED", {
        code: result.code,
      });
      return result;
    }
    await this.write({
      ...cached,
      staleSince: cached.staleSince ?? this.now(),
      lastFailureCode: result.code,
    });
    await this.record(tag.providerId, "error", "SCRIPT_CACHE_STALE", {
      code: result.code,
    });
    return withExpectations(cached.rawIni, cached.expectationFailures);
  }

  private async reportExpectations(
    providerId: string,
    result: ProviderSourceScriptResult,
  ): Promise<void> {
    if (!result.ok || result.expectationFailures === undefined) return;
    const failures = result.expectationFailures;
    await this.diagnostics
      ?.append(
        failures.length === 0
          ? {
              at: this.now(),
              providerId,
              area: "script",
              level: "info",
              code: "SCRIPT_EXPECTATIONS_MET",
            }
          : {
              at: this.now(),
              providerId,
              area: "script",
              level: "warn",
              code: "SCRIPT_EXPECTATION_FAILED",
              detail: failures.join("; "),
            },
      )
      .catch(() => undefined);
  }

  private async write(value: CachedScriptResult): Promise<void> {
    try {
      await this.repository.writeCache(value);
    } catch {
      return;
    }
  }

  private async record(
    providerId: string,
    level: "info" | "error",
    code: string,
    detail: { bytes?: number; code?: string },
  ): Promise<void> {
    await this.diagnostics
      ?.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "fetch",
          level,
          code,
          detail,
        }),
      )
      .catch(() => undefined);
  }
}
