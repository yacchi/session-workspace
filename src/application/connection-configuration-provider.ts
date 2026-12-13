import type {
  ConfigCandidate,
  ConfigurationProvider,
  ProviderAuthEnvelope,
  ProviderConnectResult,
  ProviderFetchResult,
  ProviderSourceFailure,
} from "../domain/configuration-provider";
import type { ProviderSourceKind } from "../domain/provider-integration";

export interface ProviderSourceFetcher {
  readonly sourceKind: ProviderSourceKind;
  fetch(authRuntime: ProviderAuthEnvelope | null): Promise<ProviderFetchResult>;
}

export interface ProviderConnectionAuthorization {
  connect(): Promise<ProviderConnectResult>;
  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void>;
  cancel?(): Promise<void>;
}

export type ProviderSourceFailureSink = (
  sourceKind: ProviderSourceKind,
  code: string,
) => void;

export class ConnectionConfigurationProvider implements ConfigurationProvider {
  constructor(
    readonly providerId: string,
    private readonly providerName: string,
    private readonly sources: readonly ProviderSourceFetcher[],
    private readonly authorization: ProviderConnectionAuthorization,
    private readonly onSourceFailure?: ProviderSourceFailureSink,
  ) {}

  connect(): Promise<ProviderConnectResult> {
    return this.authorization.connect();
  }

  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void> {
    return this.authorization.disconnect(authRuntime);
  }

  async cancel(): Promise<void> {
    await this.authorization.cancel?.();
  }

  async fetchCandidate(
    authRuntime: ProviderAuthEnvelope | null,
  ): Promise<ProviderFetchResult> {
    const candidates: ConfigCandidate[] = [];
    const failures: ProviderSourceFailure[] = [];
    let cancelled = false;
    let authFailed = false;
    for (const source of this.sources) {
      let result: ProviderFetchResult;
      try {
        result = await source.fetch(authRuntime);
      } catch {
        result = { kind: "failed", code: "PROVIDER_FAILED" };
      }
      if (result.kind === "candidate") {
        candidates.push(this.stamp(result.candidate, source.sourceKind));
        continue;
      }
      if (result.kind === "candidates") {
        for (const candidate of result.candidates)
          candidates.push(this.stamp(candidate, source.sourceKind));
        for (const failure of result.failures) this.record(failure);
        failures.push(...result.failures);
        continue;
      }
      if (result.kind === "empty") continue;
      if (result.kind === "cancelled") cancelled = true;
      if (result.kind === "auth-failed") authFailed = true;
      const failure: ProviderSourceFailure = {
        sourceKind: source.sourceKind,
        code:
          result.kind === "cancelled"
            ? "CANCELLED"
            : result.kind === "auth-failed"
              ? "AUTH_FAILED"
              : result.code,
      };
      this.record(failure);
      failures.push(failure);
    }
    if (candidates.length > 0)
      return { kind: "candidates", candidates, failures };
    if (cancelled) return { kind: "cancelled" };
    if (authFailed) return { kind: "auth-failed" };
    const failed = failures[0];
    return failed === undefined
      ? { kind: "empty" }
      : { kind: "failed", code: failed.code };
  }

  private record(failure: ProviderSourceFailure): void {
    this.onSourceFailure?.(
      failure.sourceKind as ProviderSourceKind,
      failure.code,
    );
  }

  private stamp(
    candidate: ConfigCandidate,
    sourceKind: ProviderSourceKind,
  ): ConfigCandidate {
    return {
      ...candidate,
      candidateId: `${sourceKind}.${candidate.candidateId}`.slice(0, 100),
      sourceIdentity: candidate.sourceIdentity
        ? { ...candidate.sourceIdentity, providerName: this.providerName }
        : undefined,
    };
  }
}
