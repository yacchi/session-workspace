import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyDe: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minuten vor Ablauf für die Erneuerung",
  renewBeforeMinutesHelp:
    "AWS legt fest, wie lange eine Sitzung dauert. Hier legen Sie fest, wie lange vor deren Ende sie erneuert wird.",
  renewalNoticeSecondsLabel: "Anzeigedauer in Sekunden",
  renewalNoticeSecondsHelp:
    "Bei 0 bleibt der Hinweis stehen, bis Sie ihn schließen.",
  autoRefreshLabel: "Intervall für den automatischen Abruf",
  autoRefreshHelp:
    "Wie alt die Konfiguration werden darf (gilt für jeden Provider).",
  autoRefreshDetail:
    "Das Abrufen selbst erfolgt, sobald die Erweiterung benutzt wird – wenn ein AWS-Console-Tab, das Popup oder die Einstellungsseite geöffnet wird – und nur für einen Provider, dessen Abruf überfällig ist. Solange niemand sie benutzt, wird nichts abgerufen.",
  autoRefreshNames: {
    "0": "Aus",
    "15": "15 Minuten",
    "60": "1 Stunde",
    "360": "6 Stunden",
    "1440": "24 Stunden",
  },
  effectiveIntro:
    "Die Profile, die tatsächlich verwendet werden: jeder aktivierte Provider und die manuelle Konfiguration, durch das Skript geschickt. Ein Profil, das hier nicht aufgeführt ist, wird nirgends verwendet.",
  effectiveRefresh: "Aktualisieren",
  effectiveEmpty:
    "Noch keine Konfiguration aktiv. Rufen Sie Daten von einem Provider ab oder aktivieren Sie die manuelle Konfiguration.",
  effectiveRevision: (revision: string) => `Konfigurationsrevision ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} von ${total} Profilen wechselbar`,
  effectiveNotSwitchable:
    "Kein verwendbares Profil zum Wechseln: Mit dieser Konfiguration kann zu keiner Rolle gewechselt werden.",
  effectiveFilter: "Profile filtern",
  effectiveColumnsSummary: "Angezeigte Spalten",
  effectiveFilterHelp:
    "Filtert nach Profilname, Konto, Rolle, Herkunft und Tags. Trennen Sie Begriffe durch Leerzeichen, damit alle zutreffen müssen.",
  effectiveFilterEmpty: "Kein Profil entspricht dem Filter.",
  effectiveNoProfiles:
    "Das Skript hat keine Profile übrig gelassen. Prüfen Sie, was abgerufen wurde, oder die Filterung im Skript.",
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
  effectiveOriginManual: "Manuelle Konfiguration",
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
  effectiveColorOwn: "eigene",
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
    "JavaScript, das Abgerufenes – und was Sie selbst eingegeben haben – in Profile zum Rollenwechsel umwandelt und auch festlegt, wie das Popup aussieht und welche Profile es zeigt. Die Umwandlung übernimmt die Pipeline: Jede Quelle läuft durch sie, daher werden Farben, Filter und Anzeigenamen alle dort festgelegt. Die optionalen Felder controls und visibleProfiles bestimmen die Bedienelemente des Popups und die angezeigten Profile. Das Skript gehört zur Provider-Definition und wird von allen Providern gemeinsam genutzt, nie pro Provider gehalten. Ein Standardskript ist bereits installiert.",
  manualHelp:
    "Fügen Sie eine INI ein und aktivieren Sie sie. Eine INI im AESR-Format können Sie unverändert einfügen. Dies ist kein Provider, sondern steht neben den Providern und ist immer verfügbar. Was Sie hier einfügen, wird zusammen mit allen aktivierten Providern durch das Skript geschickt und ist Teil der wirksamen Konfiguration.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Konfiguration aktivieren",
  manualDiagnosticLine: (line: string) => `Zeile ${line}:`,
  manualValidating: "Konfiguration wird geprüft…",
  manualActivated: "Konfiguration aktiviert.",
  manualRejected: "Die Konfiguration wurde abgelehnt.",
  manualNoUsableProfile:
    "Es gibt kein Profil, das aktiviert werden könnte. Ein Abschnitt [sso-session] allein lässt sich nicht aktivieren; ergänzen Sie einen Abschnitt [profile …], der ihn verwendet.",
  manualFailed: "Die Aktivierung der Konfiguration ist fehlgeschlagen.",
  fieldInvalid: (label: string) => `${label} ist ungültig.`,
  originsRevoked:
    "Angemeldet, aber diese Verbindung darf AWS nicht erreichen. Klicken Sie auf „Verbinden“, um sie wieder zu erlauben.",
  notConnectedYet:
    "Noch nicht verbunden. Beim Klicken auf „Verbinden“ werden die Erlaubnis für den Zugriff auf AWS und die Anmeldung angefragt.",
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
    "Legen Sie fest, ob die Konfiguration nur in diesem Browser bleibt oder Ihnen über Chrome sync auf Ihre anderen Geräte folgt. Diese Wahl gehört zu diesem Browserprofil und wird nie synchronisiert.",
  storageSynced:
    "Synchronisiert werden: Provider-Definitionen, Anzeigeeinstellungen, die manuelle Konfiguration (INI) und das Skript.",
  storageNotSynced:
    "Nie synchronisiert werden: der Laufzeitstatus der Autorisierung (das Zugriffstoken, das OIDC-Client-Secret, die temporären AWS-Anmeldeinformationen), Diagnosen, das Sitzungsregister, ausstehende Übergänge, der Status der automatischen Erneuerung, die Position des Genehmigungsfensters, der Einstellungsbereich, der zuletzt auf dieser Seite geöffnet war, und die von S3 abgerufene Konfiguration (sie wird aus ihrer Definition erneut abgerufen).",
  storageMode: "Speicherort",
  storageModeNames: {
    local: "Nur dieser Browser",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Mit Chrome sync gelten die obigen Einstellungen auf jedem Gerät, das mit demselben Chrome-Profil angemeldet ist.",
  storageApply: "Speicherort ändern",
  storageSwitchedToSync:
    "Auf Chrome sync umgestellt. Die aktuelle Konfiguration wurde hochgeladen.",
  storageSwitchedToLocal:
    "Auf „Nur dieser Browser“ umgestellt. Die synchronisierten Werte wurden in diesen Browser kopiert, und es wird nicht mehr in die Synchronisierung geschrieben. Die synchronisierte Kopie blieb erhalten, damit Ihre anderen Geräte weiterhin funktionieren.",
  storageSwitchFailed: "Das Ändern des Speicherorts ist fehlgeschlagen.",
  storageBudgetTitle: "Nutzung der Synchronisierung",
  storageBudgetItem: "Element",
  storageBudgetSize: "Komprimierte Größe",
  storageBudgetState: "Status",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Insgesamt ${used} von ${budget} belegt (Limit von Chrome sync: ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Manuelle Konfiguration (INI)",
    "configuration.script": "Skript",
    "configuration.provider.settings": "Provider-Definitionen",
    "settings.ui": "Anzeigeeinstellungen",
  },
  storageStateNames: {
    synced: "Synchronisiert",
    "local-mode": "Nur dieser Browser",
    pending:
      "Noch nicht in die Synchronisierung geschrieben (kein Platzproblem)",
    "too-large": "Zu groß für die Synchronisierung; lokal gespeichert",
    "quota-exceeded":
      "Kein Speicherplatz für die Synchronisierung frei; lokal gespeichert",
    absent: "Nicht gesetzt",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Lokal gespeichert, weil der synchronisierte Bereich voll ist (insgesamt ${used} von ${budget}). Belegt wird er durch ${filled}.`,
  storageQuotaNothingStored:
    "keinen Eintrag dieser Erweiterung (etwas anderes belegt den synchronisierten Bereich)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Einige Einträge konnten nicht synchronisiert werden und sind nur in diesem Browser gespeichert: ${detail}`,
  storageRemoteChanged:
    "Die Konfiguration wurde auf einem anderen Gerät geändert; diese Seite wurde aktualisiert.",
  storageLocalTitle: "Nur auf diesem Gerät gespeichert",
  storageLocalSource: "Abgerufene Quelldaten",
  storageLocalCache: "Konfiguration aus dem Skript (Cache)",
  storageLastRun: (when: string) => `Letzte Skriptausführung: ${when}`,
  storageNeverRun: "Das Skript wurde noch nicht ausgeführt.",
  storageCacheStale: (code: string, when: string) =>
    `Das Skript schlägt seit ${when} fehl (${code}). Die verwendete Konfiguration ist die letzte, die funktioniert hat.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Speichern",
  scriptUnsaved:
    "Ungespeicherte Änderungen. Nichts davon wird ausgeführt, bis Sie es speichern.",
  scriptSaveNeedsTrial:
    "Führen Sie zuerst „Ohne Speichern testen“ aus. Ein Skript wird installiert, sobald gezeigt wurde, dass es mit Ihren echten Quellen funktioniert.",
  scriptRestoreDefault: "Auf das Standardskript zurücksetzen",
  scriptRestoreDefaultHelp:
    "Verwirft Ihre Änderungen und stellt das Skript wieder her, das mit der Erweiterung ausgeliefert wird.",
  scriptRestoreConfirm:
    "Das Skript im Editor verwerfen und auf das Standardskript zurücksetzen?",
  scriptIsDefault: "Dies ist noch das Standardskript.",
  scriptTypesTitle: "Typreferenz",
  scriptTypesHelp:
    "Die Quellen, die Ihr Skript erhält, und die Profile, die es zurückgibt. Dies ist die Datei, die die Erweiterung unverändert ausliefert; eine Kopie neben Ihrem Skript gibt Ihrem Editor dieselben Typen.",
  scriptTypesFile: (path: string) => `Ausgeliefert als ${path}`,
  assistantEntry: "Mit KI schreiben",
  assistantTarget: (name: string) => `Anfrage zu: ${name}`,
  aiMessageHelp:
    "Wenn Sie auf „KI-Agenten fragen“ klicken, wird eine Anfrage kopiert, die Sie in den Agenten einfügen; diese Seite beantwortet dann die Rückfragen des Agenten. Der Agent liest die aktuellen Einstellungen und fragt Sie mit konkreten Beispielen, was Sie ändern möchten; beantworten Sie die Fragen dort. Der Agent kann vorgeschlagene manuelle Konfigurationen und Skripte an Ihren echten Eingaben prüfen und in der Vorschau zeigen, Vorschläge anzeigen und Provider erneut abrufen. Nur wenn „KI übernehmen lassen“ eingeschaltet ist, kann er auch eigene Vorschläge übernehmen; andernfalls wird ein Vorschlag erst gespeichert oder aktiviert, wenn Sie ihn selbst übernehmen. „Nachricht kopieren“ erstellt eine Nachricht mit den Typen, dem aktuellen Skript und der Form der Eingaben, für eine KI wie Claude Code oder claude.ai.",
  aiMessageIncludeValues: "Die tatsächlichen Eingabewerte einbeziehen",
  aiMessageValuesOff:
    "Enthalten sind nur Art und Anzahl der Quellen sowie Form und Anzahl der manuellen Konfiguration und der wirksamen Konfiguration. Schlüsselnamen werden nur für bekannte Schlüssel angegeben (AWS-Konfigurationsschlüssel und die eigenen Schlüssel dieser Erweiterung); andere Schlüssel werden ohne Namen gezählt. Profilnamen, Werte, die Details eines fehlgeschlagenen Vorschaulaufs und der Text der Diagnosen sind nicht enthalten. Die Vorschauergebnisse und der Kontext, den der Agent erhält, folgen derselben Regel. Das aktuelle Skript wird unverändert übernommen. Die kopierte Nachricht und das, was der Agent erhält, gehen an den externen Dienst, in den Sie sie einfügen.",
  aiMessageValuesOn:
    "Tatsächliche Werte wie Konto-IDs, Rollennamen, Start-URLs und Profilnamen sowie der Text der manuellen Konfiguration gelangen in die Nachricht und in die Ergebnisse, die der Agent erhält. Die kopierte Nachricht und diese Ergebnisse gehen an den externen Dienst, in den Sie sie einfügen.",
  aiMessageCopy: "Nachricht kopieren",
  aiMessageCopied: "Nachricht kopiert.",
  aiMessageCopyFailed: "Die Nachricht konnte nicht kopiert werden.",
  aiAgentButton: "KI-Agenten fragen",
  aiAgentStop: "Stopp",
  aiAgentWaiting:
    "Wartet: Die Anfrage wurde kopiert. Fügen Sie sie in einen KI-Agenten ein. (Verbindungsfehler in der Konsole, bevor die KI die Bridge (serve) startet, sind normal.)",
  aiAgentConnected: (kind: string) => `Verbunden. Letzte Anfrage: ${kind}.`,
  aiAgentIdle:
    "Die Verbindung zur Bridge (serve) ist abgebrochen. Bitten Sie die KI, zu prüfen, ob serve läuft, und es erneut zu starten, falls es angehalten wurde.",
  aiAgentKinds: {
    context: "Lesen des Kontexts",
    inspect: "eine Eingabeprüfung",
    preview: "ein Vorschaulauf",
    refresh: "eine Provider-Aktualisierung",
    apply: "eine Übernahme",
  },
  aiAgentStopped: "Angehalten.",
  aiAgentExpired: (minutes: number) =>
    `Nach ${minutes} Minuten ohne Aktivität beendet. Klicken Sie auf „Empfang fortsetzen“, um weiterzumachen.`,
  aiAgentReplaced: "Durch eine neue Anfrage ersetzt.",
  aiAgentResume: "Empfang fortsetzen",
  aiAgentResumed: "Wieder empfangsbereit.",
  aiAgentReloaded:
    "Die Seite wurde neu geladen, deshalb wird gerade nicht empfangen. Klicken Sie auf „Empfang fortsetzen“, um mit derselben Anfrage weiterzumachen; eine neue Anfrage ist nicht nötig.",
  aiAgentRefused:
    "Das Programm, das am Port antwortet, hat diese Seite abgelehnt oder konnte nicht nachweisen, dass es die Bridge für diese Anfrage ist. Es kann die Bridge einer alten Anfrage sein oder ein anderes Programm. Geben Sie der KI die neue Anfrage, oder prüfen Sie, ob die Anfrage, die die KI verwendet, die aktuellste ist.",
  aiAgentCopyFailed:
    "Die Anfrage konnte nicht kopiert werden, daher wartet kein Agent.",
  aiAgentPendingTitle: "Ein Vorschlag der KI (noch nicht übernommen)",
  aiAgentPendingNote:
    "Beim Übernehmen wird die manuelle Konfiguration aktiviert, und die Einstellungen, die Provider und das Skript werden gespeichert – mit denselben Prüfungen wie beim eigenen Speichern. Das Übernehmen eines Providers kann um die Erlaubnis bitten, auf seine Quelle zuzugreifen. Beim Übernehmen aller Vorschläge wird zuerst die manuelle Konfiguration übernommen, dann die Einstellungen, die Provider und das Skript.",
  aiProposalItems: {
    manualIni: "Manuelle Konfiguration",
    settings: "Einstellungen",
    providers: "Provider",
    script: "Skript",
  },
  aiProposalDiff: (item: string) =>
    `${item}: Unterschiede zum Editor (+ hinzugefügt, - entfernt)`,
  aiPlanDiff: (item: string) =>
    `${item}: Unterschiede zu den aktuellen Werten (+ hinzugefügt, ~ geändert, - entfernt)`,
  aiSettingsNone: "Keine Einstellung würde sich ändern.",
  aiProvidersNone: "Kein Provider wird hinzugefügt, entfernt oder geändert.",
  aiProvidersEffect:
    "Die wirksame Konfiguration ändert sich erst, wenn die Provider nach der Übernahme erneut abgerufen werden. Die Übernahme ruft nichts ab.",
  aiPlanFailed: (code: string) => `Hat die Prüfungen nicht bestanden: ${code}`,
  aiPlanUnavailable:
    "Der Unterschied zu den aktuellen Werten konnte nicht ermittelt werden.",
  aiProposalSame: "Entspricht dem Editor.",
  aiEffectiveTitle: "Wie sich die wirksame Konfiguration ändert",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount} (verwendbar ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "Kein Profil wird hinzugefügt, entfernt oder geändert.",
  aiEffectiveUnavailable: "Die Änderung konnte nicht ermittelt werden.",
  aiAdoptItem: {
    manualIni: "Manuelle Konfiguration übernehmen",
    settings: "Einstellungen übernehmen",
    providers: "Provider übernehmen",
    script: "Skript übernehmen",
  },
  aiAdoptAll: "Beides übernehmen",
  aiAdopting: "Wird übernommen…",
  aiAdopted: (item: string) => `${item} übernommen.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item} wurde nicht übernommen: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} wurde nicht übernommen, weil die manuelle Konfiguration nicht übernommen werden konnte.`,
  aiAgentDiscard: "Verwerfen",
  aiSignInRequest: (name: string) =>
    `Die KI wartet darauf, dass Sie sich bei „${name}“ anmelden, um ihn erneut abzurufen.`,
  aiSignInButton: "Anmelden",
  aiDelegateLabel: "KI übernehmen lassen",
  aiDelegateNote:
    "Solange dies eingeschaltet ist, kann die KI Vorschläge übernehmen, ohne mich zu fragen. Ein Provider, der eine Erlaubnis braucht, die ich nicht erteilt habe, bleibt ausstehend. Das Hinzufügen und Löschen eines Providers sowie das Ändern, woher ein Provider liest (Typ, Quellen, S3-Standort, IAM-Identity-Center-Instanz oder Endpunkt) übernimmt die KI nie; diese Änderungen bleiben ausstehend, bis ich sie übernehme. Die Option schaltet sich aus, wenn die Verbindung endet oder abbricht, und wird nicht gespeichert.",
  aiAgentActed: (message: string) => `Von der KI erledigt: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} braucht einen Zugriff, den Sie noch nicht erteilt haben, und blieb deshalb ausstehend. Klicken Sie auf „Provider übernehmen“, um fortzufahren.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: Das Hinzufügen, Löschen oder Ändern dessen, woher ein Provider liest, braucht Ihre eigene Übernahme, deshalb blieb es ausstehend. Klicken Sie auf „Provider übernehmen“, um fortzufahren.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `Die KI hat die Provider erneut abgerufen (${succeeded} von ${total} erfolgreich).`,
  previewRun: "Ohne Speichern testen",
  previewResultsTitle: "Ergebnis des Probelaufs",
  previewNoProfiles:
    "Dieser Lauf hat keine Profile erzeugt. Prüfen Sie die Filterung des Skripts oder was die Quellen tatsächlich enthalten.",
  previewRunning: "Vorschau wird ausgeführt…",
  previewNotSaved:
    "Dies ist eine Vorschau. Das Skript wurde nicht installiert, und die aktive Konfiguration, der Cache und der Abrufstatus blieben unverändert.",
  previewSucceeded: "Vorschau ausgeführt. Nichts wurde gespeichert.",
  previewFailed: "Die Vorschau ist fehlgeschlagen. Nichts wurde gespeichert.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Von der Sandbox gemeldet: ${detail}`,
  previewNoDetail: "Die Sandbox meldete über den Code hinaus nichts.",
  previewSources: (names: string) => `Verwendete Quellen: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED:
      "Eine ausdrückliche Aktion von Ihnen ist erforderlich.",
    SCRIPT_SYNTAX_INVALID:
      "Das Skript konnte nicht als Funktion kompiliert werden (Syntaxfehler).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval und Function sind für ein Skript nicht verfügbar.",
    SCRIPT_INPUT_OVERSIZED: "Die Eingabe überschreitet das Größenlimit.",
    SCRIPT_OUTPUT_INVALID:
      "Das zurückgegebene Ergebnis hat keine gültige Form.",
    SCRIPT_OUTPUT_OVERSIZED: "Das zurückgegebene Ergebnis ist zu groß.",
    SCRIPT_NONDETERMINISTIC:
      "Dieselbe Eingabe erzeugte zwei verschiedene Ergebnisse; ein Skript muss reproduzierbar sein.",
    SCRIPT_TIMEOUT:
      "Die Ausführung überschritt das Zeitbudget von zwei Sekunden und wurde abgebrochen. Suchen Sie nach einer Endlosschleife oder aufwendiger Verarbeitung.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "Die Sandbox konnte nicht vorbereitet werden, daher startete die Ausführung nie.",
    SCRIPT_HOST_UNAVAILABLE:
      "Es konnte keine Seite zur Ausführung des Skripts vorbereitet werden, daher startete die Ausführung nie.",
    SCRIPT_MESSAGE_INVALID: "Der Austausch mit der Sandbox war nicht gültig.",
    SCRIPT_CONTRACT_MISMATCH:
      "Das erste Argument ist die Sammlung der Quellen; lesen Sie sources[i].text.",
    SCRIPT_SAMPLE_FAILED:
      "Der Lauf mit der Beispieleingabe ist fehlgeschlagen.",
    SCRIPT_RESULT_INVALID:
      "Das Skript hat eine Ausnahme ausgelöst, oder sein Ergebnis ließ sich nicht als Konfiguration lesen.",
    CONFIGURATION_CHANGED:
      "Die aktive Konfiguration änderte sich während der Ausführung.",
    CONFIRMATION_REQUIRED: "Eine Bestätigung ist erforderlich.",
    SCRIPT_SOURCE_MISSING:
      "Auf diesem Gerät liegen noch keine abgerufenen Daten vor. Rufen Sie zuerst Daten von einem Provider ab.",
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
      "Die Anmeldung beim AWS-Zugriffsportal konnte nicht bestätigt werden. Melden Sie sich an und klicken Sie dann erneut.",
    PORTAL_WINDOW_REFUSED:
      "Das Fenster des AWS-Zugriffsportals konnte nicht geöffnet werden.",
    PORTAL_API_BROKEN:
      "Die API des AWS-Zugriffsportals hat eine unerwartete Antwort geliefert (möglicherweise eine Änderung auf AWS-Seite). Auf der Einstellungsseite können Sie vorübergehend auf die OIDC-Methode umschalten.",
  },
};
