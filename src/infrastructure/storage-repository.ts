import { parseIni } from "../domain/ini";
import { resolveConfiguration } from "../domain/configuration";
import { diagnostic, type Diagnostic } from "../domain/diagnostics";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../application/configuration-service";
import { validateActiveConfiguration } from "../shared/messages";
import type { LocalOnlyArea } from "./storage-areas";

const isStoredShape = (value: unknown): value is ActiveConfiguration => {
  return validateActiveConfiguration(value);
};

export class ChromeStorageConfigurationRepository
  implements ConfigurationRepository
{
  constructor(private readonly area: LocalOnlyArea = chrome.storage.local) {}
  async read(): Promise<ActiveConfiguration | null> {
    try {
      const result = await this.area.get("configuration.active");
      const candidate = result["configuration.active"];
      if (candidate === undefined) return null;
      if (!isStoredShape(candidate)) return null;
      const graph = resolveConfiguration(
        parseIni(candidate.rawIni, "tolerant", { allowNoProfiles: true }),
      );
      return {
        schemaVersion: 1,
        rawIni: candidate.rawIni,
        revision: candidate.revision,
        graph,
        diagnostics: graph.diagnostics,
      };
    } catch {
      return null;
    }
  }
  write(value: ActiveConfiguration): Promise<void> {
    return this.area.set({ "configuration.active": value });
  }
}
export const storageDiagnostic = (): Diagnostic =>
  diagnostic("STORAGE_INVALID", "Stored configuration is invalid.");
