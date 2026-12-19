import { parseIni } from "./ini";
import type { ProviderEntry } from "./provider-integration";
import { planProviderSave } from "./provider-save-write-back";
import {
  removeProviderSession,
  type ProviderWriteBackFailure,
} from "./provider-session-write-back";

export type ProviderListWriteBack =
  | {
      ok: true;
      text: string | null;
      providers: ProviderEntry[];
      sessions: readonly string[];
    }
  | { ok: false; reason: ProviderWriteBackFailure; sessionName: string };

const readable = (raw: string): boolean => {
  if (raw.trim() === "") return false;
  try {
    parseIni(raw, "tolerant", { allowNoProfiles: true });
    return true;
  } catch {
    return false;
  }
};

export const writeProviderListBack = (
  raw: string,
  before: readonly ProviderEntry[],
  after: readonly ProviderEntry[],
): ProviderListWriteBack => {
  if (!readable(raw)) {
    return { ok: true, text: null, providers: [...after], sessions: [] };
  }

  let text = raw;
  const list = [...after];
  const sessions: string[] = [];
  const beforeById = new Map(before.map((entry) => [entry.id, entry]));
  const afterById = new Map(after.map((entry) => [entry.id, entry]));

  for (const entry of before) {
    if (entry.kind !== "s3" || entry.derivedFrom === null) continue;
    const from = entry.derivedFrom;
    const kept = afterById.get(entry.id);
    if (kept !== undefined && kept.kind === "s3") continue;
    const removal = removeProviderSession(text, from);
    if (!removal.ok) {
      return {
        ok: false,
        reason: removal.reason,
        sessionName: removal.sessionName,
      };
    }
    if (removal.text !== null) {
      text = removal.text;
      sessions.push(from);
    }
  }

  for (let i = 0; i < list.length; i++) {
    const current = beforeById.get(list[i].id) ?? null;
    if (
      current !== null &&
      JSON.stringify(current) === JSON.stringify(list[i])
    ) {
      continue;
    }
    const save = planProviderSave(text, list, current, list[i]);
    if (save.kind === "refuse") {
      return {
        ok: false,
        reason: save.reason,
        sessionName: save.sessionName,
      };
    }
    if (save.kind === "write") {
      text = save.text;
      list[i] = save.entry;
      sessions.push(save.sessionName);
    } else {
      list[i] = save.entry;
    }
  }

  return {
    ok: true,
    text: sessions.length > 0 ? text : null,
    providers: list,
    sessions,
  };
};
