import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyDe: ResumePromptCopy = {
  offerLine: (profileName: string) =>
    `Die Sitzung ${profileName} ist abgelaufen.`,
  offerAction: "Diese Rolle fortsetzen",
  sourceLapsed:
    "Die Sitzung, von der Sie gewechselt haben, ist ebenfalls abgelaufen. Öffnen Sie sie über das Popup der Erweiterung erneut.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `Die Sitzung ${sourceProfileName}, von der Sie gewechselt haben, ist ebenfalls abgelaufen. Öffnen Sie ${sourceProfileName} über das Popup der Erweiterung erneut.`,
  pressed: "Wird fortgesetzt…",
  resumed: "Fortgesetzt. Diese Seite zeigt noch die alte Sitzung.",
  reload: "Diese Seite neu laden",
  reloading: "Wird neu geladen…",
  underWay: "Wird noch fortgesetzt. Bitte warten Sie.",
  awaitingSignIn:
    "Sie müssen sich bei IAM Identity Center anmelden. Genehmigen Sie die Anmeldung im geöffneten Fenster, um diese Rolle fortzusetzen.",
  failed: "Konnte nicht fortgesetzt werden.",
  retry: "Erneut versuchen",
  usePopup:
    "Konnte nicht fortgesetzt werden. Verwenden Sie stattdessen das Popup der Erweiterung.",
  stale:
    "Die Erweiterung wurde aktualisiert. Setzen Sie die Sitzung über das Popup der Erweiterung fort.",
};
