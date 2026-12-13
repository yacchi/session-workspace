import {
  ENTRY_DECISION_LOG_SCHEMA_VERSION,
  type EntryDecisionRecord,
} from "../domain/entry-decision-log";
import type { LocalOnlyArea } from "./storage-areas";

export const ENTRY_DECISIONS_STORAGE_KEY = "session.entryDecisions";

export class ChromeEntryDecisionLogRepository {
  constructor(private readonly area: LocalOnlyArea = chrome.storage.local) {}

  async save(decisions: ReadonlyArray<EntryDecisionRecord>): Promise<void> {
    try {
      await this.area.set({
        [ENTRY_DECISIONS_STORAGE_KEY]: {
          schemaVersion: ENTRY_DECISION_LOG_SCHEMA_VERSION,
          decisions: [...decisions],
        },
      });
    } catch {
      return;
    }
  }
}
