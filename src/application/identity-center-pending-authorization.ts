import {
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  type IdentityCenterCallback,
} from "../domain/identity-center-authorization";
import {
  createPkceMaterial,
  identityCenterAuthorizeUrl,
  PKCE_VALUE_PATTERN,
  type PkceMaterial,
} from "../domain/identity-center-pkce";
import type {
  IdentityCenterAuthorizationStore,
  PendingIdentityCenterAuthorization,
} from "../infrastructure/identity-center-authorization-store";

export const IDENTITY_CENTER_CALLBACK_HEARTBEAT_MS = 10_000;

export interface PendingAuthorizationStart {
  providerId: string;
  region: string;
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export type PendingAuthorizationOutcome =
  | { kind: "code"; code: string; pending: PendingIdentityCenterAuthorization }
  | { kind: "denied"; error: string }
  | { kind: "expired" }
  | { kind: "abandoned" };

export type PendingAuthorizationBegin =
  | {
      ok: true;
      authorizeUrl: string;
      deadline: number;
      outcome: Promise<PendingAuthorizationOutcome>;
    }
  | { ok: false; code: "RUNTIME_INVALID" };

export type CallbackDelivery =
  | { kind: "live"; providerId: string }
  | {
      kind: "cold";
      pending: PendingIdentityCenterAuthorization;
      callback: IdentityCenterCallback;
    }
  | { kind: "rejected" };

export interface IdentityCenterPendingAuthorizationPort {
  begin(start: PendingAuthorizationStart): Promise<PendingAuthorizationBegin>;
  abandon(providerId: string): Promise<void>;
  deliver(callback: IdentityCenterCallback): Promise<CallbackDelivery>;
  sweep(): Promise<void>;
}

type Wait = {
  pending: PendingIdentityCenterAuthorization;
  resolve: (outcome: PendingAuthorizationOutcome) => void;
  taken: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isCallback = (value: unknown): value is IdentityCenterCallback => {
  if (!isRecord(value)) {
    return false;
  }
  if (
    typeof value.state !== "string" ||
    !PKCE_VALUE_PATTERN.test(value.state)
  ) {
    return false;
  }
  const hasCode =
    "code" in value && typeof value.code === "string" && value.code.length > 0;
  const hasError =
    "error" in value &&
    typeof value.error === "string" &&
    value.error.length > 0;
  return hasCode || hasError;
};

const defaultSleep = (milliseconds: number): Promise<void> =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });

