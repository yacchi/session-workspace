import type {
  ActivationResult,
  ConfigurationService,
} from "./configuration-service";
import {
  candidateDigestMatches,
  emptyProviderBootstrapSettings,
  sanitizeProviderFailureCode,
  validateConfigCandidate,
  validateProviderAuthRuntime,
  type ConfigCandidate,
  type ConfigurationProvider,
  type ProviderAuthRuntime,
} from "../domain/configuration-provider";
import type { ProviderSourceRef } from "../domain/provider-integration";
import type { ScriptSource } from "../domain/script";
import type { ProviderBootstrapRepository } from "../infrastructure/provider-bootstrap-repository";
import type { ProviderAuthRuntimeStore } from "../infrastructure/provider-auth-runtime-repository";
import type {
  ProviderActionType,
  TrustedProviderExtensionAction,
} from "../shared/provider-messages";

export type ProviderOperation = "connect" | "fetch" | "disconnect" | "cancel";
export type ProviderCoordinatorStatus =
  | {
      schemaVersion: 1;
      phase: "idle";
      providerId: null;
      operation: null;
      candidate: null;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "loading";
      providerId: string;
      operation: ProviderOperation;
      candidate: null;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "success";
      providerId: string;
      operation: "connect" | "fetch" | "disconnect";
      candidate: PublicCandidateMetadata | null;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "empty" | "cancelled";
      providerId: string;
      operation: "fetch" | "cancel";
      candidate: null;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "failure";
      providerId: string;
      operation: "connect" | "fetch" | "disconnect";
      candidate: null;
      failureCode: string;
    };

export interface PublicCandidateMetadata {
  schemaVersion: 1;
  providerId: string;
  candidateId: string;
  digestSha256: string;
  providerRevision: string | null;
  fetchedAt: number;
}

const plainStatus = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const exactStatusKeys = (
  value: Record<string, unknown>,
  keys: readonly string[],
): boolean =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => key in value);
const validStatusProviderId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(value);
const validPublicCandidate = (
  value: unknown,
): value is PublicCandidateMetadata =>
  plainStatus(value) &&
  exactStatusKeys(value, [
    "schemaVersion",
    "providerId",
    "candidateId",
    "digestSha256",
    "providerRevision",
    "fetchedAt",
  ]) &&
  value.schemaVersion === 1 &&
  validStatusProviderId(value.providerId) &&
  typeof value.candidateId === "string" &&
  /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/.test(value.candidateId) &&
  typeof value.digestSha256 === "string" &&
  /^[a-f0-9]{64}$/.test(value.digestSha256) &&
  (value.providerRevision === null ||
    (typeof value.providerRevision === "string" &&
      value.providerRevision.length > 0 &&
      value.providerRevision.length <= 200)) &&
  Number.isSafeInteger(value.fetchedAt) &&
  (value.fetchedAt as number) > 0;

export const validateProviderCoordinatorStatus = (
  value: unknown,
): value is ProviderCoordinatorStatus => {
  if (
    !plainStatus(value) ||
    !exactStatusKeys(value, [
      "schemaVersion",
      "phase",
      "providerId",
      "operation",
      "candidate",
      "failureCode",
    ]) ||
    value.schemaVersion !== 1
  )
    return false;
  if (value.phase === "idle")
    return (
      value.providerId === null &&
      value.operation === null &&
      value.candidate === null &&
      value.failureCode === null
    );
  if (!validStatusProviderId(value.providerId)) return false;
  if (value.phase === "loading")
    return (
      (value.operation === "connect" ||
        value.operation === "fetch" ||
        value.operation === "disconnect" ||
        value.operation === "cancel") &&
      value.candidate === null &&
      value.failureCode === null
    );
  if (value.phase === "success")
    return (
      (value.operation === "connect" ||
        value.operation === "fetch" ||
        value.operation === "disconnect") &&
      (value.candidate === null || validPublicCandidate(value.candidate)) &&
      value.failureCode === null
    );
  if (value.phase === "empty" || value.phase === "cancelled")
    return (
      value.operation === (value.phase === "empty" ? "fetch" : "cancel") &&
      value.candidate === null &&
      value.failureCode === null
    );
  return (
    value.phase === "failure" &&
    (value.operation === "connect" ||
      value.operation === "fetch" ||
      value.operation === "disconnect") &&
    value.candidate === null &&
    typeof value.failureCode === "string" &&
    /^[A-Z][A-Z0-9_]{0,99}$/.test(value.failureCode)
  );
};

