import type { OrganizationRecord } from "../domain/organization-record";
import { organizationMarks } from "../domain/organization-record";
import { projectProviderFromIni } from "../domain/project-provider-from-ini";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";
import { pullSettingsIni } from "./manual-settings-refresh";
import type { UiSettingsStore } from "./ui-settings-writer";

export interface ManualIniRebuildPorts {
  settings: UiSettingsStore;
  organization: () => Promise<OrganizationRecord>;
  providers: {
    read(): Promise<ProviderIntegrationSettings>;
    save(settings: ProviderIntegrationSettings): Promise<void>;
  };
  derivesProject: () => Promise<boolean>;
}

export const rebuildFromManualIni = async (
  ports: ManualIniRebuildPorts,
  rawIni: string | null,
): Promise<void> => {
  const text = appliedManualTextOf(rawIni);
  if (text === null) return;
  const record = await ports.organization();
  await pullSettingsIni(
    { store: ports.settings, marks: () => organizationMarks(record) },
    text,
  );
  if (!(await ports.derivesProject())) return;
  const next = projectProviderFromIni(
    await ports.providers.read(),
    manualConfigurationOf(text),
  );
  if (next !== null) await ports.providers.save(next);
};