export class IdentityCenterPendingAuthorizations
  implements IdentityCenterPendingAuthorizationPort
{
  private readonly waits = new Map<string, Wait>();
  private tail: Promise<unknown> = Promise.resolve();

  private readonly pkce: () => Promise<PkceMaterial>;
  private readonly now: () => number;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly heartbeatMs: number;

  constructor(
    private readonly store: Pick<
      IdentityCenterAuthorizationStore,
      | "writePending"
      | "readPending"
      | "findPendingByState"
      | "listPending"
      | "clearPending"
    >,
    pkce: () => Promise<PkceMaterial> = () => createPkceMaterial(),
    now: () => number = Date.now,
    sleep: (milliseconds: number) => Promise<void> = defaultSleep,
    heartbeatMs: number = IDENTITY_CENTER_CALLBACK_HEARTBEAT_MS,
  ) {
    this.pkce = pkce;
    this.now = now;
    this.sleep = sleep;
    this.heartbeatMs = heartbeatMs;
  }

  async begin(
    start: PendingAuthorizationStart,
  ): Promise<PendingAuthorizationBegin> {
    try {
      const previous = this.waits.get(start.providerId);
      if (previous !== undefined && this.take(previous)) {
        previous.resolve({ kind: "abandoned" });
      }

      const material = await this.pkce();
      const expiresAt = this.now() + IDENTITY_CENTER_AUTHORIZATION_TTL_MS;
      const authorizeUrl = identityCenterAuthorizeUrl({
        region: start.region,
        clientId: start.clientId,
        redirectUri: start.redirectUri,
        state: material.state,
        codeChallenge: material.codeChallenge,
      });
      const pending: PendingIdentityCenterAuthorization = {
        schemaVersion: 1,
        providerId: start.providerId,
        state: material.state,
        codeVerifier: material.codeVerifier,
        region: start.region,
        issuerUrl: start.issuerUrl,
        clientId: start.clientId,
        clientSecret: start.clientSecret,
        redirectUri: start.redirectUri,
        expiresAt,
      };
      await this.store.writePending(pending);

      let resolveOutcome: (outcome: PendingAuthorizationOutcome) => void = () =>
        undefined;
      const outcome = new Promise<PendingAuthorizationOutcome>((resolve) => {
        resolveOutcome = resolve;
      });
      const wait: Wait = {
        pending,
        resolve: resolveOutcome,
        taken: false,
      };
      this.waits.set(start.providerId, wait);
      void this.watch(wait);
      return { ok: true, authorizeUrl, deadline: expiresAt, outcome };
    } catch {
      await this.clearPendingQuietly(start.providerId);
      return { ok: false, code: "RUNTIME_INVALID" };
    }
  }

  async abandon(providerId: string): Promise<void> {
    const wait = this.waits.get(providerId);
    const taken = wait !== undefined && this.take(wait);
    await this.clearPendingQuietly(providerId);
    if (taken && wait !== undefined) {
      wait.resolve({ kind: "abandoned" });
    }
  }

  private async clearPendingQuietly(providerId: string): Promise<void> {
    try {
      await this.store.clearPending(providerId);
    } catch {
      return;
    }
  }

  deliver(callback: IdentityCenterCallback): Promise<CallbackDelivery> {
    const run = this.tail.then(() => this.deliverOne(callback));
    this.tail = run.catch(() => undefined);
    return run;
  }

  async sweep(): Promise<void> {
    let pendingRecords: PendingIdentityCenterAuthorization[];
    try {
      pendingRecords = await this.store.listPending();
    } catch {
      return;
    }
    for (const pending of pendingRecords) {
      try {
        if (pending.expiresAt > this.now()) {
          continue;
        }
        const wait = this.waits.get(pending.providerId);
        if (wait !== undefined && wait.pending.state === pending.state) {
          if (this.take(wait)) {
            wait.resolve({ kind: "expired" });
          }
        }
        await this.store.clearPending(pending.providerId);
      } catch {
        continue;
      }
    }
  }

  private take(wait: Wait): boolean {
    if (wait.taken) {
      return false;
    }
    wait.taken = true;
    if (this.waits.get(wait.pending.providerId) === wait) {
      this.waits.delete(wait.pending.providerId);
    }
    return true;
  }

  private waitForState(state: string): Wait | undefined {
    for (const wait of this.waits.values()) {
      if (wait.pending.state === state) {
        return wait;
      }
    }
    return undefined;
  }

  private async watch(wait: Wait): Promise<void> {
    try {
      while (true) {
        await this.sleep(this.heartbeatMs);
        if (wait.taken) {
          return;
        }
        const record = await this.store.readPending(wait.pending.providerId);
        if (wait.taken) {
          return;
        }
        if (record === null || record.state !== wait.pending.state) {
          if (this.take(wait)) {
            wait.resolve({ kind: "abandoned" });
          }
          return;
        }
        if (record.expiresAt <= this.now()) {
          if (this.take(wait)) {
            await this.clearPendingQuietly(wait.pending.providerId);
            wait.resolve({ kind: "expired" });
          }
          return;
        }
      }
    } catch {
      if (this.take(wait)) {
        await this.clearPendingQuietly(wait.pending.providerId);
        wait.resolve({ kind: "abandoned" });
      }
    }
  }

  private async deliverOne(
    callback: IdentityCenterCallback,
  ): Promise<CallbackDelivery> {
    try {
      if (!isCallback(callback)) {
        return { kind: "rejected" };
      }

      const wait = this.waitForState(callback.state);
      if (wait !== undefined) {
        if (wait.pending.expiresAt <= this.now()) {
          return { kind: "rejected" };
        }
        if (!this.take(wait)) {
          return { kind: "rejected" };
        }
        await this.store.clearPending(wait.pending.providerId);
        if ("code" in callback && typeof callback.code === "string") {
          wait.resolve({
            kind: "code",
            code: callback.code,
            pending: wait.pending,
          });
        } else if ("error" in callback && typeof callback.error === "string") {
          wait.resolve({ kind: "denied", error: callback.error });
        } else {
          return { kind: "rejected" };
        }
        return { kind: "live", providerId: wait.pending.providerId };
      }

      const pending = await this.store.findPendingByState(callback.state);
      if (pending === null || pending.expiresAt <= this.now()) {
        return { kind: "rejected" };
      }
      await this.store.clearPending(pending.providerId);
      return { kind: "cold", pending, callback };
    } catch {
      return { kind: "rejected" };
    }
  }
}