export type ProviderSourceScriptResult =
  | { ok: true; rawIni: string; expectationFailures?: string[] }
  | { ok: false; code: string };

export interface ProviderSourceScriptGateway {
  compose(
    candidates: readonly ConfigCandidate[],
  ): Promise<ProviderSourceScriptResult>;
  resolveStored?(): Promise<ProviderSourceScriptResult>;
  forget?(providerId: string): Promise<void>;
  retain?(refs: readonly ProviderSourceRef[]): Promise<void>;
  contributors?(): Promise<ScriptSource[]>;
}

export type ProviderCoordinatorResult =
  | { ok: true; status: ProviderCoordinatorStatus }
  | {
      ok: false;
      status: ProviderCoordinatorStatus;
      activation: ActivationResult | null;
    };

const actionTypeFor = (operation: ProviderOperation): ProviderActionType => {
  switch (operation) {
    case "connect":
      return "CONNECT_CONFIGURATION_PROVIDER";
    case "fetch":
      return "FETCH_CONFIGURATION_PROVIDER";
    case "disconnect":
      return "DISCONNECT_CONFIGURATION_PROVIDER";
    case "cancel":
      return "CANCEL_CONFIGURATION_PROVIDER";
  }
};

const publicCandidate = (
  candidate: ConfigCandidate,
): PublicCandidateMetadata => ({
  schemaVersion: 1,
  providerId: candidate.providerId,
  candidateId: candidate.candidateId,
  digestSha256: candidate.digestSha256,
  providerRevision: candidate.providerRevision,
  fetchedAt: candidate.fetchedAt,
});

const idle = (): ProviderCoordinatorStatus => ({
  schemaVersion: 1,
  phase: "idle",
  providerId: null,
  operation: null,
  candidate: null,
  failureCode: null,
});

export class ConfigurationProviderCoordinator {
  private statusValue: ProviderCoordinatorStatus = idle();
  private operationEpoch = 0;
  private mutationTail: Promise<void> = Promise.resolve();
  private readonly providers: Map<string, ConfigurationProvider>;

  constructor(
    providers: ReadonlyArray<ConfigurationProvider>,
    private readonly configuration: ConfigurationService,
    private readonly bootstrap: ProviderBootstrapRepository,
    private readonly authRuntime: ProviderAuthRuntimeStore,
    private readonly now: () => number = Date.now,
    private readonly onActivated?: () => void,
    private readonly sourceScript?: ProviderSourceScriptGateway,
  ) {
    this.providers = new Map(
      providers.map((provider) => [provider.providerId, provider]),
    );
  }

  status(): ProviderCoordinatorStatus {
    return structuredClone(this.statusValue);
  }

  connect(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    return this.serialize(() => this.connectMutation(action));
  }

