import {
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "../domain/configuration-provider";
import {
  validateSignedInUser,
  type SignedInUser,
} from "../domain/identity-center-authorization";
import {
  validateFetchIdentityResolution,
  type FetchIdentityResolution,
} from "../domain/fetch-identity-pattern";
import { writeInTurn } from "./write-in-turn";
import type { LocalOnlyArea } from "./storage-areas";

export const PROVIDER_AUTH_STORAGE_KEY = "configuration.provider.auth";
export const PROVIDER_ACCESS_TOKENS_KEY = "configuration.provider.accessTokens";
const SIGNED_IN_STORAGE_KEY = "configuration.provider.signedIn";
const FETCH_IDENTITY_STORAGE_KEY = "configuration.provider.fetchIdentity";
const LAST_FAILURE_STORAGE_KEY = "configuration.provider.auth.lastFailure";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ProviderAuthLastFailure {
  schemaVersion: 1;
  providerId: string;
  code: string;
  at: number;
}

export class ProviderAuthReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderAuthReadError";
  }
}

export interface ProviderAccessToken {
  accessToken: string;
  expiresAt: number;
}

export interface ProviderAuthRuntimeRepository {
  read(): Promise<ProviderAuthRuntime | null>;
  write(value: ProviderAuthRuntime): Promise<void>;
  clear(): Promise<void>;
  readAccessToken?(): Promise<ProviderAccessToken | null>;
  writeAccessToken?(token: ProviderAccessToken): Promise<void>;
  clearAccessToken?(): Promise<void>;
  readSignedIn?(): Promise<SignedInUser | null>;
  writeSignedIn?(value: SignedInUser | null): Promise<void>;
  readFetchIdentity?(): Promise<FetchIdentityResolution | null>;
  writeFetchIdentity?(value: FetchIdentityResolution | null): Promise<void>;
  readLastFailure(): Promise<ProviderAuthLastFailure | null>;
  writeLastFailure(value: ProviderAuthLastFailure): Promise<void>;
}

export interface ProviderAuthRuntimeStore {
  for(providerId: string): ProviderAuthRuntimeRepository;
  clear(providerId: string): Promise<void>;
}

export const singleProviderAuthRuntimeStore = (
  repository: ProviderAuthRuntimeRepository,
): ProviderAuthRuntimeStore => ({
  for: () => repository,
  clear: () => repository.clear(),
});

export type ProviderAuthRuntimeStorageEvent =
  | "read-empty"
  | "read-ok"
  | "read-invalid"
  | "read-error"
  | "write"
  | "clear";

const validLastFailure = (
  value: unknown,
  providerId: string | null = null,
): value is ProviderAuthLastFailure =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  (value as Record<string, unknown>).schemaVersion === 1 &&
  typeof (value as Record<string, unknown>).providerId === "string" &&
  (providerId === null ||
    (value as Record<string, unknown>).providerId === providerId) &&
  /^[A-Z][A-Z0-9_]{0,99}$/.test(
    (value as Record<string, unknown>).code as string,
  ) &&
  typeof (value as Record<string, unknown>).at === "number" &&
  Number.isFinite((value as Record<string, unknown>).at);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

type StoredRecord = { kind: "absent" } | { kind: "present"; value: unknown };

const readAccessTokens = async (
  session: LocalOnlyArea,
): Promise<Record<string, unknown>> => {
  const value = (await session.get(PROVIDER_ACCESS_TOKENS_KEY))[
    PROVIDER_ACCESS_TOKENS_KEY
  ];
  return isRecord(value) ? { ...value } : {};
};

const validAccessToken = (value: unknown): value is ProviderAccessToken =>
  isRecord(value) &&
  typeof value.accessToken === "string" &&
  value.accessToken.length > 0 &&
  Number.isSafeInteger(value.expiresAt);

