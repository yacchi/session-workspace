import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyDe: ResumePromptCopy = {
  offerLine: (profileName: string) =>
    `Die Sitzung ${profileName} ist abgelaufen.`,
  offerAction: "Diese Rolle fortsetzen",
  sourceLapsed:
    "Die vorherige Sitzung ist ebenfalls abgelaufen. Öffnen Sie sie über das Popup erneut.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `Die vorherige Sitzung ${sourceProfileName} ist ebenfalls abgelaufen. Öffnen Sie ${sourceProfileName} über das Popup erneut.`,
  pressed: "Wird fortgesetzt…",
  resumed: "Fortgesetzt. Diese Seite zeigt noch die alte Sitzung.",
  reload: "Diese Seite neu laden",
  reloading: "Wird neu geladen…",
  underWay: "Das Fortsetzen läuft noch.",
  awaitingSignIn:
    "Eine Anmeldung bei Identity Center ist erforderlich. Ein Genehmigungsfenster wurde geöffnet; genehmigen Sie es, um diese Rolle fortzusetzen.",
  failed: "Konnte nicht fortgesetzt werden.",
  retry: "Erneut versuchen",
  usePopup:
    "Konnte nicht fortgesetzt werden. Verwenden Sie stattdessen das Popup der Erweiterung.",
  stale:
    "Die Erweiterung wurde aktualisiert. Setzen Sie die Sitzung über das Popup der Erweiterung fort.",
};
