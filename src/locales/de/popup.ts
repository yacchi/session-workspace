import type { PopupCopy } from "../en/popup";

export const popupCopyDe: PopupCopy = {
  openSettings: "Einstellungsseite öffnen",
  statusConnectedFor: (span: string) => `Verbunden (noch ${span})`,
  statusPortalBroken:
    "AWS-Zugriffsportal nicht verfügbar (in den Einstellungen auf OIDC umstellen)",
  statusConnecting: "Verbindung wird hergestellt…",
  statusAuth: "Anmeldung abgelaufen (Rolle wählen, um sich erneut anzumelden)",
  statusAuthPortal: "Anmeldung erforderlich (Rolle wählen, um sich anzumelden)",
  statusNotConnected:
    "Nicht verbunden (auf der Einstellungsseite auf „Verbinden“ klicken)",
  statusFetchFailed: "Abruf der Einstellungen fehlgeschlagen",
  statusProjectSignedOut: "Nicht bei Projekten angemeldet",
  statusUnreadable: "Status nicht verfügbar",
  statusUpdateRequired:
    "Synchronisierte Daten stammen von einer neueren Version. Erweiterung aktualisieren.",
  portalOfferAdd: "Dieses Portal kann als Provider hinzugefügt werden",
  searchProfiles: "Verwendbare Profile suchen",
  searchPlaceholder: "Profil, Rolle oder Konto",
  profileOrderLabel: "Sortierung",
  profileOrderNames: {
    name: "Nach Name",
    usage: "Meistgenutzt",
    priority: "Nach sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Nach Tag filtern",
  initialSelection: "Anfangsauswahl",
  sessionDetails: "Sitzungsdetails",
  sessionWorkspace: "Session Workspace",
  refreshSessions: "Sitzungen aktualisieren",
  nativeMultiSession: "Multi-Session-Einstellungen von AWS öffnen",
  lifecycleTitle: "Sitzungslebenszyklus",
  noActiveConfiguration: "Keine aktive Konfiguration",
  pasteConfiguration:
    "Keine aktive Konfiguration. Fügen Sie auf der Einstellungsseite eine INI-Datei ein oder rufen Sie sie von einem Provider ab.",
  noMatchingProfiles: "Keine passenden verwendbaren Profile.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 Profil wird bei der Suche angezeigt."
      : `${count} Profile werden bei der Suche angezeigt.`,
  noProfileWithAllTags: "Kein Profil hat alle ausgewählten Tags.",
  matchesOutsideTags: (count: number) =>
    count === 1
      ? "1 Profil passt außerhalb der ausgewählten Tags."
      : `${count} Profile passen außerhalb der ausgewählten Tags.`,
  currentAccountGroup: (account: string) => `Dieses Konto (${account})`,
  otherAccountsGroup: "Andere Konten",
  switchProfile: (name: string) => `Rolle zu ${name} wechseln`,
  enterSession: (name: string) => `Zur Sitzung ${name} wechseln`,
  switchAlreadyStarting: (name: string) =>
    `Ein Wechsel zu ${name} wird bereits gestartet. Warten Sie, bis er abgeschlossen ist.`,
  sessionRemaining: (span: string) => `noch ${span}`,
  sessionParentClosed:
    "Die Sitzung, aus der Sie gewechselt haben, ist nicht geöffnet",
  sessionInferredProfile: "abgeleitet",
  sessionInferredProfileHelp:
    "Das einzige Profil in der aktuellen Konfiguration, das zu dieser Sitzung passt. Nicht durch einen aufgezeichneten Wechsel bestätigt.",
  runningSessionsGroup: "Offene Sitzungen",
  nativeFallback: (code: string) =>
    `Wechsel hier nicht möglich. Verwenden Sie Switch Role in der AWS Console (${code}).`,
  manualSwitchRole:
    "Öffnen Sie Switch Role in der AWS Console, prüfen Sie Quelle, Konto und IAM-Rolle und wechseln Sie dann.",
  switchSubmitted: "Der Rollenwechsel wurde in der AWS Console abgesendet.",
  switchSubmittedInNewTab:
    "Es war kein AWS-Console-Tab geöffnet, daher wurde für den Wechsel ein neuer geöffnet.",
  noConsoleTab:
    "Die AWS Console konnte nicht geöffnet werden. Öffnen Sie sie und versuchen Sie es erneut.",
  noSourceSession:
    "Die Sitzung, aus der Sie wechseln, ist nicht geöffnet. Öffnen Sie ihren Tab und versuchen Sie es erneut.",
  identityCenterUnavailable:
    "Von IAM Identity Center konnten keine Anmeldeinformationen abgerufen werden. Prüfen Sie die Verbindung auf der Einstellungsseite und versuchen Sie es erneut.",
  noConnection:
    "Die sso-session dieses Profils hat keinen Provider. Fügen Sie auf der Einstellungsseite unter Provider einen hinzu.",
  projectListUnreadable:
    "Ihre AWS-Projekte konnten nicht gelesen werden. Melden Sie sich bei AWS an und versuchen Sie es erneut.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Ein Anmeldefenster für IAM Identity Center wurde geöffnet. Bestätigen Sie die Anmeldung dort, dann wird ${name} geöffnet.`,
  sessionLimitReached:
    "AWS erlaubt fünf Sitzungen gleichzeitig, einschließlich der, mit der Sie angemeldet sind. Melden Sie sich von einer ab und wechseln Sie dann.",
  switchUnauthorized:
    "Laut AWS darf die Sitzung, aus der Sie wechseln, diese Rolle nicht übernehmen. Prüfen Sie source_profile des Profils oder öffnen Sie eine Sitzung, die sie übernehmen kann.",
  endpointUnanswered:
    "AWS hat auf den Wechsel nicht geantwortet. Prüfen Sie Ihre Netzwerkverbindung und versuchen Sie es erneut.",
  multiSessionRequiredNotice:
    "In dieser AWS Console ist Multi-Session deaktiviert. Aktivieren Sie sie, um Rollen zu wechseln.",
  multiSessionRequired:
    "In dieser AWS Console ist Multi-Session deaktiviert, daher wurde die Rolle nicht gewechselt. Öffnen Sie auf der Einstellungsseite „Sitzungsdetails“ und aktivieren Sie Multi-Session.",
  nativeFormFailure:
    "Der Rollenwechsel konnte nicht abgesendet werden. Verwenden Sie Switch Role in der AWS Console.",
  observationsLoaded: "Sitzungen geladen.",
  noObservedSessions: "Keine offenen Sitzungen.",
  unknown: "unbekannt",
  unmatchedIdentity: "Kein passendes Profil",
  sessionHere: "Der Tab, auf dem Sie sich befinden",
  shareConsoleUrl: "URL zum Teilen kopieren",
  shareConsoleUrlCopied:
    "URL kopiert. Wer sie öffnet, landet in der eigenen Sitzung.",
  shareConsoleUrlFailure: (url: string) =>
    `Kopieren in die Zwischenablage nicht möglich. Kopieren Sie diese URL selbst: ${url}`,
  deadEndChooseRole: "Wählen Sie rechts eine Rolle, um diesen Link zu öffnen",
  returnToBasis: "Zurückwechseln",
  returnToBasisHelp:
    "Diese Rolle verlassen und zur ursprünglichen Anmeldung (Benutzer oder Rolle) zurückkehren.",
  returnToBasisFailure:
    "Zurückwechseln nicht möglich. Wechseln Sie in der AWS Console zurück.",
  sessionMatchConfidence: {
    confirmed: "Bestätigt",
    "unique-inferred": "Abgeleitet",
  },
  sessionLoading: "Sitzungen werden geladen…",
  sessionFailure:
    "Sitzungen konnten nicht geladen werden. Verwenden Sie das Kontomenü der AWS Console.",
  sessionFallback:
    "Sie können Rollen in einem AWS-Console-Tab von Hand wechseln.",
  nativeEnableGuidance:
    "Aktivieren Sie Multi-Session in der AWS Console und aktualisieren Sie dann.",
  nativeEnableFallback:
    "Öffnen Sie das Kontomenü der AWS Console und aktivieren Sie dort Multi-Session.",
  verifyingNative: "AWS Console wird geprüft…",
  configurationLoading: "Konfiguration wird geladen…",
  configurationLoaded: "Konfiguration geladen.",
  configurationUnreadable:
    "Die gespeicherte Konfiguration konnte nicht gelesen werden. Öffnen Sie dieses Fenster gleich noch einmal. Es wurde nichts gelöscht.",
  configurationUnable: "Konfiguration kann nicht geladen werden.",
  activeRevision: (revision: number, mode: string) =>
    `Aktive Revision ${revision} · Modus ${mode}`,
  noActiveRevision: "Keine aktive Revision",
  sameAccountDialogTitle: "Eine andere Rolle in diesem Konto",
  sameAccountDialogMessage:
    "Diese Sitzung schließen und die Rolle an ihrer Stelle öffnen? Ihre offenen Seiten wechseln in die neue Sitzung, und die Anzahl der Sitzungen bleibt gleich. „Zusätzlich öffnen“ öffnet sie als weitere Sitzung.",
  sameAccountDialogRemember: "Diese Auswahl merken",
  sameAccountDialogRememberHelp:
    "Sie können sie später auf der Einstellungsseite ändern.",
  sameAccountDialogAdd: "Zusätzlich öffnen",
  sameAccountDialogMove: "Schließen und wechseln",
};
