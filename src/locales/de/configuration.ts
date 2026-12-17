import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyDe: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minuten vor Ablauf für die Erneuerung",
  renewBeforeMinutesHelp:
    "AWS legt fest, wann eine Sitzung abläuft. Wählen Sie, wie viele Minuten vorher sie erneuert wird.",
  renewalNoticeSecondsLabel: "Anzeigedauer in Sekunden",
  renewalNoticeSecondsHelp:
    "Bei 0 bleibt der Hinweis sichtbar, bis Sie ihn schließen.",
  autoRefreshLabel: "Intervall für den automatischen Abruf",
  autoRefreshHelp:
    "Wie lange bis zum nächsten Abruf gewartet wird. Gilt für jeden Provider.",
  autoRefreshDetail:
    "Abgerufen werden nur Provider, deren Intervall abgelaufen ist, und zwar wenn Sie einen AWS-Console-Tab, das Popup oder die Einstellungsseite öffnen. Solange nichts davon geöffnet ist, wird nichts abgerufen.",
  autoRefreshNames: {
    "0": "Aus",
    "15": "15 Minuten",
    "60": "1 Stunde",
    "360": "6 Stunden",
    "1440": "24 Stunden",
  },
  effectiveIntro:
    "Die Profile, die jetzt verwendet werden: jeder aktivierte Provider und die Konfigurationsdatei, durch das Skript verarbeitet. Ein Profil, das hier nicht aufgeführt ist, wird nicht verwendet.",
  effectiveRefresh: "Aktualisieren",
  effectiveEmpty:
    "Noch keine Konfiguration aktiv. Rufen Sie Daten von einem Provider ab oder aktivieren Sie die Konfigurationsdatei.",
  effectiveRevision: (revision: string) => `Konfigurationsrevision ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} von ${total} Profilen wechselbar`,
  effectiveNotSwitchable:
    "Es gibt kein Profil zum Wechseln, daher kann mit dieser Konfiguration keine Rolle gewechselt werden.",
  effectiveFilter: "Profile filtern",
  effectiveColumnsSummary: "Angezeigte Spalten",
  effectiveFilterHelp:
    "Filtert nach Profilname, Konto, Rolle, Provider und Tags. Trennen Sie Wörter durch Leerzeichen, um nur Profile anzuzeigen, auf die alle zutreffen.",
  effectiveFilterEmpty: "Kein Profil entspricht dem Filter.",
  effectiveNoProfiles:
    "Das Skript hat keine Profile zurückgegeben. Prüfen Sie, was abgerufen wurde oder wie das Skript Profile filtert.",
  columnProfile: "Profil",
  columnDisplay: "Anzeigename",
  columnAccountRole: "Konto / Rolle",
  columnAccountName: "Kontoname",
  columnColor: "Farbe",
  columnTags: "Tags",
  columnOrigin: "Herkunft",
  columnRenew: "Auto-Erneuerung",
  columnUses: "Nutzungen",
  columnUsesHelp: "Anzahl der Wechsel aus dem Popup auf diesem Gerät",
  columnUsable: "Verwendbar",
  effectiveOriginManual: "Konfigurationsdatei",
  effectiveOriginDerived: "Vom Skript erzeugt",
  effectiveOriginMultiple: (names: string) => `Mehrere Provider: ${names}`,
  effectiveOriginUnknown: (id: string) => `Unbekannter Provider (${id})`,
  effectiveRenewOn: "An",
  effectiveRenewOff: "Aus",
  effectiveUsable: "Verwendbar",
  effectiveUnusable: "Nicht verwendbar",
  effectiveBase: "Ausgangsprofil (kein Wechselziel)",
  effectiveSortBy: (column: string) => `Sortieren nach ${column}`,
  effectiveResizeColumn: (column: string) => `Breite der Spalte ${column}`,
  effectiveResetWidths: "Spaltenbreiten zurücksetzen",
  effectiveShowAll: (shown: string, total: string) =>
    `${shown} angezeigt. Alle ${total} anzeigen`,
  effectiveNoColor: "Keine Farbe gesetzt",
  effectiveColorOwn: "im Profil gesetzt",
  effectiveFromTag: (tag: string) => `aus Tag ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, aus Tag ${tag}`,
  effectiveNoAccountName: "Kein Kontoname",
  effectiveNoDisplayName: "Kein Anzeigename",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnosen, die keinem Profil zugeordnet sind",
  effectiveFailed: "Die wirksame Konfiguration konnte nicht gelesen werden.",
  scriptSavedWithProvider:
    "JavaScript, das aus dem Abgerufenen und der Konfigurationsdatei die Profile zum Rollenwechsel erzeugt und festlegt, was das Popup anzeigt. Farben, Filter und Anzeigenamen ändern Sie hier. Alle Provider nutzen ein gemeinsames Skript. Zu Beginn ist das Standardskript eingerichtet.",
  manualHelp:
    "Geänderte Einstellungen, Provider von IAM Identity Center und Tag-Regeln, als INI geschrieben. Beim Aktivieren werden die anderen Bereiche aktualisiert, und Änderungen dort werden hier eingetragen. Eine INI im AESR-Format funktioniert unverändert. Sie wird zusammen mit jedem aktivierten Provider durch das Skript verarbeitet.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Konfiguration aktivieren",
  manualDiagnosticLine: (line: string) => `Zeile ${line}:`,
  manualValidating: "Konfiguration wird geprüft…",
  manualActivated: "Konfiguration aktiviert.",
  manualRejected: "Die Konfiguration enthält Fehler und wurde nicht aktiviert.",
  manualNoUsableProfile:
    "Es gibt kein Profil, das aktiviert werden könnte. Ein Abschnitt [sso-session] allein lässt sich nicht aktivieren; ergänzen Sie einen Abschnitt [profile …], der ihn verwendet.",
  manualFailed: "Die Aktivierung der Konfiguration ist fehlgeschlagen.",
  fieldInvalid: (label: string) => `${label} ist ungültig.`,
  originsRevoked:
    "Angemeldet, aber die Erweiterung darf AWS nicht erreichen. Klicken Sie auf „Verbinden“, um den Zugriff wieder zu erlauben.",
  notConnectedYet:
    "Noch nicht verbunden. Klicken Sie auf „Verbinden“, erlauben Sie den Zugriff auf AWS und melden Sie sich an.",
  diagnosticsTitle: "Diagnosen",
  diagnosticsClear: "Diagnosen löschen",
  diagnosticsRefresh: "Diagnosen aktualisieren",
  diagnosticsEmpty: "Keine Diagnoseereignisse.",
  rejectionTitle: "Details zur abgelehnten Konfiguration",
  rejectionEmpty: "Keine abgelehnte Konfiguration.",
  severityLabel: (severity: string) =>
    ({ error: "Fehler", warning: "Warnung", info: "Info" })[
      severity.toLowerCase()
    ] ?? "Diagnose",
  sectionStorage: "Synchronisierung der Konfiguration",
  storageIntro:
    "Legen Sie fest, ob die Einstellungen nur in diesem Browser bleiben oder per Chrome sync mit Ihren anderen Geräten synchronisiert werden. Diese Wahl selbst wird nicht synchronisiert.",
  storageSynced:
    "Synchronisiert werden: Provider-Definitionen, Anzeigeeinstellungen, die Konfigurationsdatei und das Skript.",
  storageNotSynced:
    "Nicht synchronisiert werden: Anmeldeinformationen (das Zugriffstoken, das OIDC-Client-Secret, die temporären AWS-Anmeldeinformationen), Diagnosen, die Sitzungsliste, laufende Rollenwechsel, der Status der automatischen Erneuerung, die Position des Genehmigungsfensters, der zuletzt auf der Einstellungsseite geöffnete Bereich und die von S3 abgerufene Konfiguration (sie kann anhand der Provider-Definition erneut abgerufen werden).",
  storageMode: "Speicherort",
  storageModeNames: {
    local: "Nur dieser Browser",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Mit „Chrome sync“ werden die Einstellungen mit Ihren anderen Geräten synchronisiert, die mit demselben Chrome-Profil angemeldet sind.",
  storageApply: "Speicherort ändern",
  storageSwitchedToSync:
    "Auf Chrome sync umgestellt; die aktuellen Einstellungen wurden synchronisiert.",
  storageSwitchedToLocal:
    "Auf „Nur dieser Browser“ umgestellt. Die synchronisierten Einstellungen wurden in diesen Browser kopiert und bleiben für Ihre anderen Geräte in Chrome sync erhalten.",
  storageSwitchFailed: "Das Ändern des Speicherorts ist fehlgeschlagen.",
  storageBudgetTitle: "Nutzung der Synchronisierung",
  storageBudgetItem: "Element",
  storageBudgetSize: "Komprimierte Größe",
  storageBudgetState: "Status",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Insgesamt ${used} von ${budget} belegt (Limit von Chrome sync: ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Konfigurationsdatei",
    "configuration.script": "Skript",
    "configuration.provider.settings": "Provider-Definitionen",
    "settings.ui": "Anzeigeeinstellungen",
  },
  storageStateNames: {
    synced: "Synchronisiert",
    "local-mode": "Nur dieser Browser",
    pending:
      "Noch nicht synchronisiert (Speicher für die Synchronisierung nicht voll)",
    "too-large": "Zu groß für die Synchronisierung; lokal gespeichert",
    "quota-exceeded":
      "Nicht synchronisiert: kein Speicher für die Synchronisierung frei",
    absent: "Nicht gesetzt",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Nicht synchronisiert, weil kein Speicher für die Synchronisierung frei ist (insgesamt ${used} von ${budget}). Belegt wird er durch ${filled}.`,
  storageQuotaNothingStored:
    "Daten, die nicht von dieser Erweiterung stammen (von anderen Erweiterungen oder Geräten geschrieben)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Einige Einträge konnten nicht synchronisiert werden und sind nur in diesem Browser gespeichert: ${detail}`,
  storageRemoteChanged:
    "Die Einstellungen wurden auf einem anderen Gerät geändert, daher wurde diese Seite aktualisiert.",
  storageLocalTitle: "Nur auf diesem Gerät gespeichert",
  storageLocalSource: "Abgerufene Quelldaten",
  storageLocalCache: "Konfiguration aus dem Skript (Cache)",
  storageLastRun: (when: string) => `Letzte Skriptausführung: ${when}`,
  storageNeverRun: "Das Skript wurde noch nicht ausgeführt.",
  storageCacheStale: (code: string, when: string) =>
    `Das Skript schlägt seit ${when} fehl (${code}). Verwendet wird die Konfiguration aus seinem letzten erfolgreichen Lauf.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Speichern",
  scriptUnsaved:
    "Sie haben ungespeicherte Änderungen. Sie werden wirksam, wenn Sie speichern.",
  scriptSaveNeedsTrial:
    "Führen Sie zuerst „Ohne Speichern testen“ aus. Sobald das mit den Daten auf diesem Gerät gelingt, können Sie speichern.",
  scriptRestoreDefault: "Auf das Standardskript zurücksetzen",
  scriptRestoreDefaultHelp:
    "Verwirft Ihre Änderungen und stellt das Standardskript wieder her.",
  scriptRestoreConfirm:
    "Ihre Änderungen verwerfen und das Standardskript wiederherstellen?",
  scriptIsDefault: "Dies ist noch das Standardskript.",
  scriptTypesTitle: "Typreferenz",
  scriptTypesHelp:
    "Die Typen der Quellen, die Ihr Skript erhält, und der Profile, die es zurückgibt. Legen Sie diese Datei neben Ihr Skript, damit Ihr Editor Vervollständigung anbietet.",
  scriptTypesFile: (path: string) => `Mitgelieferte Datei: ${path}`,
  assistantEntry: "Mit KI schreiben",
  assistantTarget: (name: string) => `Anfrage zu: ${name}`,
  aiMessageHelp:
    "„KI-Agenten fragen“ kopiert eine Anfrage; fügen Sie sie in einen KI-Agenten ein. Diese Seite beantwortet den Agenten, während er arbeitet. Der Agent liest die aktuellen Einstellungen und fragt Sie mit Beispielen, was Sie ändern möchten. Antworten Sie ihm dort. Er kann Konfigurationsdateien und Skripte prüfen und in der Vorschau zeigen, Ihnen seine Vorschläge anzeigen und die Provider erneut abrufen. Eigene Vorschläge übernimmt er nur, solange „KI übernehmen lassen“ eingeschaltet ist; sonst wird nichts gespeichert oder aktiviert, bis Sie es übernehmen. „Nachricht kopieren“ kopiert eine Nachricht mit den Typen, dem aktuellen Skript und der Form Ihrer Eingaben, die Sie in eine KI wie Claude Code oder claude.ai einfügen können.",
  aiMessageIncludeValues: "Die tatsächlichen Eingabewerte einbeziehen",
  aiMessageValuesOff:
    "Die Nachricht enthält nur Art und Anzahl der Quellen sowie Form und Anzahl der Konfigurationsdatei und der wirksamen Konfiguration. Schlüsselnamen sind nur für bekannte Schlüssel enthalten (AWS-Konfigurationsschlüssel und die Schlüssel dieser Erweiterung); andere Schlüssel werden nur gezählt. Profilnamen, Werte, Details zu fehlgeschlagenen Vorschauen und Diagnosemeldungen sind nicht enthalten; dasselbe gilt für die Vorschauergebnisse und den Kontext, die der Agent erhält. Das aktuelle Skript ist unverändert enthalten. Die Nachricht und was der Agent erhält, gehen an den externen Dienst, in den Sie sie einfügen.",
  aiMessageValuesOn:
    "Tatsächliche Werte wie Konto-IDs, Rollennamen, Start-URLs, Profilnamen und der Text der Konfigurationsdatei sind in der Nachricht und in dem enthalten, was der Agent erhält. Beides geht an den externen Dienst, in den Sie es einfügen.",
  aiMessageCopy: "Nachricht kopieren",
  aiMessageCopied: "Nachricht kopiert.",
  aiMessageCopyFailed: "Die Nachricht konnte nicht kopiert werden.",
  aiAgentButton: "KI-Agenten fragen",
  aiAgentStop: "Stopp",
  aiAgentWaiting:
    "Wartet. Die Anfrage wurde kopiert: Fügen Sie sie in einen KI-Agenten ein. Verbindungsfehler in der Browserkonsole sind normal, bis sich der Agent verbindet.",
  aiAgentConnected: (kind: string) => `Verbunden. Letzte Anfrage: ${kind}.`,
  aiAgentIdle:
    "Die Verbindung zum Agenten ist abgebrochen. Bitten Sie den Agenten, seine Verbindung zu prüfen und sie erneut zu starten, falls sie beendet wurde.",
  aiAgentKinds: {
    context: "Lesen der Einstellungen",
    inspect: "Prüfen der Eingaben",
    preview: "Ausführen einer Vorschau",
    refresh: "Abrufen der Provider",
    apply: "Übernehmen eines Vorschlags",
  },
  aiAgentStopped: "Angehalten.",
  aiAgentExpired: (minutes: number) =>
    `Nach ${minutes} Minuten ohne Aktivität angehalten. Klicken Sie auf „Empfang fortsetzen“, um weiterzumachen.`,
  aiAgentReplaced: "Durch eine neue Anfrage ersetzt.",
  aiAgentResume: "Empfang fortsetzen",
  aiAgentResumed: "Wieder empfangsbereit.",
  aiAgentReloaded:
    "Die Seite wurde neu geladen, daher wurde der Empfang beendet. Klicken Sie auf „Empfang fortsetzen“, um mit derselben Anfrage weiterzumachen; Sie müssen sie nicht erneut einfügen.",
  aiAgentRefused:
    "Das Programm an diesem Port hat diese Seite abgelehnt oder gehört nicht zu dieser Anfrage. Es kann von einer früheren Anfrage übrig sein oder ein anderes Programm sein. Geben Sie dem Agenten die neue Anfrage, oder prüfen Sie, ob er die aktuelle verwendet.",
  aiAgentCopyFailed:
    "Die Anfrage konnte nicht kopiert werden, daher wartet kein Agent.",
  aiAgentPendingTitle: "Vorschlag der KI (noch nicht übernommen)",
  aiAgentPendingNote:
    "Beim Übernehmen wird die Konfigurationsdatei aktiviert, und Einstellungen, Provider und Skript werden gespeichert, mit denselben Prüfungen wie beim eigenen Speichern. Beim Übernehmen von Providern kann nach der Erlaubnis gefragt werden, auf ihre Quellen zuzugreifen. „Alle übernehmen“ übernimmt in dieser Reihenfolge: Konfigurationsdatei, Einstellungen, Provider, Skript.",
  aiProposalItems: {
    manualIni: "Konfigurationsdatei",
    settings: "Einstellungen",
    providers: "Provider",
    script: "Skript",
  },
  aiProposalDiff: (item: string) =>
    `${item}: Änderungen gegenüber dem Editor (+ hinzugefügt, - entfernt)`,
  aiPlanDiff: (item: string) =>
    `${item}: Änderungen gegenüber den aktuellen Werten (+ hinzugefügt, ~ geändert, - entfernt)`,
  aiSettingsNone: "Keine Änderung an den Einstellungen.",
  aiProvidersNone:
    "Es werden keine Provider hinzugefügt, entfernt oder geändert.",
  aiProvidersEffect:
    "Die wirksame Konfiguration ändert sich erst, wenn die Provider erneut abgerufen werden. Beim Übernehmen werden sie nicht abgerufen.",
  aiPlanFailed: (code: string) => `Prüfungen nicht bestanden: ${code}`,
  aiPlanUnavailable:
    "Die Änderungen gegenüber den aktuellen Werten konnten nicht ermittelt werden.",
  aiProposalSame: "Entspricht dem Editor.",
  aiEffectiveTitle: "Änderungen an der wirksamen Konfiguration",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount} (verwendbar ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone:
    "Es werden keine Profile hinzugefügt, entfernt oder geändert.",
  aiEffectiveUnavailable: "Die Änderungen konnten nicht ermittelt werden.",
  aiAdoptItem: {
    manualIni: "Konfigurationsdatei übernehmen",
    settings: "Einstellungen übernehmen",
    providers: "Provider übernehmen",
    script: "Skript übernehmen",
  },
  aiAdoptAll: "Alle übernehmen",
  aiAdopting: "Wird übernommen…",
  aiAdopted: (item: string) => `${item} übernommen.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item} wurde nicht übernommen: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} wurde nicht übernommen, weil die Konfigurationsdatei nicht übernommen werden konnte.`,
  aiAgentDiscard: "Verwerfen",
  aiSignInRequest: (name: string) =>
    `Die KI wartet darauf, dass Sie sich bei „${name}“ anmelden, damit sie ihn erneut abrufen kann.`,
  aiSignInButton: "Anmelden",
  aiDelegateLabel: "KI übernehmen lassen",
  aiDelegateNote:
    "Solange dies eingeschaltet ist, kann die KI ihre Vorschläge übernehmen, ohne Sie zu fragen. Nicht selbst übernommen werden: ein Provider, der eine Erlaubnis braucht, die Sie nicht erteilt haben, das Hinzufügen oder Löschen eines Providers und eine Änderung daran, woher ein Provider liest (Typ, Quellen, S3-URL, IAM-Identity-Center-Instanz oder Endpunkt). Diese bleiben ausstehend, bis Sie sie übernehmen. Die Option schaltet sich aus, wenn die Verbindung endet oder abbricht, und wird nicht gespeichert.",
  aiAgentActed: (message: string) => `Von der KI erledigt: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} braucht einen Zugriff, den Sie noch nicht erteilt haben, und ist deshalb ausstehend. Klicken Sie auf „Provider übernehmen“, um fortzufahren.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} fügt einen Provider hinzu, löscht einen oder ändert, woher einer liest, deshalb hat die KI es Ihnen überlassen. Klicken Sie auf „Provider übernehmen“, um es zu übernehmen.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `Die KI hat die Provider erneut abgerufen (${succeeded} von ${total} erfolgreich).`,
  previewRun: "Ohne Speichern testen",
  previewResultsTitle: "Ergebnis des Probelaufs",
  previewNoProfiles:
    "Dieser Lauf hat keine Profile erzeugt. Prüfen Sie die Filterung im Skript oder die abgerufenen Daten.",
  previewRunning: "Vorschau wird ausgeführt…",
  previewNotSaved:
    "Dies ist eine Vorschau. Das Skript wurde nicht gespeichert, und die aktive Konfiguration hat sich nicht geändert.",
  previewSucceeded: "Vorschau abgeschlossen. Nichts wurde gespeichert.",
  previewFailed: "Die Vorschau ist fehlgeschlagen. Nichts wurde gespeichert.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Von der Sandbox gemeldet: ${detail}`,
  previewNoDetail: "Keine weiteren Angaben von der Sandbox.",
  previewSources: (names: string) => `Verwendete Quellen: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "Hier ist eine Aktion von Ihnen nötig.",
    SCRIPT_SYNTAX_INVALID:
      "Das Skript konnte nicht geladen werden (Syntaxfehler).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "Skripte können import, eval und Function nicht verwenden.",
    SCRIPT_INPUT_OVERSIZED: "Die Eingabe überschreitet das Größenlimit.",
    SCRIPT_OUTPUT_INVALID:
      "Das Skript hat ein Ergebnis im falschen Format zurückgegeben.",
    SCRIPT_OUTPUT_OVERSIZED:
      "Das Skript hat ein zu großes Ergebnis zurückgegeben.",
    SCRIPT_NONDETERMINISTIC:
      "Dieselbe Eingabe ergab unterschiedliche Ergebnisse. Ein Skript muss jedes Mal dasselbe Ergebnis zurückgeben.",
    SCRIPT_TIMEOUT:
      "Das Skript lief länger als 2 Sekunden und wurde abgebrochen. Prüfen Sie es auf eine Endlosschleife oder aufwendige Verarbeitung.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "Die Sandbox konnte nicht vorbereitet werden, daher wurde das Skript nicht ausgeführt.",
    SCRIPT_HOST_UNAVAILABLE:
      "Es konnte keine Seite zum Ausführen des Skripts vorbereitet werden, daher wurde es nicht ausgeführt.",
    SCRIPT_MESSAGE_INVALID: "Von der Sandbox kam eine ungültige Nachricht.",
    SCRIPT_CONTRACT_MISMATCH:
      "Das erste Argument ist die Liste der Quellen; lesen Sie sources[i].text.",
    SCRIPT_SAMPLE_FAILED:
      "Der Lauf mit der Beispieleingabe ist fehlgeschlagen.",
    SCRIPT_RESULT_INVALID:
      "Das Skript hat einen Fehler ausgelöst, oder sein Ergebnis ließ sich nicht als Konfiguration lesen.",
    CONFIGURATION_CHANGED:
      "Die aktive Konfiguration hat sich während der Ausführung des Skripts geändert.",
    CONFIRMATION_REQUIRED: "Eine Bestätigung ist erforderlich.",
    SCRIPT_SOURCE_MISSING:
      "Auf diesem Gerät wurde noch nichts abgerufen. Rufen Sie zuerst von einem Provider ab.",
  } as Record<string, string>,
  save: "Provider speichern",
  connect: "Verbinden",
  reconnect: "Erneut verbinden",
  fetch: "Abrufen / aktualisieren",
  disconnect: "Trennen",
  retryStatus: "Wiederholen",
  script: "Skript",
  preview: "Bereinigtes Beispiel in der Vorschau anzeigen",
  confirm: "Bestätigen und speichern",
  loading: "Wird verarbeitet…",
  success: "Abgeschlossen.",
  empty: "Keine Änderungen.",
  cancelled: "Abgebrochen.",
  failure: "Der Vorgang ist fehlgeschlagen.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "Die Anmeldung beim AWS-Zugriffsportal konnte nicht bestätigt werden. Melden Sie sich an und versuchen Sie es dann erneut.",
    PORTAL_WINDOW_REFUSED:
      "Das Fenster des AWS-Zugriffsportals konnte nicht geöffnet werden.",
    PORTAL_API_BROKEN:
      "Das AWS-Zugriffsportal hat eine unerwartete Antwort geliefert, möglicherweise weil AWS es geändert hat. Sie können vorerst auf der Einstellungsseite zur OIDC-Methode wechseln.",
  },
};
