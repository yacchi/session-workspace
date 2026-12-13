import type { ControlStates } from "../domain/view-hooks";
import type { LocalOnlyArea } from "./storage-areas";

export const VIEW_CONTROL_STATES_STORAGE_KEY = "settings.popupControls";

export interface ViewControlStateStore {
  read(): Promise<unknown>;
  write(states: ControlStates): Promise<void>;
}

export class ChromeStorageViewControlStateRepository
  implements ViewControlStateStore
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<unknown> {
    try {
      return (await this.storage().get(VIEW_CONTROL_STATES_STORAGE_KEY))[
        VIEW_CONTROL_STATES_STORAGE_KEY
      ];
    } catch {
      return undefined;
    }
  }

  async write(states: ControlStates): Promise<void> {
    try {
      await this.storage().set({
        [VIEW_CONTROL_STATES_STORAGE_KEY]: states,
      });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
