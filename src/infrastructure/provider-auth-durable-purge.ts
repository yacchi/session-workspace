import type { ProviderSignInHistory } from "./provider-sign-in-history";

const DURABLE_KEY = "configuration.provider.auth.durable";
const DURABLE_PREFIX = `${DURABLE_KEY}.`;
const LOCK_PREFIX = "lock.";
const SECRETS_DATABASE = "arw-secrets";

const isProviderId = (value: string): boolean =>
  /^[a-z][a-z0-9-]{0,79}$/.test(value);

export interface DurableAuthPurgeArea {
  getKeys?(): Promise<string[]>;
  get(keys: null): Promise<Record<string, unknown>>;
  remove(keys: string[]): Promise<void>;
}

export const purgeDurableProviderAuth = async (deps: {
  local: DurableAuthPurgeArea;
  session?: DurableAuthPurgeArea;
  history: Pick<ProviderSignInHistory, "remember">;
  indexedDb: IDBFactory | undefined;
  now: () => number;
}): Promise<void> => {
  await purgeStorage(deps).catch(() => undefined);
  await purgeSessionLockKeys(deps.session);
  try {
    await purgeIndexedDb(deps.indexedDb);
  } catch {
    return;
  }
};

const purgeStorage = async (deps: {
  local: DurableAuthPurgeArea;
  session?: DurableAuthPurgeArea;
  history: Pick<ProviderSignInHistory, "remember">;
  now: () => number;
}): Promise<void> => {
  const { local, history, now } = deps;
  const names = local.getKeys
    ? await local.getKeys()
    : Object.keys(await local.get(null));
  const durable = names.filter(
    (key) => key === DURABLE_KEY || key.startsWith(DURABLE_PREFIX),
  );
  for (const key of durable) {
    if (!key.startsWith(DURABLE_PREFIX)) continue;
    const suffix = key.slice(DURABLE_PREFIX.length);
    if (!isProviderId(suffix)) continue;
    try {
      await history.remember(suffix, now());
    } catch {
      continue;
    }
  }
  const legacy = names.filter((key) => key.startsWith(LOCK_PREFIX));
  const doomed = [...durable, ...legacy];
  if (doomed.length > 0) await local.remove(doomed);
};

const purgeSessionLockKeys = async (
  session: DurableAuthPurgeArea | undefined,
): Promise<void> => {
  if (session === undefined) return;
  try {
    const names = session.getKeys
      ? await session.getKeys()
      : Object.keys(await session.get(null));
    const legacy = names.filter((key) => key.startsWith(LOCK_PREFIX));
    if (legacy.length > 0) await session.remove(legacy);
  } catch {
    return;
  }
};

const purgeIndexedDb = async (
  indexedDb: IDBFactory | undefined,
): Promise<void> => {
  if (indexedDb === undefined) return;
  if (typeof indexedDb.databases === "function") {
    let databases: { name?: string }[];
    try {
      databases = await indexedDb.databases();
    } catch {
      return;
    }
    if (!databases.some((database) => database.name === SECRETS_DATABASE))
      return;
  }
  await new Promise<void>((resolve) => {
    try {
      const request = indexedDb.deleteDatabase(SECRETS_DATABASE);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
      request.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
};
