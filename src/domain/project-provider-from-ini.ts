import type { ParsedIni } from "./ini";
import { PROJECT_PROVIDER_ID, PROJECT_PROVIDER_NAME } from "./project-entry";
import {
  MAX_PROVIDER_ENTRIES,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";
import { readSettingsIni } from "./settings-ini";

const projectProviderEntry = (): ProviderEntry => ({
  id: PROJECT_PROVIDER_ID,
  name: PROJECT_PROVIDER_NAME,
  kind: "project",
  enabled: true,
});

export const projectProviderFromIni = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): ProviderIntegrationSettings | null => {
  if (manual === null) return null;
  const declared = readSettingsIni(manual).awsProjects === true;
  const held = settings.providers.find((entry) => entry.kind === "project");
  if (!declared)
    return held === undefined
      ? null
      : {
          ...settings,
          providers: settings.providers.filter(
            (entry) => entry.kind !== "project",
          ),
        };
  if (held?.enabled === true) return null;
  if (held !== undefined)
    return {
      ...settings,
      providers: settings.providers.map((entry) =>
        entry.kind === "project" ? { ...entry, enabled: true } : entry,
      ),
    };
  if (settings.providers.length >= MAX_PROVIDER_ENTRIES) return null;
  return {
    ...settings,
    providers: [...settings.providers, projectProviderEntry()],
  };
};
