declare const syncBrand: unique symbol;

export interface KeyValueArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
  writable?(key: string): Promise<boolean>;
}

export type LocalOnlyArea = KeyValueArea & {
  readonly [syncBrand]?: never;
};

export interface SyncBackend {
  getAll(): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
}

export type SyncCapableArea = SyncBackend & {
  readonly [syncBrand]: true;
};

export const localOnlyArea = (
  area: chrome.storage.StorageArea = chrome.storage.local,
): LocalOnlyArea => area;

const syncStorage = (): chrome.storage.StorageArea => chrome.storage.sync;

export const chromeSyncArea = (): SyncCapableArea => {
  const area = syncStorage();
  const backend: SyncBackend = {
    getAll: () => area.get(null) as Promise<Record<string, unknown>>,
    set: (items) => area.set(items),
    remove: (keys) => area.remove(keys),
  };
  return backend as SyncCapableArea;
};

export const syncCapableArea = (backend: SyncBackend): SyncCapableArea =>
  backend as SyncCapableArea;

export type AreaResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: unknown };

const attempt = <T>(call: Promise<T>): Promise<AreaResult<T>> =>
  call.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );

export const readArea = (
  area: KeyValueArea,
  key: string,
): Promise<AreaResult<unknown>> =>
  attempt(area.get(key).then((items) => items[key]));

export const removeFromArea = (
  area: KeyValueArea,
  key: string,
): Promise<AreaResult<void>> => attempt(area.remove(key));

export const attemptCall = <T>(call: () => T): AreaResult<T> => {
  try {
    return { ok: true as const, value: call() };
  } catch (error: unknown) {
    return { ok: false as const, error };
  }
};

export const attemptArea = <T>(call: Promise<T>): Promise<AreaResult<T>> =>
  attempt(call);

export const attemptReport = (
  call: () => Promise<void> | undefined,
): AreaResult<void> => {
  const sent = attemptCall(call);
  if (!sent.ok) return sent;
  void sent.value?.catch(() => undefined);
  return { ok: true as const, value: undefined };
};
