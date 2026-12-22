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

export type StoredConfiguration =
  | { kind: "none" }
  | { kind: "unreadable" }
  | { kind: "active"; active: ActiveConfiguration };

export class ChromeStorageConfigurationRepository
  implements ConfigurationRepository
{
  constructor(private readonly area: LocalOnlyArea = chrome.storage.local) {}
  async read(): Promise<ActiveConfiguration | null> {
    const stored = await this.readStored();
    return stored.kind === "active" ? stored.active : null;
  }
  async readStored(): Promise<StoredConfiguration> {
    try {
      const result = await this.area.get("configuration.active");
      const candidate = result["configuration.active"];
      if (candidate === undefined) return { kind: "none" };
      if (!isStoredShape(candidate)) return { kind: "unreadable" };
      const graph = resolveConfiguration(
        parseIni(candidate.rawIni, "tolerant", { allowNoProfiles: true }),
      );
      return {
        kind: "active",
        active: {
          schemaVersion: 1,
          rawIni: candidate.rawIni,
          revision: candidate.revision,
          graph,
          diagnostics: graph.diagnostics,
        },
      };
    } catch {
      return { kind: "unreadable" };
    }
  }
  write(value: ActiveConfiguration): Promise<void> {
    return this.area.set({ "configuration.active": value });
  }
}
export const storageDiagnostic = (): Diagnostic =>
  diagnostic("STORAGE_INVALID", "Stored configuration is invalid.");
