import {
  capDiagnostics,
  validateDiagnostics,
  type Diagnostic,
} from "../domain/diagnostics";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "configuration.provider.activation-diagnostics";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ActivationDiagnosticsRepository {
  read(): Promise<Diagnostic[]>;
  write(diagnostics: readonly Diagnostic[]): Promise<void>;
  clear(): Promise<void>;
}

export class ChromeSessionActivationDiagnosticsRepository
  implements ActivationDiagnosticsRepository
{
  constructor(private readonly area: LocalOnlyArea = chrome.storage.session) {}

  async read(): Promise<Diagnostic[]> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      if (value === undefined) return [];
      if (validateDiagnostics(value)) return clone(value);
      await this.clear();
      return [];
    } catch {
      return [];
    }
  }

  async write(diagnostics: readonly Diagnostic[]): Promise<void> {
    try {
      const next = capDiagnostics(diagnostics);
      if (next.length === 0) {
        await this.clear();
        return;
      }
      await this.area.set({ [STORAGE_KEY]: clone(next) });
    } catch {
      return;
    }
  }

  async clear(): Promise<void> {
    try {
      await this.area.remove(STORAGE_KEY);
    } catch {
      return;
    }
  }
}
