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
import { createOrganizationCheckView } from "./application/organization-check-view";
import type { SetupPorts } from "./application/organization-setup-flow";
import { sendProviderMessageWithRetry } from "./application/provider-ui";
import {
  connectConfigurationProvider,
  readProviderConnections,
} from "./application/organization-apply-connect";
import { ChromeOptionalHostPermissionGateway } from "./application/s3-host-permission";
import {
  ChromeStorageOrganizationRepository,
  watchOrganizationRecord,
} from "./infrastructure/organization-repository";
import { ChromeStorageScriptRepository } from "./infrastructure/script-repository";
import { ChromeStorageManualIniRepository } from "./infrastructure/manual-ini-repository";
import { createSyncStack } from "./infrastructure/sync-stack";
import {
  sendOrganizationCheckRequest,
  sendOrganizationRequest,
} from "./shared/organization-messages";
import "./setup.css";

const activateManualIni = (rawIni: string): Promise<boolean> =>
  new Promise((resolve) => {
    chrome.runtime.sendMessage(
      {
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "ACTIVATE_MANUAL_CONFIGURATION",
        payload: { rawIni },
      },
      (raw: unknown) => {
        resolve(
          !chrome.runtime.lastError &&
            typeof raw === "object" &&
            raw !== null &&
            (raw as { ok?: unknown }).ok === true,
        );
      },
    );
  });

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
  const manualIni = new ChromeStorageManualIniRepository(
    createSyncStack().area,
  );

  const ports: SetupPorts = {
    readProviders: async () =>
      (await readProviderConnections())?.settings ?? null,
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
    readConnections: readProviderConnections,
    connect: connectConfigurationProvider,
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
    readManualIni: () => manualIni.readState(),
    writeManualIni: activateManualIni,
    openSetupLink: (payload) => {
      window.location.hash = payload;
      window.location.reload();
    },
    openOptions: () => {
      chrome.runtime.openOptionsPage();
    },
    close: () => {
      window.close();
    },
  };

  const view = new URLSearchParams(location.search).has("check")
    ? createOrganizationCheckView({
        locale,
        fragment: location.hash,
        ports: {
          readProviders: ports.readProviders,
          readConnections: ports.readConnections,
          requestOrigins: ports.requestOrigins,
          check: sendOrganizationCheckRequest,
          openSetupInNewTab: (payload) => {
            void chrome.tabs.create({
              url: `${chrome.runtime.getURL("setup.html")}#${payload}`,
            });
          },
        },
      })
    : createOrganizationSetupView({
        locale,
        fragment: location.hash,
        ports,
      });
  document.querySelector("main")?.append(view.element);
  await view.start();
};

if (window.top === window) {
  void main();
}
