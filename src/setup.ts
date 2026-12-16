import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";
import { readSettingsLocale } from "./application/settings-locale";
import { createOrganizationSetupView } from "./application/organization-setup-view";
import type { SetupPorts } from "./application/organization-setup-flow";
import { sendProviderMessageWithRetry } from "./application/provider-ui";
import { ChromeOptionalHostPermissionGateway } from "./application/s3-host-permission";
import {
  ChromeStorageOrganizationRepository,
  watchOrganizationRecord,
} from "./infrastructure/organization-repository";
import { ORGANIZATION_SETTINGS_OPEN } from "./domain/organization-gate";
import { ChromeStorageScriptRepository } from "./infrastructure/script-repository";
import { createSyncStack } from "./infrastructure/sync-stack";
import { sendOrganizationRequest } from "./shared/organization-messages";

const main = async (): Promise<void> => {
  const theme = createThemeController({
    root: document.documentElement,
    media: prefersDarkQuery(),
  });
  observeThemePreference((preference) => {
    theme.set(preference);
  });
  void readThemePreference().then((preference) => {
    theme.set(preference);
  });

  const locale = await readSettingsLocale();
  document.documentElement.lang = locale;

  const repository = new ChromeStorageOrganizationRepository();
  const optionalHosts = new ChromeOptionalHostPermissionGateway();

  const ports: SetupPorts = {
    readProviders: async () => {
      try {
        const response = await sendProviderMessageWithRetry({
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "GET_PROVIDER_STATUS",
          payload: {},
        });
        return response?.ok ? response.settings : null;
      } catch {
        return null;
      }
    },
    saveProviders: async (settings) => {
      try {
        const response = await sendProviderMessageWithRetry({
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "SAVE_PROVIDER_SETTINGS",
          payload: { settings },
        });
        return response !== null && response.ok;
      } catch {
        return false;
      }
    },
    connect: async (providerId) => {
      try {
        await sendProviderMessageWithRetry({
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "CONNECT_CONFIGURATION_PROVIDER",
          payload: { providerId },
        });
      } catch {
        return;
      }
    },
    requestOrigins: async (origins) => {
      try {
        return await optionalHosts.request(origins);
      } catch {
        return false;
      }
    },
    send: sendOrganizationRequest,
    readRecord: () => repository.read(),
    watchRecord: (onChange) => {
      watchOrganizationRecord(onChange);
    },
    installedScriptSha256: async () => {
      try {
        const script = await new ChromeStorageScriptRepository(
          createSyncStack().area,
        ).read();
        return script?.sha256 ?? null;
      } catch {
        return null;
      }
    },
    openOptions: () => {
      chrome.runtime.openOptionsPage();
    },
    close: () => {
      window.close();
    },
  };

  const view = createOrganizationSetupView({
    locale,
    fragment: location.hash,
    ports,
  });
  document.querySelector("main")?.append(view.element);
  await view.start();
};

if (ORGANIZATION_SETTINGS_OPEN && window.top === window) {
  void main();
}
