import type { LocalOnlyArea } from "./storage-areas";
import {
  providerSourceRefKey,
  type ProviderSourceRef,
} from "../domain/provider-integration";
import {
  validateCachedScriptResult,
  validateStoredScriptSource,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../domain/script-cache";

const SOURCE_KEY = "configuration.script.source";
const CACHE_KEY = "configuration.script.cache";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ScriptCacheRepository {
  readSource(ref: ProviderSourceRef): Promise<StoredScriptSource | null>;
  readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]>;
  writeSource(value: StoredScriptSource): Promise<void>;
  removeSource(providerId: string): Promise<void>;
  retainSources(refs: readonly ProviderSourceRef[]): Promise<void>;
  readCache(): Promise<CachedScriptResult | null>;
  writeCache(value: CachedScriptResult): Promise<void>;
  clearCache(): Promise<void>;
  clear(): Promise<void>;
}

const storedKey = (value: StoredScriptSource): string =>
  providerSourceRefKey({
    providerId: value.providerId,
    providerName: value.providerName,
    sourceKind: value.identity.kind as ProviderSourceRef["sourceKind"],
  });

const sourceMap = (value: unknown): Record<string, StoredScriptSource> => {
  if (value === undefined || value === null) {
    return {};
  }
  if (validateStoredScriptSource(value)) {
    return { [storedKey(value)]: value };
  }
  if (typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries: Record<string, StoredScriptSource> = {};
  for (const stored of Object.values(value as Record<string, unknown>)) {
    if (validateStoredScriptSource(stored)) {
      entries[storedKey(stored)] = stored;
    }
  }
  return entries;
};

export class ChromeStorageScriptCacheRepository
  implements ScriptCacheRepository
{
  constructor(private readonly area: LocalOnlyArea = chrome.storage.local) {}

  private async sources(): Promise<Record<string, StoredScriptSource>> {
    try {
      return sourceMap(clone((await this.area.get(SOURCE_KEY))[SOURCE_KEY]));
    } catch {
      return {};
    }
  }

  async readSource(ref: ProviderSourceRef): Promise<StoredScriptSource | null> {
    return (await this.sources())[providerSourceRefKey(ref)] ?? null;
  }

  async readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]> {
    const stored = await this.sources();
    return refs
      .map((ref) => stored[providerSourceRefKey(ref)])
      .filter((entry): entry is StoredScriptSource => Boolean(entry));
  }

  async writeSource(value: StoredScriptSource): Promise<void> {
    const candidate = clone(value);
    if (!validateStoredScriptSource(candidate))
      throw new Error("SCRIPT_SOURCE_INVALID");
    const stored = await this.sources();
    stored[storedKey(candidate)] = candidate;
    await this.area.set({ [SOURCE_KEY]: stored });
  }

  async removeSource(providerId: string): Promise<void> {
    const stored = await this.sources();
    let dropped = false;
    for (const [key, entry] of Object.entries(stored))
      if (entry.providerId === providerId) {
        delete stored[key];
        dropped = true;
      }
    if (dropped) await this.write(stored);
  }

  async retainSources(refs: readonly ProviderSourceRef[]): Promise<void> {
    const stored = await this.sources();
    const keep = new Set(refs.map(providerSourceRefKey));
    let dropped = false;
    for (const key of Object.keys(stored))
      if (!keep.has(key)) {
        delete stored[key];
        dropped = true;
      }
    if (dropped) await this.write(stored);
  }

  async readCache(): Promise<CachedScriptResult | null> {
    try {
      const value = (await this.area.get(CACHE_KEY))[CACHE_KEY];
      if (value === undefined) return null;
      const copy = clone(value);
      return validateCachedScriptResult(copy) ? copy : null;
    } catch {
      return null;
    }
  }

  async writeCache(value: CachedScriptResult): Promise<void> {
    const candidate = clone(value);
    if (!validateCachedScriptResult(candidate))
      throw new Error("SCRIPT_CACHE_INVALID");
    await this.area.set({ [CACHE_KEY]: candidate });
  }

  async clearCache(): Promise<void> {
    await this.area.remove(CACHE_KEY);
  }

  async clear(): Promise<void> {
    await this.area.remove(SOURCE_KEY);
    await this.area.remove(CACHE_KEY);
  }

  private async write(
    stored: Record<string, StoredScriptSource>,
  ): Promise<void> {
    if (Object.keys(stored).length === 0) await this.area.remove(SOURCE_KEY);
    else await this.area.set({ [SOURCE_KEY]: stored });
  }
}
