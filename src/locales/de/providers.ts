import type { ProvidersCopy } from "../en/providers";

export const providersCopyDe: ProvidersCopy = {
  select: "Zu bearbeitender Provider",
  selectHelp:
    "Der Provider, auf den sich „Verbinden“, „Abrufen“ und „Trennen“ beziehen.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Lokaler Dienst",
    project: "AWS-Projekte (Builder ID)",
  },
  projectProviderName: "AWS-Projekte",
  sourceKindNames: {
    "identity-center": "Identity Center API (Konten und Rollen)",
    s3: "S3-Objekt",
    loopback: "Lokaler Dienst",
    project: "Projektliste",
  },
  authStateNames: {
    connected: "Verbunden",
    unreachable: "AWS nicht erreichbar",
    expired: "Abgelaufen",
    "not-connected": "Nicht verbunden",
  },
  providersIntro: "Die Provider, von denen die Konfiguration abgerufen wird.",
  providersHelp:
    "Jeder aktivierte Provider wird dem Skript als Quelle übergeben.",
  providersEmpty: "Noch kein Provider konfiguriert.",
  providersUnreadable:
    "Die Provider-Liste konnte nicht gelesen werden. Es wurde nichts gelöscht.",
  providersNone: "Kein Provider ist konfiguriert.",
  providerAdd: "Provider hinzufügen",
  providerRemove: "Entfernen",
  providerRemoveTitle: "Provider entfernen",
  providerRemoveConfirm: (name: string) =>
    `Provider „${name}“ entfernen? Seine Anmeldung und seine abgerufenen Daten werden ebenfalls entfernt.`,
  providerRemoveSession: (session: string) =>
    `Auch der Abschnitt [sso-session ${session}] in der Konfigurationsdatei wird entfernt.`,
  rowDetails: "Details",
  rowEnable: "Aktivieren",
  rowRunning: "Läuft",
  rowSignIn: "Anmelden",
  listStatusScope: "Provider-Liste:",
  refreshAll: "Alle aktualisieren",
  refreshRunning: "Wird aktualisiert…",
  refreshSkipped: "Übersprungen: deaktiviert.",
  refreshNone: "Kein Provider ist aktiviert. Aktivieren Sie zuerst einen.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `${result.ok} von ${attempted} ${attempted === 1 ? "aktiviertem Provider" : "aktivierten Providern"} aktualisiert.`,
    ];
    if (result.failed > 0)
      parts.push(
        `${result.failed} fehlgeschlagen. Den Grund zeigt die jeweilige Zeile.`,
      );
    if (result.skipped > 0)
      parts.push(
        `${result.skipped} ${result.skipped === 1 ? "deaktivierter Provider wurde" : "deaktivierte Provider wurden"} übersprungen.`,
      );
    return parts.join(" ");
  },
  detailsEdit: "Einstellungen bearbeiten",
  detailsClose: "Schließen",
  discardTitle: "Änderungen verwerfen",
  discardMessage:
    "Sie haben nicht gespeicherte Änderungen. Verwerfen und zu den Details zurückkehren?",
  discardKeep: "Weiter bearbeiten",
  discardConfirm: "Änderungen verwerfen",
  providerListFull: (limit: number) =>
    `Es sind höchstens ${limit} Provider möglich. Entfernen Sie zuerst einen Provider.`,
  columnName: "Name",
  columnKind: "Typ",
  columnTarget: "Ziel",
  portal: "Portal",
  columnAuth: "Autorisierung",
  columnSources: "Datenquellen",
  providerSources: "Datenquellen",
  providerSourcesHelp:
    "Wählen Sie, was gelesen wird; jede Auswahl erreicht das Skript als Quelle.",
  providerSourcesRequired:
    "Wählen Sie mindestens eine Datenquelle. Ohne Datenquelle ruft dieser Provider nichts ab.",
  providerSourcesNone: "Keine",
  providerTags: "Tags",
  editorAddTitle: "Provider hinzufügen",
  detailsTitle: "Provider-Details",
  detailsSettingsTitle: "Einstellungen",
  providerName: "Name",
  providerNameHelp: "Der Name in der Liste.",
  providerNameFromSession:
    "Der Name der [sso-session]. Ändern Sie ihn in der Konfigurationsdatei.",
  saveAndConnect: "Speichern und verbinden",
  s3ListAfterConnect:
    "Nach dem Verbinden können Sie das Konto und den Berechtigungssatz aus einer Liste auswählen.",
  providerKind: "Typ",
  projectKindHelp:
    "Liest die AWS-Projekte (Builder ID), bei denen dieser Browser angemeldet ist.",
  providerEnabled: "Aktiviert",
  providerEnabledHelp:
    "Solange dies aus ist, wird nichts abgerufen oder an das Skript übergeben.",
  cancel: "Abbrechen",
  stateDisabled: "Deaktiviert",
  stateSignedOut: "Nicht angemeldet",
  stateNotFetched: "Noch nicht abgerufen",
  uri: "S3-URL (s3://bucket/key)",
  uriHelp:
    "Geben Sie s3://<bucket>/<key> ein (https://<bucket>.s3.<region>.amazonaws.com/<key> geht auch).",
  s3Region: "Bucket-Region",
  s3RegionHelp: "Die Region des Buckets. Standard ist sso_region.",
  s3RegionDefaultChoice: (region: string) => `Standard (${region})`,
  s3RegionOther: "Region eingeben",
  s3RegionTyped: "Region",
  bucketRegionElsewhere: (region: string) =>
    `Der Bucket liegt in ${region}. Korrigieren Sie die Region und speichern Sie erneut.`,
  bucketRegionUnverified:
    "Die Region des Buckets konnte nicht bestätigt werden. Prüfen Sie Bucket-Namen und Region und speichern Sie erneut.",
  startUrl: "Start-URL von IAM Identity Center",
  oidcRegion: "OIDC-Region",
  accountId: "AWS-Konto-ID (12 Ziffern)",
  accountIdHelp: "Das Konto, dem die Rolle gehört, die das Objekt liest.",
  roleNameNote: "Der Berechtigungssatz, der das Objekt liest.",
  roleName: "Berechtigungssatz",
  accountChoice: "AWS-Konto",
  accountChoicePlaceholder: "Konto auswählen",
  accountChoiceOther: "Konto-ID eingeben",
  s3UrlPerRole: "Eigene S3-URL für jeden Berechtigungssatz",
  s3UrlPerRoleNote:
    "Es gilt die erste Zeile, die zu einem zugewiesenen Berechtigungssatz passt.",
  s3UrlRowAdd: "Berechtigungssatz hinzufügen",
  s3UrlsDiffer:
    "Alle S3-URLs müssen denselben Bucket und dieselbe Region verwenden.",
  roleChoice: "Zugewiesene Berechtigungssätze",
  roleChoicePlaceholder: "Auswählen, um das Feld unten auszufüllen",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Verbindet mit ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] in der Konfigurationsdatei. Verbindet mit ${startUrl} (${region}). Ändern Sie sie dort.`,
  identityCenterSessionHelp:
    "Wählen Sie die [sso-session] der Konfigurationsdatei für ein noch nicht hinzugefügtes IAM Identity Center.",
  identityCenterMethod: "Verbindungsmethode",
  identityCenterMethodHelp:
    "Standard ist die Portal-Sitzung; OIDC ist für den Fall, dass die Portal-API nicht funktioniert.",
  identityCenterMethodPortal: "Portal-Sitzung (Standard)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Mit dieser Start-URL geht nur OIDC. Für die Portal-Sitzung ändern Sie sso_start_url auf die Form app.aws.",
  portalAwaitingSignIn:
    "Das AWS-Zugriffsportal wurde in einem neuen Fenster geöffnet. Nach der Anmeldung schließt sich das Fenster und der Vorgang wird fortgesetzt.",
  portalSessionRemaining: "Verbleibende Dauer der Portal-Sitzung",
  portalBroken:
    "Die API des AWS-Zugriffsportals hat eine unerwartete Antwort zurückgegeben. Möglicherweise hat AWS sie geändert. Sie können vorübergehend zu OIDC wechseln.",
  portalSwitchToOidc: "Vorübergehend zu OIDC wechseln",
  portalSwitchedToOidc:
    "Zu OIDC gewechselt. Melden Sie sich mit „Verbinden“ an. Um zur Portal-Sitzung zurückzukehren, ändern Sie „Verbindungsmethode“ unter „Einstellungen bearbeiten“.",
  identityCenterNoSession:
    "Es ist keine sso-session mehr zum Hinzufügen vorhanden. Fügen Sie der Konfigurationsdatei zuerst einen [sso-session …]-Abschnitt hinzu und aktivieren Sie sie.",
  portalTabNotice: (startUrl: string) =>
    `Sie können das geöffnete IAM Identity Center-Portal (${startUrl}) hinzufügen.`,
  portalTabAdd: "Hinzufügen",
  portalTabDismiss: "Nicht hinzufügen",
  portalTabStop: "Nicht mehr anzeigen",
  detectOpenPortalsLabel: "Geöffnete IAM Identity Center-Portale erkennen",
  detectOpenPortalsHelp:
    "Bietet an, ein IAM-Identity-Center-Portal hinzuzufügen, das in einem Tab geöffnet, aber noch nicht eingerichtet ist.",
  providerCacheMaxAgeLabel: "Minuten bis zum erneuten Abruf der Liste",
  providerCacheManual: "Nur manuell",
  providerCacheMaxAgeHelp:
    "Beim Öffnen des Popups oder dieser Seite wird ein Provider erneut abgerufen, dessen letzter Abruf länger zurückliegt.",
  portalTabDialogTitle: "Portal hinzufügen",
  portalTabDialogMessage: (startUrl: string) =>
    `Dieses IAM Identity Center-Portal als Provider hinzufügen und verbinden? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider aus der Konfigurationsdatei aktualisiert.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider verwenden eine sso-session, die nicht mehr in der Konfigurationsdatei steht. Nichts wurde gelöscht. Fügen Sie die Sitzung wieder hinzu oder entfernen Sie den Provider.`,
  providersUnlinked: (unlinked: string) =>
    `Bei ${unlinked} Providern fehlt die [sso-session] in der Konfigurationsdatei. Die Provider bleiben erhalten; beim Speichern wird sie wieder hinzugefügt.`,
  roleNameHelp:
    "Er kann * enthalten, und mehrere lassen sich durch Kommas getrennt angeben.",
  signedInAs: "Angemeldet als",
  keyVariables: "Variablen für den S3-Schlüssel",
  keyVariablesHelp:
    "Verwendbar im S3-Schlüssel, zum Beispiel users/{sso_user_name}/roles.ini.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Ihr Provider liest S3 erst, wenn dies behoben ist.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Er hat einen sws_s3_-Schlüssel, den die Erweiterung nicht kennt.",
    "url-invalid": "sws_s3_url ist keine S3-URL (s3://bucket/key).",
    "url-count-differs":
      "sws_s3_url muss eine URL enthalten oder genau eine für jeden Berechtigungssatz in sws_s3_role_name.",
    "urls-differ":
      "Die URLs in sws_s3_url müssen denselben Bucket und dieselbe Region verwenden.",
    "region-invalid":
      "Die S3-Region ist keine, aus der die Erweiterung lesen kann.",
    "profile-retired":
      "sws_s3_profile wird nicht mehr gelesen. Verwenden Sie stattdessen sws_s3_account_id und sws_s3_role_name.",
    "pattern-incomplete":
      "sws_s3_account_id und sws_s3_role_name müssen zusammen gesetzt werden.",
    "pattern-invalid":
      "sws_s3_account_id ist keine 12-stellige Konto-ID, oder sws_s3_role_name ist keine kommagetrennte Liste von bis zu 8 Berechtigungssatznamen, die * enthalten dürfen.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (passt zu ${pattern})`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `Kein zugewiesener Berechtigungssatz passt zu ${patterns}. Zugewiesen: ${candidates}. Das S3-Objekt wird nicht abgerufen.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} passt zu mehreren Berechtigungssätzen: ${candidates}. Das S3-Objekt wird nicht abgerufen.`,
  fetchNoneAssigned: "keine",
  fetchNotSet:
    "Nicht festgelegt. Bearbeiten Sie den Provider und legen Sie Konto und Berechtigungssatz fest. Bis dahin wird das S3-Objekt nicht abgerufen.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url enthält ${token}; das ist keine der Variablen {sso_user_name}, {sso_email} und {sso_attr:<Schlüssel>}.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} sws_sources wird erst verwendet, wenn dies behoben ist.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources ist leer.",
    "sources-s3-without-url":
      "sws_sources enthält s3, aber es gibt kein sws_s3_url.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources enthält ${token}; das ist weder identity-center noch s3.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags enthält ${token}; das ist kein Tag-Name. Ein Tag-Name besteht aus Kleinbuchstaben, Ziffern sowie '.', '_' und '-', bis zu 32 Zeichen. Dieser Wert wird ignoriert.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags enthält mehr als ${max} Tags. Die übrigen werden ignoriert.`,
  iniS3Declared: (session: string) =>
    `Gesetzt durch [sso-session ${session}] in der Konfigurationsdatei. Ändern Sie es dort.`,
  iniWriteBack: (session: string) =>
    `Verknüpft mit [sso-session ${session}] in der Konfigurationsdatei. Beim Speichern wird auch dieser Abschnitt aktualisiert.`,
  iniWriteBackRefused: (session: string) =>
    `Diese Änderung kann nicht in [sso-session ${session}] in der Konfigurationsdatei geschrieben werden, daher wurde nichts gespeichert.`,
  iniWriteBackFailed: (session: string) =>
    `Die Änderung wurde gespeichert, aber [sso-session ${session}] in der Konfigurationsdatei konnte nicht aktualisiert werden.`,
  iniSessionNameTaken: (name: string) =>
    `Die Konfigurationsdatei enthält bereits [sso-session ${name}]. Wählen Sie einen anderen Namen.`,
  iniSessionNameUnusable:
    "Dieser Name kann nicht für eine [sso-session] in der Konfigurationsdatei verwendet werden. Verwenden Sie nicht ], # oder ;.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `[sso-session ${session}] in der Konfigurationsdatei gehört zu einem anderen IAM Identity Center und ist daher nicht mit diesem Provider verknüpft.`,
  iniNoticeNameDiffers: (session: string) =>
    `[sso-session ${session}] in der Konfigurationsdatei gehört zu diesem IAM Identity Center, wird aber nicht verwendet, weil der Name abweicht.`,
  pendingState: "Wartet auf Verbindung",
  pendingFromManual: (session: string) =>
    `Aus [sso-session ${session}] in der Konfigurationsdatei.`,
  pendingHelp: "„Verbinden“ fragt nach Zugriff und meldet Sie dann an.",
  iniSettingsWriteBackRefused: (section: string) =>
    `Diese Änderung kann nicht in [${section}] in der Konfigurationsdatei geschrieben werden, daher wurde nichts gespeichert.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `Die Änderung wurde gespeichert, aber [${section}] in der Konfigurationsdatei konnte nicht aktualisiert werden.`,
  iniSettingsUpdated: (count: number) =>
    `${count} Tag-Regeln oder Einstellungen aus der Konfigurationsdatei aktualisiert.`,
  iniTagRulesFull: (count: number, max: number) =>
    `${count} Tag-Regeln aus der Konfigurationsdatei wurden nicht hinzugefügt, weil bereits ${max} Regeln vorhanden sind.`,
  iniSettingsProblem: (where: string) =>
    `${where} in der Konfigurationsdatei wird nicht verwendet, weil dieser Name oder Wert nicht erkannt wird.`,
  configFileFilled: (count: number) =>
    `${count} Provider, Tag-Regeln oder Einstellungen wurden der Konfigurationsdatei hinzugefügt.`,
  configFileSyncedMark: "Synchronisiert",
  configFilePasteKept: (count: number) =>
    `${count} synchronisierte Abschnitte wurden am Ende beibehalten.`,
  configFilePasteUndo: "Rückgängig",
  sessionRemaining: "Verbleibende Dauer der Sitzung",
  lastFetch: "Letzter Abruf",
  lastFetchNever: "Noch nie abgerufen.",
  lastFetchOk: (when: string) => `Erfolgreich ${when}.`,
  lastFetchFailed: (when: string, code: string) =>
    `Fehlgeschlagen ${when} (${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `Fehlgeschlagen ${when}: ${reason} (${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "der Server hat mit einem Fehlerstatus geantwortet; prüfen Sie bei S3, ob unter diesem Bucket und Schlüssel ein Objekt existiert",
    ACCESS_DENIED:
      "der Zugriff wurde verweigert; prüfen Sie, ob die Rolle die Berechtigung s3:GetObject hat. Ohne s3:ListBucket antwortet S3 auch bei einem fehlenden Objekt so",
    CONTENT_TYPE_REJECTED:
      "der Content-Type ist keiner, der als Text gelesen wird (zum Beispiel text/plain)",
    CONTENT_LENGTH_REJECTED:
      "der Inhalt ist zu groß, komprimiert oder seine Größe stimmt nicht mit Content-Length überein",
    UTF8_REJECTED: "der Inhalt ist kein UTF-8-Text",
  },
  lastFetchLastSuccess: (when: string) => `Zuletzt erfolgreich ${when}.`,
  loopback: "URL des lokalen Dienstes",
  loopbackHelp: "Zum Beispiel http://127.0.0.1:8765/config",
  optionsTitle: "Einstellungen von Session Workspace",
  sectionProvider: "Provider",
  providerSettingsTitle: "Provider-Einstellungen",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Konfigurationsdatei",
  manualFieldLabel: "INI",
  sectionScript: "Skript",
  sectionAssistant: "Mit KI einrichten",
  sectionEffective: "Wirksame Konfiguration",
  sectionTags: "Tags",
  tagsIntro:
    "Legt für jeden Tag die Farbe, das Sortiergewicht und die Anzeige seiner Profile in der Liste fest.",
  tagPreferColorLabel:
    "Tag-Farben haben Vorrang vor dem Wert color eines Profils",
  tagPreferColorHelp:
    "Wenn aktiviert, hat die Farbe einer Regel Vorrang vor der eigenen color eines Profils.",
  tagsDetail:
    "Die oberste passende Regel bestimmt Farbe und Sortiergewicht eines Profils. Profile mit einem Tag auf „Nur bei Suche auflisten“ erscheinen erst, wenn Sie suchen oder das Tag wählen.",
  tagRulesTitle: "Regeln",
  tagRulesEmpty: "Noch keine Regeln.",
  tagRuleTag: "Tag",
  tagRuleActions: "Aktionen",
  tagRuleListed: "Anzeige in der Liste",
  tagListingNames: {
    always: "Immer auflisten",
    search: "Nur bei Suche auflisten",
  },
  tagRuleColor: "Farbe",
  tagRuleNoColor: "Keine Farbe",
  tagRuleColorCode: "Farbcode",
  tagRuleColorInvalid: "Geben Sie einen Farbcode wie #1a73e8 ein.",
  tagRulePriority: "Sortiergewicht",
  tagRulePriorityHelp:
    "Wird als sws_priority in die Konfigurationsdatei geschrieben. Leer lassen für kein Gewicht.",
  tagRulePriorityNone: "Keins",
  tagMatch: "Zuweisen, wenn",
  tagMatchNone: "Nicht automatisch",
  tagMatchProvider: "Aus dem Provider-Namen",
  tagFromProvider: (names: string) => `Aus dem Namen des Providers „${names}“.`,
  tagMatchHint:
    "Rollen, die die Bedingung erfüllen, erhalten das Tag automatisch. Beispiel: Account(`*prod*`) && Role(`*Admin*`). * steht für beliebigen Text, && für und, || für oder, ! für nicht.",
  tagMatchCount: (count: number) => `Passende Rollen: ${count}`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `Prüfen Sie die Stelle um Zeichen ${position}. Beispiel: Account(\`*prod*\`)`,
    function: (position: number) =>
      `Der Name bei Zeichen ${position} ist nicht verfügbar. Verwenden Sie Account oder Role.`,
    limit: () => "Die Bedingung ist zu lang oder zu tief geklammert.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${control} für ${tag}`,
  tagRulePriorityInvalid: (limit: number) =>
    `Geben Sie eine ganze Zahl von -${limit} bis ${limit} ein.`,
  tagRuleMoveUpFor: (tag: string) => `Regel ${tag} nach oben verschieben`,
  tagRuleMoveDownFor: (tag: string) => `Regel ${tag} nach unten verschieben`,
  tagRuleDelete: "Löschen",
  tagRuleDeleteFor: (tag: string) => `Regel ${tag} löschen`,
  tagRuleReorderFor: (tag: string) => `Regel ${tag} neu anordnen`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `Regel ${tag} an Position ${position} verschoben.`,
  tagAddLabel: "Tag-Name",
  tagAddHelp: "Kleinbuchstaben, Ziffern, '.', '_' und '-', bis zu 32 Zeichen.",
  tagAddButton: "Regel hinzufügen",
  tagAddInvalid:
    "Ein Tag-Name besteht aus Kleinbuchstaben, Ziffern sowie '.', '_' und '-', bis zu 32 Zeichen.",
  tagAddDuplicate: (tag: string) => `Für ${tag} gibt es bereits eine Regel.`,
  tagAddFull: (limit: number) => `Es kann höchstens ${limit} Regeln geben.`,
  tagProfileCount: "Profile",
  tagProfileCountHelp:
    "Wie viele Profile der wirksamen Konfiguration diesen Tag haben.",
  tagAddRuleFor: (tag: string) => `Regel für ${tag} hinzufügen`,
  optionsMenu: "Einstellungsbereiche",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Vorschlag ausstehend",
  sectionAppearance: "Allgemein",
  appearanceTitle: "Anzeige",
  sectionSession: "Sitzungen",
  sectionDiagnostics: "Diagnose",
  sessionDetailsIntro:
    "Öffnet die Liste der offenen Sitzungen in einem eigenen Fenster.",
  sessionDetailsOpen: "Öffnen",
  sectionConsole: "AWS Console",
  stateReportTitle: "Zustand dieser Erweiterung teilen",
  stateReportIntro:
    "Wenn Sie ein Problem melden, teilen Sie bitte diesen Text. Namen von Profilen, Konten, Rollen und Benutzern werden durch Platzhalter wie profile-1 ersetzt, und derselbe Name erhält immer denselben Platzhalter. Er enthält keine Anmeldedaten oder Token.",
  stateReportNames: "Echte Namen einschließen",
  stateReportNamesHint:
    "Profilnamen, Konto-IDs, Rollennamen sowie Namen oder E-Mail-Adressen der Benutzer sind enthalten. Bitte nicht an einem öffentlichen Ort veröffentlichen.",
  stateReportCopy: "Kopieren",
  stateReportRefresh: "Aktualisieren",
  stateReportSave: "In Datei speichern",
  stateReportProblem: "Problem melden",
  stateReportSaved: (name: string) =>
    `In Ihren Downloads als ${name} gespeichert.`,
  stateReportSavedNameCopied: (name: string) =>
    `In Ihren Downloads als ${name} gespeichert. Der Name liegt in der Zwischenablage.`,
  stateReportCopied: "Kopiert.",
  stateReportCopyFailed:
    "In die Zwischenablage konnte nicht geschrieben werden. Kopieren Sie den Text aus dem Feld unten.",
  stateReportFailed: "Der Zustand konnte nicht gelesen werden.",
  themeLabel: "Erscheinungsbild",
  themeNames: {
    system: "An den Browser anpassen",
    light: "Hell",
    dark: "Dunkel",
  },
  localeLabel: "Anzeigesprache",
  localeSystem: "An den Browser anpassen",
  lifecycleAutomationLabel: "Automatische Sitzungsverwaltung",
  lifecycleAutomationHelp:
    "Ermöglicht der Erweiterung, abzumelden, abgelaufene Sitzungen fortzusetzen und Sitzungen in der Liste zu bearbeiten.",
  helpButtonLabel: (name: string) => `Info zu „${name}“`,
  featureHelp: {
    sameAccountRole:
      "Wählen Sie eine andere Rolle im selben Konto, werden Sie gefragt, ob sie neben der aktuellen Sitzung geöffnet oder diese ersetzt werden soll.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Rollen in anderen Konten öffnen sich als eigene Sitzungen, sodass mehrere gleichzeitig offen bleiben können. Solange „${tabGroupingName}“ aktiv ist, erhält jedes Konto eine eigene Tabgruppe.`,
    tagFilter:
      "Drücken Sie Tags unten in der linken Spalte des Popups, um nur Profile aufzulisten, die alle davon haben.",
  },
  consoleEnhancementNames: {
    headerTint: "Kopfzeile in der Farbe des Profils einfärben",
    quietSignOut: "Beim Abmelden im aktuellen Tab bleiben",
    japaneseMenuFit: "Kontomenü bei japanischer Anzeige passend verbreitern",
    tabGrouping: "Console-Tabs nach Konto gruppieren",
    sessionChooserNames: "Profilnamen in der Sitzungsauswahl von AWS anzeigen",
    askBeforeSoleSession:
      "Auch bei nur einer Sitzung die Sitzungsauswahl für Links ohne Konto anzeigen",
    signedOutDialogGuard:
      "In der Sitzung bleiben, wenn der Dialog für abgelaufene Sitzungen geschlossen wird",
    resumePrompt:
      "Auf abgelaufenen Seiten eine Schaltfläche zum Fortsetzen anzeigen",
  },
  consoleEnhancementHelp: {
    headerTint: "Färbt den Console-Header in der Farbe des Profils.",
    quietSignOut:
      "Öffnet die Sitzungsauswahl von AWS nach dem Abmelden in einem Hintergrund-Tab, sodass Ihre Seite offen bleibt.",
    japaneseMenuFit:
      "Verbreitert das Kontomenü von AWS auf Japanisch passend zum Inhalt.",
    tabGrouping:
      "Gruppiert Console-Tabs nach Konto; selbst angelegte Gruppen bleiben unberührt.",
    sessionChooserNames:
      "Ergänzt jede Karte in der Sitzungsauswahl von AWS um den Profilnamen.",
    askBeforeSoleSession:
      "Beim Öffnen eines Console-Links ohne Konto zeigt AWS die Sitzungsauswahl, auch wenn nur eine Sitzung offen ist, statt direkt in diese Sitzung zu wechseln.",
    signedOutDialogGuard:
      "Ein Klick neben den Dialog zur abgelaufenen Sitzung oder Esc wechselt nicht mehr zu einer anderen Sitzung.",
    resumePrompt:
      "Eine abgelaufene Seite zeigt eine Schaltfläche zum Fortsetzen der Rolle; bis Sie sie drücken, passiert nichts.",
  },
  sameAccountSwitchingLabel:
    "Im selben Konto aus einer offenen Sitzung direkt wechseln",
  sameAccountSwitchingHelp:
    "Ohne offene source_profile-Sitzung wird von der offenen Sitzung im selben Konto gewechselt.",
  sameAccountEntryLegend: "Wenn Sie eine andere Rolle im selben Konto wählen",
  sameAccountEntryNames: {
    ask: "Jedes Mal fragen",
    add: "Sitzung hinzufügen (wie bisher)",
    replace: "Sitzung ersetzen",
  },
  sameAccountEntryHelps: {
    add: "Öffnet jede Rolle als eigene Sitzung.",
    replace:
      "Schließt die aktuelle Sitzung, wechselt und öffnet Ihre Seite erneut.",
  },
  spanMinutes: (minutes: number) => `${minutes} Min.`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} Std. ${minutes} Min.`,
  spanDays: (days: number) => (days === 1 ? "1 Tag" : `${days} Tage`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