  private async connectMutation(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const provider = this.providerFor(action, "connect");
    if (!provider) return this.invalidAction(action, "connect");
    const epoch = ++this.operationEpoch;
    this.loading(provider.providerId, "connect");
    try {
      const result = await provider.connect();
      if (epoch !== this.operationEpoch)
        return this.cancelled(provider.providerId);
      if (result.kind === "connected") {
        if (
          result.authRuntime &&
          (!validateProviderAuthRuntime(result.authRuntime) ||
            result.authRuntime.providerId !== provider.providerId ||
            result.authRuntime.expiresAt <= this.now())
        ) {
          await this.authRuntime.clear(provider.providerId);
          return this.failure(provider.providerId, "connect", "AUTH_FAILED");
        }
        if (result.authRuntime)
          await this.authRuntime
            .for(provider.providerId)
            .write(result.authRuntime);
        else await this.authRuntime.clear(provider.providerId);
        await this.bootstrap.write({
          schemaVersion: 1,
          selectedProviderId: provider.providerId,
        });
        return this.success(provider.providerId, "connect", null);
      }
      if (result.kind === "cancelled")
        return this.cancelled(provider.providerId);
      return this.failure(
        provider.providerId,
        "connect",
        result.kind === "auth-failed"
          ? "AUTH_FAILED"
          : sanitizeProviderFailureCode(result.code),
      );
    } catch {
      return this.failure(provider.providerId, "connect", "PROVIDER_FAILED");
    }
  }

  fetchAndActivate(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    return this.serialize(() => this.fetchAndActivateMutation(action));
  }

  private async fetchAndActivateMutation(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const provider = this.providerFor(action, "fetch");
    if (!provider) return this.invalidAction(action, "fetch");
    const epoch = ++this.operationEpoch;
    this.loading(provider.providerId, "fetch");
    let auth: ProviderAuthRuntime | null;
    try {
      auth = await this.authRuntime.for(provider.providerId).read();
    } catch {
      return this.failure(provider.providerId, "fetch", "AUTH_UNREADABLE");
    }
    if (
      auth &&
      (auth.providerId !== provider.providerId || auth.expiresAt <= this.now())
    ) {
      await this.authRuntime.clear(provider.providerId);
      auth = null;
    }
    try {
      const result = await provider.fetchCandidate(auth);
      if (epoch !== this.operationEpoch)
        return this.cancelled(provider.providerId);
      if (result.kind === "empty") return this.empty(provider.providerId);
      if (result.kind === "cancelled") {
        await this.authRuntime.clear(provider.providerId);
        return this.cancelled(provider.providerId);
      }
      if (result.kind === "auth-failed") {
        await this.authRuntime.clear(provider.providerId);
        return this.failure(provider.providerId, "fetch", "AUTH_FAILED");
      }
      if (result.kind === "failed")
        return this.failure(
          provider.providerId,
          "fetch",
          sanitizeProviderFailureCode(result.code),
        );
      const candidates =
        result.kind === "candidate" ? [result.candidate] : result.candidates;
      for (const candidate of candidates)
        if (
          !validateConfigCandidate(candidate) ||
          candidate.providerId !== provider.providerId ||
          !(await candidateDigestMatches(candidate))
        )
          return this.failure(
            provider.providerId,
            "fetch",
            "CANDIDATE_INVALID",
          );
      if (epoch !== this.operationEpoch)
        return this.cancelled(provider.providerId);
      if (!this.sourceScript)
        return this.failure(provider.providerId, "fetch", "SCRIPT_REQUIRED");
      const composed = await this.sourceScript.compose(candidates);
      if (!composed.ok)
        return this.failure(
          provider.providerId,
          "fetch",
          sanitizeProviderFailureCode(composed.code),
        );
      const rawIni = composed.rawIni;
      if (epoch !== this.operationEpoch)
        return this.cancelled(provider.providerId);
      const candidate = candidates[0];
      if (candidate === undefined)
        return this.failure(provider.providerId, "fetch", "CANDIDATE_INVALID");
      const activation = await this.configuration.activateProvided(rawIni);
      if (!activation.ok)
        return {
          ...this.failure(provider.providerId, "fetch", "CANDIDATE_INVALID"),
          activation,
        };
      this.onActivated?.();
      if (result.kind === "candidates" && result.failures.length > 0)
        return {
          ...this.failure(
            provider.providerId,
            "fetch",
            sanitizeProviderFailureCode(result.failures[0].code),
          ),
          activation,
        };
      return this.success(
        provider.providerId,
        "fetch",
        publicCandidate(candidate),
      );
    } catch {
      return this.failure(provider.providerId, "fetch", "PROVIDER_FAILED");
    }
  }

