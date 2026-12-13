import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  validateIdentityCenterRegion,
  validateIdentityCenterStartUrl,
} from "../domain/identity-center-authorization";
import { PKCE_VALUE_PATTERN } from "../domain/identity-center-pkce";
import {
  attemptArea,
  attemptCall,
  type AreaResult,
  type LocalOnlyArea,
} from "./storage-areas";

export const IDENTITY_CENTER_CLIENTS_KEY =
  "configuration.provider.identityCenter.clients";
export const IDENTITY_CENTER_PENDING_KEY =
  "configuration.provider.identityCenter.pending";
export const IDENTITY_CENTER_APPROVAL_WINDOW_KEY =
  "configuration.provider.identityCenter.approvalWindow";

export interface IdentityCenterClientRecord {
  schemaVersion: 1;
  region: string;
  issuerUrl: string;
  redirectUri: string;
  clientId: string;
  clientSecret: string;
  clientSecretExpiresAt: number;
}

export interface PendingIdentityCenterAuthorization {
  schemaVersion: 1;
  providerId: string;
  state: string;
  codeVerifier: string;
  region: string;
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  expiresAt: number;
}

interface ApprovalWindowRecord {
  schemaVersion: 1;
  windowId: number;
}

const CLIENT_KEYS = keysOf<IdentityCenterClientRecord>({
  schemaVersion: "required",
  region: "required",
  issuerUrl: "required",
  redirectUri: "required",
  clientId: "required",
  clientSecret: "required",
  clientSecretExpiresAt: "required",
});
const PENDING_KEYS = keysOf<PendingIdentityCenterAuthorization>({
  schemaVersion: "required",
  providerId: "required",
  state: "required",
  codeVerifier: "required",
  region: "required",
  issuerUrl: "required",
  clientId: "required",
  clientSecret: "required",
  redirectUri: "required",
  expiresAt: "required",
});
const APPROVAL_WINDOW_KEYS = keysOf<ApprovalWindowRecord>({
  schemaVersion: "required",
  windowId: "required",
});
const STORAGE_ERROR = "Identity Center authorization storage failed";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const boundedText = (value: unknown, maximum: number): value is string =>
  typeof value === "string" &&
  value.length >= 1 &&
  value.length <= maximum &&
  value.trim() === value &&
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });

const safeEpoch = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

export const validateIdentityCenterClientRecord = (
  value: unknown,
): value is IdentityCenterClientRecord =>
  isRecord(value) &&
  hasExactKeys(value, CLIENT_KEYS) &&
  value.schemaVersion === 1 &&
  validateIdentityCenterRegion(value.region) &&
  validateIdentityCenterStartUrl(value.issuerUrl) &&
  boundedText(value.redirectUri, 2048) &&
  boundedText(value.clientId, 1024) &&
  boundedText(value.clientSecret, 16_384) &&
  safeEpoch(value.clientSecretExpiresAt);

export const validatePendingIdentityCenterAuthorization = (
  value: unknown,
): value is PendingIdentityCenterAuthorization =>
  isRecord(value) &&
  hasExactKeys(value, PENDING_KEYS) &&
  value.schemaVersion === 1 &&
  boundedText(value.providerId, 256) &&
  typeof value.state === "string" &&
  PKCE_VALUE_PATTERN.test(value.state) &&
  typeof value.codeVerifier === "string" &&
  PKCE_VALUE_PATTERN.test(value.codeVerifier) &&
  validateIdentityCenterRegion(value.region) &&
  validateIdentityCenterStartUrl(value.issuerUrl) &&
  boundedText(value.clientId, 1024) &&
  boundedText(value.clientSecret, 16_384) &&
  boundedText(value.redirectUri, 2048) &&
  safeEpoch(value.expiresAt);

export interface IdentityCenterAuthorizationStore {
  readClient(
    region: string,
    issuerUrl: string,
  ): Promise<IdentityCenterClientRecord | null>;
  writeClient(record: IdentityCenterClientRecord): Promise<void>;
  clearClient(region: string, issuerUrl: string): Promise<void>;
  writePending(pending: PendingIdentityCenterAuthorization): Promise<void>;
  readPending(
    providerId: string,
  ): Promise<PendingIdentityCenterAuthorization | null>;
  findPendingByState(
    state: string,
  ): Promise<PendingIdentityCenterAuthorization | null>;
  listPending(): Promise<PendingIdentityCenterAuthorization[]>;
  clearPending(providerId: string): Promise<void>;
  readApprovalWindow(): Promise<number | null>;
  writeApprovalWindow(windowId: number): Promise<void>;
  clearApprovalWindow(): Promise<void>;
}

