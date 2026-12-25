import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyDe: UpdateNoticeCopy = {
  ready: (version: string) => `Version ${version} ist bereit.`,
  update: "Aktualisieren",
  saveFirst:
    "Beim Aktualisieren wird diese Seite geschlossen. Speichern Sie Ihre Änderungen vorher.",
  check: "Nach Updates suchen",
  upToDate: "Sie haben die neueste Version.",
  downloading: "Eine neue Version wird heruntergeladen.",
  throttled: "Zu oft geprüft. Versuchen Sie es später erneut.",
  failed: "Updates konnten nicht geprüft werden.",
};
