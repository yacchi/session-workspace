import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyDe: LifecycleCopy = {
  loading: "Aktionen werden geladen…",
  empty: "Für keine Rolle sind Aktionen verfügbar.",
  failure:
    "Die Aktionen konnten nicht geladen werden. Verwenden Sie stattdessen die AWS Console.",
  success: "Aktionen geladen.",
  active: "Aktiv",
  expired: "Abgelaufen",
  inactive: "Inaktiv",
  manual:
    "Führen Sie AWS Switch Role mit der konfigurierten Quelle manuell aus, kehren Sie dann zum ursprünglichen Tab zurück und laden Sie ihn neu.",
  different:
    "AWS hat diese Rolle in einer anderen Sitzung erneut geöffnet. Um die ursprüngliche Seite in dieser Sitzung zu öffnen, klicken Sie auf „Seite in der anderen Sitzung öffnen“.",
  acting: {
    signOut: {
      pending: "Abmeldung läuft…",
      "awaiting-sign-in":
        "Zum Abmelden ist eine Anmeldung bei IAM Identity Center erforderlich. Genehmigen Sie sie im geöffneten Fenster, dann geht die Abmeldung weiter.",
      completed: "Abgemeldet.",
      "handed-off": "Die AWS-Seite ist geöffnet. Fahren Sie dort fort.",
      failed: "Abmeldung fehlgeschlagen.",
    },
    resume: {
      pending: "Wird fortgesetzt…",
      "awaiting-sign-in":
        "Zum Fortsetzen ist eine Anmeldung bei IAM Identity Center erforderlich. Genehmigen Sie sie im geöffneten Fenster, dann geht es weiter.",
      completed: "Fortgesetzt.",
      "handed-off": "Die AWS-Seite ist geöffnet. Fahren Sie dort fort.",
      failed: "Konnte nicht fortgesetzt werden.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Versuchen Sie es erneut.",
  actingNoRetry: "Diese Aktion ist nicht mehr verfügbar.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Sie müssen sich bei IAM Identity Center anmelden.",
    ISSUE_NOT_ISSUABLE: "Die Erweiterung kann diese Rolle nicht direkt öffnen.",
    ISSUE_SESSION_LIMIT:
      "Sie haben die Höchstzahl gleichzeitiger Sitzungen erreicht, die AWS erlaubt.",
    ISSUE_UNREACHABLE: "AWS oder IAM Identity Center hat nicht geantwortet.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "Öffnen Sie die Einstellungsseite für Details.",
  signOut: "Von der Rolle abmelden",
  reactivate: "Rolle erneut öffnen",
  returnToWorking: "Zur Arbeitsrolle zurückkehren",
  showManual: "Manuelle Schritte anzeigen",
  confirmDifferent: "Seite in der anderen Sitzung öffnen",
  stateLine: (state: string) => `Status: ${state}`,
  actionsFor: (label: string) => `Aktionen für ${label}`,
};