export interface IdentityCenterAuthorizationAreas {
  local: LocalOnlyArea;
  session: LocalOnlyArea;
}

export class ChromeIdentityCenterAuthorizationStore
  implements IdentityCenterAuthorizationStore
{
  private mutationChain: Promise<void> = Promise.resolve();
  private legacyPurge: Promise<void> | null = null;

  constructor(private readonly areas: IdentityCenterAuthorizationAreas) {}

  async readClient(
    region: string,
    issuerUrl: string,
  ): Promise<IdentityCenterClientRecord | null> {
    await this.purgeLegacyClients();
    const result = await this.readMap(
      this.areas.session,
      IDENTITY_CENTER_CLIENTS_KEY,
      validateIdentityCenterClientRecord,
      (key, value) => key === `${value.region} ${value.issuerUrl}`,
    );
    if (!result.ok) {
      return null;
    }
    const value = result.value[`${region} ${issuerUrl}`];
    return value === undefined ? null : { ...value };
  }

  writeClient(record: IdentityCenterClientRecord): Promise<void> {
    return this.enqueue(async () => {
      await this.purgeLegacyClients();
      if (!validateIdentityCenterClientRecord(record)) {
        throw new Error("Invalid Identity Center client registration");
      }
      const current = await this.readMap(
        this.areas.session,
        IDENTITY_CENTER_CLIENTS_KEY,
        validateIdentityCenterClientRecord,
        (key, value) => key === `${value.region} ${value.issuerUrl}`,
      );
      if (!current.ok) {
        throw new Error(STORAGE_ERROR);
      }
      const key = `${record.region} ${record.issuerUrl}`;
      await this.setValue(this.areas.session, IDENTITY_CENTER_CLIENTS_KEY, {
        ...current.value,
        [key]: { ...record },
      });
    });
  }

  clearClient(region: string, issuerUrl: string): Promise<void> {
    return this.enqueue(async () => {
      const current = await this.readMap(
        this.areas.session,
        IDENTITY_CENTER_CLIENTS_KEY,
        validateIdentityCenterClientRecord,
        (key, value) => key === `${value.region} ${value.issuerUrl}`,
      );
      if (!current.ok) {
        return;
      }
      const key = `${region} ${issuerUrl}`;
      delete current.value[key];
      try {
        if (Object.keys(current.value).length === 0) {
          await this.removeValue(
            this.areas.session,
            IDENTITY_CENTER_CLIENTS_KEY,
          );
        } else {
          await this.setValue(
            this.areas.session,
            IDENTITY_CENTER_CLIENTS_KEY,
            current.value,
          );
        }
      } catch {
        return;
      }
    });
  }

  writePending(pending: PendingIdentityCenterAuthorization): Promise<void> {
    return this.enqueue(async () => {
      if (!validatePendingIdentityCenterAuthorization(pending)) {
        throw new Error("Invalid pending Identity Center authorization");
      }
      const current = await this.readMap(
        this.areas.session,
        IDENTITY_CENTER_PENDING_KEY,
        validatePendingIdentityCenterAuthorization,
        (key, value) => key === value.providerId,
      );
      if (!current.ok) {
        throw new Error(STORAGE_ERROR);
      }
      await this.setValue(this.areas.session, IDENTITY_CENTER_PENDING_KEY, {
        ...current.value,
        [pending.providerId]: { ...pending },
      });
    });
  }

  async readPending(
    providerId: string,
  ): Promise<PendingIdentityCenterAuthorization | null> {
    const result = await this.readMap(
      this.areas.session,
      IDENTITY_CENTER_PENDING_KEY,
      validatePendingIdentityCenterAuthorization,
      (key, value) => key === value.providerId,
    );
    if (!result.ok) {
      return null;
    }
    const value = result.value[providerId];
    return value === undefined ? null : { ...value };
  }

  async findPendingByState(
    state: string,
  ): Promise<PendingIdentityCenterAuthorization | null> {
    const result = await this.readMap(
      this.areas.session,
      IDENTITY_CENTER_PENDING_KEY,
      validatePendingIdentityCenterAuthorization,
      (key, value) => key === value.providerId,
    );
    if (!result.ok) {
      return null;
    }
    for (const pending of Object.values(result.value)) {
      if (pending.state === state) {
        return { ...pending };
      }
    }
    return null;
  }

  async listPending(): Promise<PendingIdentityCenterAuthorization[]> {
    const result = await this.readMap(
      this.areas.session,
      IDENTITY_CENTER_PENDING_KEY,
      validatePendingIdentityCenterAuthorization,
      (key, value) => key === value.providerId,
    );
    return result.ok
      ? Object.values(result.value).map((value) => ({ ...value }))
      : [];
  }

  clearPending(providerId: string): Promise<void> {
    return this.enqueue(async () => {
      const current = await this.readMap(
        this.areas.session,
        IDENTITY_CENTER_PENDING_KEY,
        validatePendingIdentityCenterAuthorization,
        (key, value) => key === value.providerId,
      );
      if (!current.ok) {
        return;
      }
      delete current.value[providerId];
      try {
        if (Object.keys(current.value).length === 0) {
          await this.removeValue(
            this.areas.session,
            IDENTITY_CENTER_PENDING_KEY,
          );
        } else {
          await this.setValue(
            this.areas.session,
            IDENTITY_CENTER_PENDING_KEY,
            current.value,
          );
        }
      } catch {
        return;
      }
    });
  }

  async readApprovalWindow(): Promise<number | null> {
    const result = await this.readValue(
      this.areas.session,
      IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
    );
    if (!result.ok || !isRecord(result.value)) {
      return null;
    }
    if (
      !hasExactKeys(result.value, APPROVAL_WINDOW_KEYS) ||
      result.value.schemaVersion !== 1 ||
      !Number.isSafeInteger(result.value.windowId)
    ) {
      return null;
    }
    return result.value.windowId as number;
  }

  writeApprovalWindow(windowId: number): Promise<void> {
    return this.enqueue(async () => {
      if (!Number.isSafeInteger(windowId)) {
        throw new Error("Invalid approval window id");
      }
      await this.setValue(
        this.areas.session,
        IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
        { schemaVersion: 1, windowId },
      );
    });
  }

  clearApprovalWindow(): Promise<void> {
    return this.enqueue(async () => {
      try {
        await this.removeValue(
          this.areas.session,
          IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
        );
      } catch {
        return;
      }
    });
  }

  private purgeLegacyClients(): Promise<void> {
    this.legacyPurge ??= (async () => {
      try {
        await this.removeValue(this.areas.local, IDENTITY_CENTER_CLIENTS_KEY);
      } catch {
        return;
      }
    })();
    return this.legacyPurge;
  }

  private enqueue(action: () => Promise<void>): Promise<void> {
    const result = this.mutationChain.then(action, action);
    this.mutationChain = result.catch(() => undefined);
    return result;
  }

  private readValue(
    area: LocalOnlyArea | undefined,
    key: string,
  ): Promise<AreaResult<unknown>> {
    const call = attemptCall(() => (area as LocalOnlyArea).get(key));
    if (!call.ok) {
      return Promise.resolve(call);
    }
    return attemptArea(call.value.then((items) => items?.[key]));
  }

  private async readMap<T extends object>(
    area: LocalOnlyArea | undefined,
    key: string,
    validate: (value: unknown) => value is T,
    matchesKey: (key: string, value: T) => boolean,
  ): Promise<AreaResult<Record<string, T>>> {
    const result = await this.readValue(area, key);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    if (!isRecord(result.value)) {
      return { ok: true, value: {} };
    }
    const entries: Record<string, T> = {};
    for (const [entryKey, entryValue] of Object.entries(result.value)) {
      if (validate(entryValue) && matchesKey(entryKey, entryValue)) {
        entries[entryKey] = { ...entryValue };
      }
    }
    return { ok: true, value: entries };
  }

  private async setValue(
    area: LocalOnlyArea | undefined,
    key: string,
    value: unknown,
  ): Promise<void> {
    const call = attemptCall(() =>
      (area as LocalOnlyArea).set({ [key]: value }),
    );
    if (!call.ok) {
      throw new Error(STORAGE_ERROR);
    }
    try {
      const result = await attemptArea(call.value);
      if (!result.ok) {
        throw new Error(STORAGE_ERROR);
      }
    } catch {
      throw new Error(STORAGE_ERROR);
    }
  }

  private async removeValue(
    area: LocalOnlyArea | undefined,
    key: string,
  ): Promise<void> {
    const call = attemptCall(() => (area as LocalOnlyArea).remove(key));
    if (!call.ok) {
      throw new Error(STORAGE_ERROR);
    }
    try {
      const result = await attemptArea(call.value);
      if (!result.ok) {
        throw new Error(STORAGE_ERROR);
      }
    } catch {
      throw new Error(STORAGE_ERROR);
    }
  }
}
