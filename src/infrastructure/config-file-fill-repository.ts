import type { LocalOnlyArea } from "./storage-areas";
import { ChromeStorageLocalFlag } from "./local-flag-repository";

export class ChromeStorageConfigFileFillRepository extends ChromeStorageLocalFlag {
  constructor(area?: LocalOnlyArea) {
    super("settings.configFileFilled", area);
  }
}
