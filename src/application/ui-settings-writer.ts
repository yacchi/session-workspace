import type { UiSettings } from "../domain/ui-settings";

export interface UiSettingsStore {
  read(): Promise<{ settings: UiSettings }>;
  write(settings: UiSettings): Promise<void>;
}

export const persistUiSettingsPatch = async (
  store: UiSettingsStore,
  patch: Partial<UiSettings>,
): Promise<boolean> => {
  try {
    return await navigator.locks.request("arw-ui-settings", async () => {
      const { settings } = await store.read();
      await store.write({ ...settings, ...patch });
      return true;
    });
  } catch {
    return false;
  }
};
