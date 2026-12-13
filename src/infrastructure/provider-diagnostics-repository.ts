import {
  appendProviderDiagnosticEvent,
  validateProviderDiagnosticEvents,
  type ProviderDiagnosticEvent,
  type ProviderDiagnosticMerge,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import type { LocalOnlyArea } from "./storage-areas";
import { writeInTurn } from "./write-in-turn";

const STORAGE_KEY = "configuration.provider.diagnostics";
export const SESSION_ACTS_STORAGE_KEY = "session.acts";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ProviderDiagnosticsRepository extends ProviderDiagnosticsSink {
  read(): Promise<ProviderDiagnosticEvent[]>;
  clear(): Promise<void>;
}

export class ChromeSessionProviderDiagnosticsRepository
  implements ProviderDiagnosticsRepository
{
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.session,
    private readonly storageKey: string = STORAGE_KEY,
    private readonly merge: ProviderDiagnosticMerge = "coalesce",
  ) {}

  async read(): Promise<ProviderDiagnosticEvent[]> {
    try {
      const value = (await this.area.get(this.storageKey))[this.storageKey];
      if (value === undefined) return [];
      if (validateProviderDiagnosticEvents(value)) return clone(value);
      await this.clear();
      return [];
    } catch {
      return [];
    }
  }

  private async stored(): Promise<ProviderDiagnosticEvent[]> {
    try {
      const value = (await this.area.get(this.storageKey))[this.storageKey];
      return validateProviderDiagnosticEvents(value) ? clone(value) : [];
    } catch {
      return [];
    }
  }

  append(event: ProviderDiagnosticEvent): Promise<void> {
    return writeInTurn(this.storageKey, async () => {
      try {
        const next = appendProviderDiagnosticEvent(
          await this.stored(),
          event,
          this.merge,
        );
        await this.area.set({ [this.storageKey]: clone(next) });
      } catch {
        return;
      }
    });
  }

  clear(): Promise<void> {
    return writeInTurn(this.storageKey, async () => {
      try {
        await this.area.remove(this.storageKey);
      } catch {
        return;
      }
    });
  }
}

export class ChromeSessionActsRepository extends ChromeSessionProviderDiagnosticsRepository {
  constructor(area: LocalOnlyArea = chrome.storage.local) {
    super(area, SESSION_ACTS_STORAGE_KEY, "adjacent");
  }
}

export const isSessionAct = (event: ProviderDiagnosticEvent): boolean =>
  event.area === "switch" ||
  event.providerId === "session-lifecycle" ||
  event.providerId === "session-renewal";

export const teeSessionActs = (
  ring: ProviderDiagnosticsRepository,
  acts: ProviderDiagnosticsRepository,
): ProviderDiagnosticsRepository => ({
  read: () => ring.read(),
  clear: () => ring.clear(),
  append: async (event) => {
    await ring.append(event);
    if (isSessionAct(event)) await acts.append(event);
  },
});