export class SplitProviderAuthRuntimeRepository
  implements ProviderAuthRuntimeRepository
{
  private readonly recordKey: string;
  private readonly signedInKey: string;
  private readonly fetchIdentityKey: string;
  private providerId: string | null;

  constructor(
    private readonly session: LocalOnlyArea,
    private readonly local: LocalOnlyArea,
    private readonly onStorageEvent?: (
      event: ProviderAuthRuntimeStorageEvent,
    ) => void,
    keySuffix = "",
    private readonly usesPortalSession: (providerId: string) => boolean = () =>
      false,
  ) {
    this.recordKey = `${PROVIDER_AUTH_STORAGE_KEY}${keySuffix}`;
    this.signedInKey = `${SIGNED_IN_STORAGE_KEY}${keySuffix}`;
    this.fetchIdentityKey = `${FETCH_IDENTITY_STORAGE_KEY}${keySuffix}`;
    this.providerId = keySuffix.startsWith(".") ? keySuffix.slice(1) : null;
  }

  async read(): Promise<ProviderAuthRuntime | null> {
    const stored = this.usesPortalSession(this.providerId ?? "")
      ? await this.readPortalOrThrow()
      : await this.readSessionOrThrow();
    if (stored.kind === "present") {
      if (validateProviderAuthRuntime(stored.value)) {
        this.providerId = stored.value.providerId;
        this.onStorageEvent?.("read-ok");
        return clone(stored.value);
      }
      this.onStorageEvent?.("read-invalid");
      await this.clear();
      return null;
    }
    this.onStorageEvent?.("read-empty");
    return null;
  }

  private async readPortalOrThrow(): Promise<StoredRecord> {
    try {
      const localValue = (await this.local.get(this.recordKey))[this.recordKey];
      if (localValue !== undefined) {
        await this.session.remove(this.recordKey).catch(() => undefined);
        return { kind: "present", value: localValue };
      }
      const sessionValue = (await this.session.get(this.recordKey))[
        this.recordKey
      ];
      if (sessionValue === undefined) return { kind: "absent" };
      if (!validateProviderAuthRuntime(sessionValue)) {
        await this.session.remove(this.recordKey).catch(() => undefined);
        return { kind: "present", value: sessionValue };
      }
      await this.local.set({ [this.recordKey]: clone(sessionValue) });
      await this.session.remove(this.recordKey);
      return { kind: "present", value: sessionValue };
    } catch {
      this.onStorageEvent?.("read-error");
      throw new ProviderAuthReadError("Provider auth could not be read");
    }
  }

  private async readSessionOrThrow(): Promise<StoredRecord> {
    try {
      const value = (await this.session.get(this.recordKey))[this.recordKey];
      if (value === undefined) return { kind: "absent" };
      return { kind: "present", value };
    } catch {
      this.onStorageEvent?.("read-error");
      throw new ProviderAuthReadError("Provider auth could not be read");
    }
  }

  async write(value: ProviderAuthRuntime): Promise<void> {
    if (!validateProviderAuthRuntime(value))
      throw new Error("Invalid provider auth runtime");
    if (this.usesPortalSession(value.providerId)) {
      await this.local.set({ [this.recordKey]: clone(value) });
      await this.session.remove(this.recordKey).catch(() => undefined);
    } else {
      await this.session.set({ [this.recordKey]: clone(value) });
    }
    this.providerId = value.providerId;
    await this.removeLastFailure(value.providerId);
    this.onStorageEvent?.("write");
  }

  async readSignedIn(): Promise<SignedInUser | null> {
    try {
      const value = (await this.session.get(this.signedInKey))[
        this.signedInKey
      ];
      return validateSignedInUser(value) ? clone(value) : null;
    } catch {
      return null;
    }
  }

  async writeSignedIn(value: SignedInUser | null): Promise<void> {
    try {
      if (value === null) {
        await this.session.remove(this.signedInKey);
        return;
      }
      if (!validateSignedInUser(value)) return;
      await this.session.set({ [this.signedInKey]: clone(value) });
    } catch {
      return;
    }
  }

  async readFetchIdentity(): Promise<FetchIdentityResolution | null> {
    try {
      const value = (await this.session.get(this.fetchIdentityKey))[
        this.fetchIdentityKey
      ];
      return validateFetchIdentityResolution(value) ? clone(value) : null;
    } catch {
      return null;
    }
  }

  async writeFetchIdentity(
    value: FetchIdentityResolution | null,
  ): Promise<void> {
    try {
      if (value === null) {
        await this.session.remove(this.fetchIdentityKey);
        return;
      }
      if (!validateFetchIdentityResolution(value)) return;
      await this.session.set({ [this.fetchIdentityKey]: clone(value) });
    } catch {
      return;
    }
  }

  async readAccessToken(): Promise<ProviderAccessToken | null> {
    const providerId = this.providerId;
    if (providerId === null) return null;
    const tokens = await readAccessTokens(this.session).catch(() => null);
    if (tokens === null) return null;
    const entry = tokens[providerId];
    return validAccessToken(entry)
      ? { accessToken: entry.accessToken, expiresAt: entry.expiresAt }
      : null;
  }

  async writeAccessToken(token: ProviderAccessToken): Promise<void> {
    const providerId = this.providerId;
    if (providerId === null) return;
    await writeInTurn(PROVIDER_ACCESS_TOKENS_KEY, async () => {
      const tokens = await readAccessTokens(this.session);
      tokens[providerId] = {
        accessToken: token.accessToken,
        expiresAt: token.expiresAt,
      };
      await this.session.set({ [PROVIDER_ACCESS_TOKENS_KEY]: tokens });
    });
  }

  async clearAccessToken(): Promise<void> {
    const providerId = this.providerId;
    if (providerId === null) return;
    await writeInTurn(PROVIDER_ACCESS_TOKENS_KEY, async () => {
      const tokens = await readAccessTokens(this.session);
      delete tokens[providerId];
      if (Object.keys(tokens).length === 0)
        await this.session.remove(PROVIDER_ACCESS_TOKENS_KEY);
      else await this.session.set({ [PROVIDER_ACCESS_TOKENS_KEY]: tokens });
    });
  }

  async clear(): Promise<void> {
    await this.removeRecordQuietly();
    await this.removeSessionQuietly();
    await this.clearAccessTokenQuietly();
    await this.removeLastFailure(this.providerId);
    this.onStorageEvent?.("clear");
  }

  private async removeRecordQuietly(): Promise<void> {
    for (const remove of [
      () => this.session.remove(this.recordKey),
      () => this.local.remove(this.recordKey),
    ]) {
      try {
        await remove();
      } catch {
        continue;
      }
    }
  }

  private async removeSessionQuietly(): Promise<void> {
    try {
      await this.session.remove(this.signedInKey);
      await this.session.remove(this.fetchIdentityKey);
    } catch {
      return;
    }
  }

  private async clearAccessTokenQuietly(): Promise<void> {
    try {
      await this.clearAccessToken();
    } catch {
      return;
    }
  }

  async readLastFailure(): Promise<ProviderAuthLastFailure | null> {
    let value: unknown;
    try {
      value = (await this.local.get(LAST_FAILURE_STORAGE_KEY))[
        LAST_FAILURE_STORAGE_KEY
      ];
    } catch {
      return null;
    }
    if (value === undefined || typeof value !== "object" || value === null)
      return null;
    const failures = value as Record<string, unknown>;
    const entryId =
      this.providerId ??
      (Object.keys(failures).length === 1 ? Object.keys(failures)[0] : null);
    const failure = entryId === null ? null : failures[entryId];
    return validLastFailure(failure, this.providerId) ? clone(failure) : null;
  }

  async writeLastFailure(value: ProviderAuthLastFailure): Promise<void> {
    if (!validLastFailure(value))
      throw new Error("Invalid provider auth failure");
    await writeInTurn(LAST_FAILURE_STORAGE_KEY, async () => {
      const stored = await this.storedFailures();
      stored[value.providerId] = clone(value);
      await this.local.set({ [LAST_FAILURE_STORAGE_KEY]: stored });
    });
  }

  private async storedFailures(): Promise<Record<string, unknown>> {
    try {
      const current = (await this.local.get(LAST_FAILURE_STORAGE_KEY))[
        LAST_FAILURE_STORAGE_KEY
      ];
      if (current && typeof current === "object" && !Array.isArray(current))
        return { ...(current as Record<string, unknown>) };
    } catch {
      return {};
    }
    return {};
  }

  private async removeLastFailure(providerId: string | null): Promise<void> {
    await writeInTurn(LAST_FAILURE_STORAGE_KEY, async () => {
      let value: unknown;
      try {
        value = (await this.local.get(LAST_FAILURE_STORAGE_KEY))[
          LAST_FAILURE_STORAGE_KEY
        ];
        if (!value || typeof value !== "object" || Array.isArray(value)) return;
        const failures = { ...(value as Record<string, unknown>) };
        const target =
          providerId ??
          (Object.keys(failures).length === 1
            ? Object.keys(failures)[0]
            : null);
        if (target === null) return;
        delete failures[target];
        if (Object.keys(failures).length === 0)
          await this.local.remove(LAST_FAILURE_STORAGE_KEY);
        else await this.local.set({ [LAST_FAILURE_STORAGE_KEY]: failures });
      } catch {
        return;
      }
    });
  }
}

export class SplitProviderAuthRuntimeStore implements ProviderAuthRuntimeStore {
  private readonly repositories = new Map<
    string,
    ProviderAuthRuntimeRepository
  >();

  constructor(
    private readonly session: LocalOnlyArea,
    private readonly local: LocalOnlyArea,
    private readonly onStorageEvent?: (
      event: ProviderAuthRuntimeStorageEvent,
    ) => void,
    private readonly usesPortalSession: (providerId: string) => boolean = () =>
      false,
  ) {}

  for(providerId: string): ProviderAuthRuntimeRepository {
    const existing = this.repositories.get(providerId);
    if (existing) return existing;
    const repository = new SplitProviderAuthRuntimeRepository(
      this.session,
      this.local,
      this.onStorageEvent,
      `.${providerId}`,
      this.usesPortalSession,
    );
    this.repositories.set(providerId, repository);
    return repository;
  }

  async clear(providerId: string): Promise<void> {
    await this.for(providerId).clear();
  }
}