  disconnect(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    this.operationEpoch += 1;
    return this.serialize(() => this.disconnectMutation(action));
  }

  private async disconnectMutation(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const provider = this.providerFor(action, "disconnect");
    if (!provider) return this.invalidAction(action, "disconnect");
    this.loading(provider.providerId, "disconnect");
    let auth: ProviderAuthRuntime | null;
    try {
      auth = await this.authRuntime.for(provider.providerId).read();
    } catch {
      auth = null;
    }
    if (
      auth &&
      (auth.providerId !== provider.providerId || auth.expiresAt <= this.now())
    ) {
      await this.authRuntime.clear(provider.providerId);
      auth = null;
    }
    try {
      await provider.disconnect(auth);
      await this.authRuntime.clear(provider.providerId);
      await this.bootstrap.write(emptyProviderBootstrapSettings());
      return this.success(provider.providerId, "disconnect", null);
    } catch {
      await this.authRuntime.clear(provider.providerId);
      await this.bootstrap.write(emptyProviderBootstrapSettings());
      return this.failure(provider.providerId, "disconnect", "PROVIDER_FAILED");
    }
  }

  async cancel(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    this.operationEpoch += 1;
    await this.authRuntime.clear(action.payload.providerId);
    const activeProvider = this.providerFor(action, "cancel");
    await activeProvider?.cancel?.();
    return this.serialize(async () => {
      const provider = this.providerFor(action, "cancel");
      if (!provider) return this.invalidAction(action, "fetch");
      return this.cancelled(provider.providerId);
    });
  }

  private providerFor(
    action: TrustedProviderExtensionAction,
    operation: ProviderOperation,
  ): ConfigurationProvider | null {
    if (action.type !== actionTypeFor(operation)) return null;
    return this.providers.get(action.payload.providerId) ?? null;
  }

  private loading(providerId: string, operation: ProviderOperation): void {
    this.statusValue = {
      schemaVersion: 1,
      phase: "loading",
      providerId,
      operation,
      candidate: null,
      failureCode: null,
    };
  }

  private success(
    providerId: string,
    operation: "connect" | "fetch" | "disconnect",
    candidate: PublicCandidateMetadata | null,
  ): ProviderCoordinatorResult {
    this.statusValue = {
      schemaVersion: 1,
      phase: "success",
      providerId,
      operation,
      candidate,
      failureCode: null,
    };
    return { ok: true, status: this.status() };
  }

  private empty(providerId: string): ProviderCoordinatorResult {
    this.statusValue = {
      schemaVersion: 1,
      phase: "empty",
      providerId,
      operation: "fetch",
      candidate: null,
      failureCode: null,
    };
    return { ok: true, status: this.status() };
  }

  private cancelled(providerId: string): ProviderCoordinatorResult {
    this.statusValue = {
      schemaVersion: 1,
      phase: "cancelled",
      providerId,
      operation: "cancel",
      candidate: null,
      failureCode: null,
    };
    return { ok: true, status: this.status() };
  }

  private failure(
    providerId: string,
    operation: "connect" | "fetch" | "disconnect",
    failureCode: string,
  ): Extract<ProviderCoordinatorResult, { ok: false }> {
    this.statusValue = {
      schemaVersion: 1,
      phase: "failure",
      providerId,
      operation,
      candidate: null,
      failureCode,
    };
    return { ok: false, status: this.status(), activation: null };
  }

  private invalidAction(
    action: TrustedProviderExtensionAction,
    operation: "connect" | "fetch" | "disconnect",
  ): ProviderCoordinatorResult {
    return this.failure(
      action.payload.providerId,
      operation,
      "ACTION_REJECTED",
    );
  }

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const mutation = this.mutationTail.then(operation, operation);
    this.mutationTail = mutation.then(
      () => undefined,
      () => undefined,
    );
    return mutation;
  }
}
