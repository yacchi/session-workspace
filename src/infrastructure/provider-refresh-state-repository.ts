import { localOnlyArea, type LocalOnlyArea } from "./storage-areas";
import {
  sanitizeProviderRefreshStates,
  type ProviderRefreshState,
  type ProviderRefreshStates,
} from "../domain/provider-refresh";

const STORAGE_KEY = "configuration.provider.refresh";

export interface ProviderRefreshStateRepository {
  read(): Promise<ProviderRefreshStates>;
  write(providerId: string, state: ProviderRefreshState): Promise<void>;
  retain(providerIds: readonly string[]): Promise<void>;
}

export class ChromeStorageProviderRefreshStateRepository
  implements ProviderRefreshStateRepository
{
  constructor(private readonly area: LocalOnlyArea = localOnlyArea()) {}

  async read(): Promise<ProviderRefreshStates> {
    try {
      return sanitizeProviderRefreshStates(
        (await this.area.get(STORAGE_KEY))[STORAGE_KEY],
      );
    } catch {
      return {};
    }
  }

  async write(providerId: string, state: ProviderRefreshState): Promise<void> {
    const states = await this.read();
    await this.area.set({
      [STORAGE_KEY]: { ...states, [providerId]: { ...state } },
    });
  }

  async retain(providerIds: readonly string[]): Promise<void> {
    const states = await this.read();
    const keep = new Set(providerIds);
    const next = Object.fromEntries(
      Object.entries(states).filter(([providerId]) => keep.has(providerId)),
    );
    if (Object.keys(next).length === Object.keys(states).length) return;
    await this.area.set({ [STORAGE_KEY]: next });
  }
}
