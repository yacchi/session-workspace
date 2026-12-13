import type { PopupCopy } from "../en/popup";

export const popupCopyDe: PopupCopy = {
  openSettings: "Einstellungsseite öffnen",
  statusConnectedFor: (span: string) => `Verbunden (noch ${span})`,
  statusPortalBroken:
    "Portal-API nicht verfügbar (in den Einstellungen umschalten)",
  statusConnecting: "Verbindung wird hergestellt…",
  statusAuth:
    "Autorisierung abgelaufen – ein Klick auf eine Rolle genehmigt erneut",
  statusAuthPortal:
    "Anmeldung erforderlich – ein Klick auf eine Rolle meldet an",
  statusNotConnected:
    "Nicht verbunden – drücken Sie auf der Einstellungsseite auf Connect",
  statusFetchFailed: "Abruf der Einstellungen fehlgeschlagen",
  statusProjectSignedOut: "Nicht bei Projekten angemeldet",
  statusUnreadable: "Status nicht verfügbar",
  searchProfiles: "Verwendbare Profile suchen",
  searchPlaceholder: "Profile, Rolle oder Konto",
  profileOrderLabel: "Sortierung",
  profileOrderNames: {
    name: "Nach Name",
    usage: "Meistgenutzt",
    priority: "Nach sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Nach Tag filtern",
  initialSelection: "Anfangsauswahl",
  sessionDetails: "Sitzungsdetails",
  sessionWorkspace: "Sitzungsarbeitsbereich",
  refreshSessions: "Sitzungsbeobachtungen aktualisieren",
  nativeMultiSession: "Native Multi-Session-Steuerung öffnen",
  lifecycleTitle: "Sitzungslebenszyklus",
  noActiveConfiguration: "Keine aktive Konfiguration",
  pasteConfiguration:
    "Keine aktive Konfiguration. Fügen Sie auf der Einstellungsseite eine INI-Datei ein oder rufen Sie sie über Fetch von einem Provider ab.",
  noMatchingProfiles: "Keine passenden verwendbaren Profile.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 Profile wird bei der Suche angezeigt."
      : `${count} Profile werden bei der Suche angezeigt.`,
  currentAccountGroup: (account: string) => `Dieses Konto (${account})`,
  otherAccountsGroup: "Andere Konten",
  switchProfile: (name: string) => `Rolle zu ${name} wechseln`,
  enterSession: (name: string) => `Zur Sitzung ${name} wechseln`,
  switchAlreadyStarting: (name: string) =>
    `Ein Wechsel zu ${name} wird bereits gestartet. Warten Sie, bis er abgeschlossen ist.`,
  sessionRemaining: (span: string) => `noch ${span}`,
  sessionParentClosed:
    "Die Sitzung, von der aus dies erreicht wurde, ist nicht geöffnet",
  sessionInferredProfile: "abgeleitet",
  sessionInferredProfileHelp:
    "Dieses Profil ist das einzige in der aktuell gültigen Konfiguration, das auf diese Identität passt. Es wurde nicht durch einen aufgezeichneten Wechsel bestätigt.",
  runningSessionsGroup: "Offene Sitzungen",
  nativeFallback: (code: string) =>
    `Natives/manuelles Ausweichverfahren erforderlich: ${code}.`,
  manualSwitchRole:
    "Öffnen Sie AWS Switch Role manuell und prüfen Sie Source, Konto und IAM-Rolle.",
  switchSubmitted: "Der Rollenwechsel wurde in der AWS Console abgesendet.",
  switchSubmittedInNewTab:
    "Es war kein AWS Console-Tab geöffnet, daher wurde einer geöffnet und der Wechsel dort abgesendet.",
  noConsoleTab:
    "Es konnte keine AWS-Console-Seite geöffnet werden. Öffnen Sie die Console und versuchen Sie es erneut.",
  noSourceSession:
    "Die Sitzung, von der aus dieser Wechsel erfolgt, ist nicht geöffnet. Eine Multi-Session-Console beantwortet einen Wechsel nur aus dieser Sitzung. Öffnen Sie deren Tab und versuchen Sie es erneut.",
  identityCenterUnavailable:
    "Identity Center konnte diese Sitzung nicht ausstellen. Prüfen Sie die Verbindung zu Identity Center und versuchen Sie es dann erneut.",
  noConnection:
    "Die sso-session dieses Profils hat keine Verbindung (Provider). Fügen Sie auf der Einstellungsseite unter Provider eine hinzu.",
  projectListUnreadable:
    "Die Liste Ihrer AWS-Projekte konnte nicht gelesen werden. Melden Sie sich bei AWS an und drücken Sie dann erneut darauf.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center verlangt eine Anmeldung, daher wurde ein Genehmigungsfenster geöffnet. Genehmigen Sie es dort, danach wird ${name} geöffnet.`,
  sessionLimitReached:
    "AWS hat das Limit gleichzeitiger Sitzungen erreicht (fünf, einschließlich der Sitzung, mit der Sie angemeldet sind). Melden Sie eine davon ab und wechseln Sie dann.",
  switchUnauthorized:
    "AWS hat geantwortet, dass die Sitzung, von der dieser Wechsel erfolgte, diese Rolle möglicherweise nicht annehmen darf. Prüfen Sie source_profile des Profils oder öffnen Sie eine Sitzung, die sie annehmen kann.",
  endpointUnanswered:
    "AWS hat auf diesen Wechsel nie geantwortet. Das ist keine Ablehnung – solche kommen umgehend und mit Worten –, prüfen Sie also die Verbindung und versuchen Sie es erneut.",
  multiSessionRequiredNotice:
    "In dieser AWS Console ist Multi-Session deaktiviert. Diese Erweiterung setzt sie voraus, daher kann keine Rolle gewechselt werden, bis sie aktiviert ist.",
  multiSessionRequired:
    "In dieser AWS Console ist Multi-Session deaktiviert. Diese Erweiterung setzt sie voraus, daher wurde der Wechsel nicht durchgeführt. Öffnen Sie die AWS-Steuerung über „Sitzungsdetails“ auf der Einstellungsseite und aktivieren Sie sie dort.",
  nativeFormFailure:
    "Der Rollenwechsel konnte nicht abgesendet werden. Verwenden Sie den nativen AWS-Ablauf.",
  observationsLoaded: "Sitzungsbeobachtungen geladen.",
  noObservedSessions: "Keine Sitzungen beobachtet.",
  unknown: "unbekannt",
  unmatchedIdentity: "Nicht zugeordnete oder mehrdeutige AWS-Identität",
  sessionHere: "Der Tab, auf dem Sie sich befinden",
  shareConsoleUrl: "Teilen-URL kopieren",
  shareConsoleUrlCopied:
    "Die URL wurde ohne ihren Slot kopiert. AWS führt jeden, der sie öffnet, in die eigene Sitzung.",
  shareConsoleUrlFailure: (url: string) =>
    `Die Zwischenablage konnte nicht beschrieben werden. Kopieren Sie diese URL von Hand: ${url}`,
  deadEndChooseRole: "Wählen Sie rechts eine Rolle, um diesen Link zu öffnen",
  returnToBasis: "Zurück zur Basis",
  returnToBasisHelp:
    "Verlässt die Rolle und kehrt zu der Identität zurück, aus der sie angenommen wurde.",
  returnToBasisFailure:
    "Zurück zur Basis nicht möglich. Verwenden Sie den eigenen Rückwechsel der Console.",
  sessionMatchConfidence: {
    confirmed: "Bestätigt",
    "unique-inferred": "Eindeutig abgeleitet",
  },
  sessionLoading: "Sitzungsbeobachtungen werden geladen…",
  sessionFailure:
    "Sitzungsbeobachtungen fehlgeschlagen; verwenden Sie das native AWS-Menü.",
  sessionFallback:
    "Ein manuelles Ausweichverfahren ist in einem unterstützten AWS-Console-Tab verfügbar.",
  nativeEnableGuidance:
    "Aktivieren Sie Multi-Session über die native AWS-Steuerung und aktualisieren Sie dann.",
  nativeEnableFallback:
    "Öffnen Sie das native AWS-Kontomenü und aktivieren Sie Multi-Session manuell.",
  verifyingNative: "Die native AWS-Oberfläche wird geprüft…",
  configurationLoading: "Konfiguration wird geladen…",
  configurationLoaded: "Konfiguration geladen.",
  configurationUnreadable:
    "Die gespeicherte Konfiguration konnte nicht gelesen werden. Öffnen Sie dieses Fenster in einem Moment erneut – es wurde nichts gelöscht.",
  configurationUnable: "Konfiguration kann nicht geladen werden.",
  activeRevision: (revision: number, mode: string) =>
    `Aktive Revision ${revision} · Modus ${mode}`,
  noActiveRevision: "Keine aktive Revision",
  sameAccountDialogTitle:
    "Eine andere Rolle des Kontos, in dem Sie sich befinden",
  sameAccountDialogMessage:
    "Die Sitzung schließen, die Sie gerade ansehen, und dorthin wechseln? Ihre offenen Seiten werden in die neue Sitzung übernommen, und die Anzahl der Sitzungen wächst nicht. Hinzufügen öffnet sie wie bisher zusätzlich.",
  sameAccountDialogRemember: "Diese Auswahl merken",
  sameAccountDialogRememberHelp:
    "Sie können sie später auf der Einstellungsseite ändern.",
  sameAccountDialogAdd: "Zusätzlich öffnen",
  sameAccountDialogMove: "Schließen und wechseln",
};
