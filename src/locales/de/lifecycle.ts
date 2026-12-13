import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyDe: LifecycleCopy = {
  loading: "Aktionen des Sitzungslebenszyklus werden geladen…",
  empty: "Keine verwalteten Aktionen des Rollenlebenszyklus verfügbar.",
  failure:
    "Aktionen des Sitzungslebenszyklus konnten nicht sicher geladen werden. Verwenden Sie den nativen AWS-Ablauf.",
  success: "Aktionen des Sitzungslebenszyklus geladen.",
  active: "Aktiv",
  expired: "Abgelaufen",
  inactive: "Inaktiv",
  manual:
    "Schließen Sie AWS Switch Role mit der konfigurierten Source manuell ab, kehren Sie dann zum ursprünglichen Tab zurück und laden Sie ihn neu.",
  different:
    "AWS hat die Rolle in einem anderen Sitzungsslot wiederhergestellt. Bestätigen Sie erneut, um die erhaltene Seite in diesem verifizierten Slot zu öffnen.",
  acting: {
    signOut: {
      pending: "Abmeldung läuft…",
      "awaiting-sign-in":
        "Die Abmeldung braucht eine Anmeldung bei Identity Center. Genehmigen Sie sie im geöffneten Fenster, dann wird die Abmeldung fortgesetzt.",
      completed: "Abgemeldet.",
      "handed-off":
        "An AWS übergeben. Fahren Sie auf der geöffneten Seite fort.",
      failed: "Abmeldung fehlgeschlagen.",
    },
    resume: {
      pending: "Sitzung wird wiederhergestellt…",
      "awaiting-sign-in":
        "Die Wiederherstellung der Sitzung braucht eine Anmeldung bei Identity Center. Genehmigen Sie sie im geöffneten Fenster, dann wird sie fortgesetzt.",
      completed: "Die Sitzung ist wieder da.",
      "handed-off":
        "An AWS übergeben. Fahren Sie auf der geöffneten Seite fort.",
      failed: "Sitzung konnte nicht wiederhergestellt werden.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Sie können es erneut ausführen.",
  actingNoRetry: "Diese Aktion wird nicht mehr angeboten.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Identity Center muss erneut verbunden werden.",
    ISSUE_NOT_ISSUABLE:
      "Diese Rolle kann nicht durch Ausstellen geöffnet werden.",
    ISSUE_SESSION_LIMIT:
      "AWS hat bereits so viele Sitzungen, wie erlaubt sind.",
    ISSUE_UNREACHABLE: "AWS oder Identity Center hat nicht geantwortet.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "Öffnen Sie die Einstellungsseite für Details.",
  signOut: "Rolle abmelden",
  reactivate: "Rolle reaktivieren",
  returnToWorking: "Zur arbeitenden Rolle zurückkehren",
  showManual: "Schritte für die manuelle Wiederherstellung anzeigen",
  confirmDifferent: "Seite in verifizierter Sitzung öffnen",
  stateLine: (state: string) => `Status: ${state}`,
  actionsFor: (label: string) => `Aktionen für ${label}`,
};
