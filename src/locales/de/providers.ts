import type { ProvidersCopy } from "../en/providers";

export const providersCopyDe: ProvidersCopy = {
  select: "Zu bearbeitender Provider",
  selectHelp:
    "Der Provider, auf den sich „Verbinden“, „Abrufen“ und „Trennen“ beziehen.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Nativer lokaler Dienst",
    project: "AWS-Projekte (Builder ID)",
  },
  projectProviderName: "AWS-Projekte",
  sourceKindNames: {
    "identity-center": "Identity Center API (Konten und Rollen)",
    s3: "S3-Objekt",
    loopback: "Lokaler Dienst",
    project: "Projektliste",
  },
  sourceKindHelp: {
    "identity-center":
      "Liest die Konten und Rollen, die im IAM Identity Center zugewiesen sind, über das sich diese Verbindung autorisiert. Sie hat keine eigenen Einstellungen.",
    s3: "Liest eine Konfigurationsdatei aus S3. Die Adresse, aus der gelesen wird, wird unten angegeben.",
  },
  authStateNames: {
    connected: "Verbunden",
    unreachable: "AWS nicht erreichbar",
    expired: "Abgelaufen",
    "not-connected": "Nicht verbunden",
  },
  providersIntro:
    "Die konfigurierten Provider. Jeder aktivierte Provider liefert genau eine Quelle an das Skript. Die manuelle Konfiguration hat einen eigenen Eintrag im Menü.",
  providersEmpty: "Noch kein Provider konfiguriert.",
  providersUnreadable:
    "Die Provider-Liste konnte nicht gelesen werden. Es wurde nichts gelöscht.",
  providersNone: "Kein Provider ist konfiguriert.",
  providerAdd: "Provider hinzufügen",
  providerRemove: "Entfernen",
  providerRemoveTitle: "Provider entfernen",
  providerRemoveConfirm: (name: string) =>
    `Provider „${name}“ entfernen? Seine Autorisierung und seine abgerufenen Daten werden mit entfernt.`,
  rowDetails: "Details",
  rowEnable: "Aktivieren",
  rowRunning: "Läuft",
  rowSignIn: "Anmelden",
  listStatusScope: "Provider-Liste:",
  refreshAll: "Alle aktualisieren",
  refreshAllHelp:
    "Ruft von jedem aktivierten Provider ab und führt das Skript erneut aus. Das Ergebnis jedes Providers wird in seiner eigenen Zeile angezeigt.",
  refreshRunning: "Wird aktualisiert…",
  refreshSkipped: "Übersprungen: deaktiviert.",
  refreshNone:
    "Kein aktivierter Provider zum Aktualisieren vorhanden. Aktivieren Sie zuerst einen.",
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
        `${result.failed} fehlgeschlagen – jeder Fehler wird in seiner eigenen Zeile gemeldet.`,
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
    "Diese Bearbeitung enthält nicht gespeicherte Änderungen. Verwerfen und zu den Details zurückkehren?",
  discardKeep: "Weiter bearbeiten",
  discardConfirm: "Änderungen verwerfen",
  providerTooLarge:
    "Die Provider-Liste würde die Größe überschreiten, die synchronisiert werden kann. Kürzen Sie die Namen, S3-Schlüssel oder Start-URLs, oder entfernen Sie einen Provider.",
  columnName: "Name",
  columnKind: "Typ",
  columnTarget: "Ziel",
  portal: "Portal",
  columnAuth: "Autorisierung",
  columnSources: "Datenquellen",
  providerSources: "Datenquellen",
  providerSourcesHelp:
    "Was diese Verbindung liest. Jede aktivierte Datenquelle liefert einen Eintrag an das Skript, eine Verbindung mit beiden also zwei.",
  providerSourcesRequired:
    "Wählen Sie mindestens eine Datenquelle. Eine Verbindung, die nichts liest, ruft auch nichts ab.",
  providerSourcesNone: "Keine",
  editorAddTitle: "Provider hinzufügen",
  detailsTitle: "Provider-Details",
  detailsSettingsTitle: "Einstellungen",
  providerName: "Name",
  providerNameHelp:
    "Der Name, der in der Liste angezeigt wird. Eine Umbenennung kostet einen Provider nie seine Autorisierung oder seine abgerufenen Daten.",
  providerKind: "Typ",
  providerKindHelp:
    "S3 autorisiert über IAM Identity Center. Ein nativer lokaler Dienst ist ein HTTP-Endpunkt auf 127.0.0.1.",
  projectKindHelp:
    "Liest die AWS-Projekte (Builder ID), bei denen dieser Browser angemeldet ist. Dieser Provider enthält kein Token. Pro Browser gibt es höchstens einen solchen Provider, und er heißt immer „AWS-Projekte“. Beim Speichern wird sofort einmal abgerufen.",
  providerEnabled: "Aktiviert",
  providerEnabledHelp:
    "Ein deaktivierter Provider behält seine Definition, wird aber nie abgerufen und erreicht das Skript nie.",
  cancel: "Abbrechen",
  stateDisabled: "Deaktiviert",
  stateSignedOut: "Nicht angemeldet",
  stateNotFetched: "Noch nicht abgerufen",
  uri: "S3-URI (s3://bucket/key)",
  uriHelp:
    "Die genaue Konfigurationsdatei, als s3://<bucket>/<key> oder https://<bucket>.s3.<region>.amazonaws.com/<key>. Beim Speichern wird nur die Berechtigung für den regionalen Host des Buckets angefordert.",
  s3Region: "Bucket-Region",
  s3RegionHelp:
    "Die Region, in der der Bucket liegt. Vorbelegt ist das sso_region der sso-session. Wird der S3-Speicherort als https://<bucket>.s3.<region>.amazonaws.com/<key> angegeben, wird die Region aus dieser URL verwendet.",
  bucketRegionElsewhere: (region: string) =>
    `Der Bucket liegt in ${region}. Korrigieren Sie die Region und speichern Sie erneut.`,
  bucketRegionUnverified:
    "Die Region des Buckets konnte nicht bestätigt werden. Prüfen Sie Bucket-Namen und Region und speichern Sie erneut.",
  startUrl: "Start-URL von IAM Identity Center",
  startUrlHelp: "Zum Beispiel https://example.awsapps.com/start",
  oidcRegion: "OIDC-Region",
  oidcRegionHelp:
    "Region der IAM-Identity-Center-Instanz, zum Beispiel ap-northeast-1.",
  accountId: "AWS-Konto-ID (12 Ziffern)",
  accountIdHelp: "Das Konto, dem die Rolle gehört, die das Objekt liest.",
  roleName: "Rollenname",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Verbindet mit ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] der manuellen Konfiguration. Verbindet mit ${startUrl} (${region}). Ändern Sie sie dort.`,
  identityCenterSessionHelp:
    "Auswahl aus den [sso-session …]-Abschnitten der manuellen Konfiguration. Sitzungen, deren IAM Identity Center bereits hinzugefügt ist, werden nicht aufgeführt.",
  identityCenterMethod: "Verbindungsmethode",
  identityCenterMethodHelp:
    "Die Portal-Sitzung übernimmt die Sitzung des AWS-Zugriffsportals, die Ihr Browser bereits hat; die Erweiterung hält kein Token. OIDC übernimmt ebenfalls die Anmeldung des Browsers bei IAM Identity Center. Es behält nur die Client-Registrierung und ein einstündiges Zugriffstoken, kein Refresh-Token. Ist das Token abgelaufen, öffnet Ihre nächste Aktion das Genehmigungsfenster erneut; es schließt sich von selbst, solange diese Anmeldung besteht. Wenn die API des Portals nicht mehr funktioniert, können Sie vorübergehend auf OIDC wechseln.",
  identityCenterMethodPortal: "Portal-Sitzung (Standard)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Diese Start-URL hat die Form awsapps.com, daher ist nur OIDC verfügbar. Um die Portal-Sitzung zu nutzen, setzen Sie das manuell konfigurierte sso_start_url auf die Form app.aws (https://ssoins-….portal.<region>.app.aws). Diese URL finden Sie in ~/.aws/config unter sso_start_url oder in den Einstellungen der IAM-Identity-Center-Console.",
  identityCenterPortalUnavailable:
    "Die Portal-Sitzung funktioniert mit einer Start-URL der Form app.aws (https://ssoins-….portal.<region>.app.aws).",
  portalAwaitingSignIn:
    "Das AWS-Zugriffsportal wurde in einem separaten Fenster geöffnet. Sobald Sie sich angemeldet haben, schließt sich das Fenster von selbst und der Vorgang wird fortgesetzt.",
  portalSessionRemaining: "Verbleibende Dauer der Portal-Sitzung",
  portalBroken:
    "Die API des AWS-Zugriffsportals hat eine unerwartete Antwort zurückgegeben. Sie könnte nach einer Änderung auf AWS-Seite nicht mehr funktionieren. Vorübergehend können Sie zur Methode OIDC wechseln.",
  portalSwitchToOidc: "Vorübergehend zu OIDC wechseln",
  portalSwitchedToOidc:
    "Zur Verbindungsmethode OIDC gewechselt. Melden Sie sich mit „Verbinden“ an. Um zur Portal-Sitzung zurückzukehren, wählen Sie in der Detailbearbeitung erneut „Verbindungsmethode“.",
  identityCenterNoSession:
    "Es ist keine sso-session zum Hinzufügen vorhanden. Schreiben Sie zuerst eine in die manuelle Konfiguration und aktivieren Sie sie.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `Eine ältere Einstellung nennt Konto ${accountId} und Rolle ${roleName} direkt. Die Auswahl eines Profils ersetzt sie.`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider aus der manuellen Konfiguration aktualisiert.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider nennen eine sso-session, die die manuelle Konfiguration nicht mehr hat. Nichts wurde gelöscht – stellen Sie die sso-session wieder her oder entfernen Sie den Provider.`,
  fetchProfile: "Profil, unter dem gelesen wird",
  fetchProfileHelp:
    "Der Name eines [profile …] in der manuellen Konfiguration. Eine Rolle, die kein Berechtigungssatz ist, ist über die Kette erreichbar, die dieses Profil bereits beschreibt. Beim Lesen von S3 ist es Pflicht. Ein Provider, dessen Konto und Rolle eine frühere Version gesetzt hat, verwendet sie weiter, solange dieses Feld leer ist.",
  roleNameHelp:
    "Name des IAM-Identity-Center-Berechtigungssatzes; er braucht Leserechte für das Objekt.",
  signedInAs: "Angemeldet als",
  keyVariables: "Variablen für den S3-Schlüssel",
  keyVariablesHelp:
    "Schreiben Sie eine in den Schlüssel der S3-Adresse, zum Beispiel users/{sso_user_name}/roles.ini. Jeder Abruf füllt sie mit dem Wert dieser Verbindung aus.",
  resolvedKey: "Gelesener S3-Schlüssel",
  resolvedKeyUnavailable:
    "Noch nicht ausgefüllt. Verbinden Sie sich oder prüfen Sie die Variablen im Schlüssel.",
  copyAsIni: "Als INI kopieren",
  copyAllAsIni: "Alle als INI kopieren",
  iniCopied:
    "Als INI kopiert. Fügen Sie es in die manuelle Konfiguration ein und aktivieren Sie es. Erst wenn Sie dort „Verbinden“ oder „Importieren“ drücken, wirkt sich etwas aus.",
  iniCopyFailed: "In die Zwischenablage konnte nicht geschrieben werden.",
  iniNothingToCopy: "Hier ist nichts, das sich als INI schreiben lässt.",
  iniPasteCaution:
    "Dieser Text ist für die manuelle Konfiguration dieser Erweiterung bestimmt. In ~/.aws/config nehmen manche Tools und SDKs, etwa AWS Extend Switch Roles und das AWS SDK for Java, dessen [sws-…]-Abschnitte als Profile oder warnen oder scheitern daran.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: Nur Provider mit IAM Identity Center können als INI geschrieben werden, daher wurde er ausgelassen.`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: Sein S3-Objekt wird als Konto und Rolle statt als Profil gelesen, daher wird sws_s3_profile nicht geschrieben. Ergänzen Sie es vor dem Einfügen in [sso-session ${session}].`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: Die Verbindungsmethode wird nicht geschrieben; ein aus [sso-session ${session}] hinzugefügter Provider beginnt mit der Standardmethode.`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: Ein aus [sso-session ${session}] hinzugefügter Provider liest außerdem die Identity-Center-API.`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: Wird als [sso-session ${session}] geschrieben, daher heißt ein daraus hinzugefügter Provider ${session}.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Ihr Provider liest S3 erst, wenn dies behoben ist.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Er hat einen sws_s3_-Schlüssel, den die Erweiterung nicht kennt.",
    "url-invalid": "sws_s3_url ist keine S3-Adresse (s3://bucket/key).",
    "region-invalid":
      "Die S3-Region ist keine Region, aus der die Erweiterung lesen kann.",
    "profile-missing": "sws_s3_profile fehlt.",
    "profile-unresolved":
      "sws_s3_profile nennt kein Profil, das zu einem Berechtigungssatz führt.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url enthält ${token}; das ist keine der Variablen {sso_user_name}, {sso_email} und {sso_attr:<Schlüssel>}.`,
  iniS3Declared: (session: string) =>
    `Gesetzt durch [sso-session ${session}] in der manuellen Konfiguration. Ändern Sie es dort.`,
  pendingState: "Wartet auf Verbindung",
  pendingFromManual: (session: string) =>
    `Aus [sso-session ${session}] in der manuellen Konfiguration.`,
  pendingHelp:
    "„Verbinden“ fragt nach Zugriff auf das IAM Identity Center und den S3-Bucket und meldet dann an. Vorher wird nichts gespeichert oder abgerufen, bevor Sie zustimmen.",
  settingsImportTitle:
    "Tag-Regeln und Einstellungen in der manuellen Konfiguration",
  settingsImportIntro:
    "Die manuelle Konfiguration enthält Tag-Regeln oder Einstellungen, die von Ihren abweichen. Nichts ändert sich, bis Sie sie importieren.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} → ${after}`,
  settingsImportNone: "Nicht gesetzt",
  settingsImportAction: "Importieren",
  settingsImportProblem: (where: string) =>
    `${where} wird nicht importiert: Die Erweiterung kennt diesen Namen oder diesen Wert nicht.`,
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
      "der Zugriff wurde verweigert; prüfen Sie, ob die Rolle das Objekt lesen darf (s3:GetObject). Ohne s3:ListBucket antwortet S3 auch bei einem fehlenden Objekt so",
    CONTENT_TYPE_REJECTED:
      "der Content-Type ist keiner, der als Text gelesen wird (zum Beispiel text/plain)",
    CONTENT_LENGTH_REJECTED:
      "der Inhalt ist zu groß, komprimiert oder nicht so lang wie angegeben",
    UTF8_REJECTED: "der Inhalt ist kein UTF-8-Text",
  },
  lastFetchLastSuccess: (when: string) => `Zuletzt erfolgreich ${when}.`,
  lastFetchLocal:
    "Diese Aufzeichnung gilt nur für diesen Browser; sie wird nicht synchronisiert.",
  loopback: "URL des lokalen Dienstes",
  loopbackHelp: "Zum Beispiel http://127.0.0.1:8765/config",
  optionsTitle: "Einstellungen von Session Workspace",
  optionsIntro:
    "Verwalten Sie hier den Provider, die manuelle Konfiguration und das Diagnoseprotokoll. Das Popup zeigt nur Verbindungsstatus und Aktionen.",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Manuelle Konfiguration",
  manualFieldLabel: "INI",
  sectionScript: "Skript",
  sectionAssistant: "Mit KI einrichten",
  sectionEffective: "Wirksame Konfiguration",
  sectionTags: "Tags",
  tagsIntro:
    "Einstellungen für Tags. Regeln werden von oben nach unten gelesen: Von den Regeln, die zu den Tags eines Profils passen, bestimmt die weiter oben stehende dessen Farbe und Sortiergewicht. Die eigenen Angaben color und sws_priority eines Profils haben Vorrang vor jeder Regel.",
  tagRulesTitle: "Regeln",
  tagRulesEmpty:
    "Noch keine Regeln. Wählen Sie unten ein Tag aus der Liste oder geben Sie einen Tag-Namen ein, um eine Regel hinzuzufügen.",
  tagRuleListed: "Anzeige in der Liste",
  tagListingNames: {
    always: "Immer auflisten",
    search: "Nur bei Suche auflisten",
  },
  tagRuleListedSearchHint:
    "Profile mit diesem Tag erscheinen nicht in der Popup-Liste, bis Sie suchen oder das Tag im Popup auswählen.",
  tagRuleColor: "Farbe",
  tagRuleNoColor: "Keine Farbe",
  tagRulePriority: "Sortiergewicht (sws_priority)",
  tagRulePriorityHelp: "Leer lassen für kein Gewicht.",
  tagRulePriorityInvalid: (limit: number) =>
    `Geben Sie eine ganze Zahl von -${limit} bis ${limit} ein.`,
  tagRuleMoveUp: "Nach oben",
  tagRuleMoveUpFor: (tag: string) => `Regel ${tag} nach oben verschieben`,
  tagRuleMoveDown: "Nach unten",
  tagRuleMoveDownFor: (tag: string) => `Regel ${tag} nach unten verschieben`,
  tagRuleDelete: "Löschen",
  tagRuleDeleteFor: (tag: string) => `Regel ${tag} löschen`,
  tagAddLabel: "Tag-Name",
  tagAddHelp:
    "Kleinbuchstaben, Ziffern sowie '.', '_' und '-', bis zu 32 Zeichen. Eine neue Regel beginnt mit „Immer auflisten“.",
  tagAddButton: "Regel hinzufügen",
  tagAddInvalid:
    "Ein Tag-Name besteht aus Kleinbuchstaben, Ziffern sowie '.', '_' und '-', bis zu 32 Zeichen.",
  tagAddDuplicate: (tag: string) => `Für ${tag} gibt es bereits eine Regel.`,
  tagAddFull: (limit: number) => `Es kann höchstens ${limit} Regeln geben.`,
  tagsInConfigTitle: "Tags in der Konfiguration",
  tagsInConfigHelp:
    "Die Tags, die die Profile in der wirksamen Konfiguration tragen, mit der Anzahl der Profile je Tag. Ein Tag ohne Regel kann trotzdem eine bekommen.",
  tagsInConfigEmpty:
    "Noch keine Tags in der Konfiguration. Schreiben Sie sie in sws_tags eines Profils, dann erscheinen sie hier.",
  tagCount: (count: number) => (count === 1 ? "1 Profil" : `${count} Profile`),
  tagHasRule: "Hat eine Regel",
  tagAddRuleFor: (tag: string) => `Regel für ${tag} hinzufügen`,
  optionsMenu: "Einstellungsbereiche",
  optionsProposalMark: "Vorschlag ausstehend",
  sectionAppearance: "Allgemein",
  appearanceTitle: "Anzeige",
  appearanceIntro: "Wie diese Einstellungsseite und das Popup aussehen.",
  sectionSession: "Sitzungen",
  sessionIntro:
    "Wie eine Sitzung beim Rollenwechsel erstellt und wie sie gehalten wird.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Zustand dieser Erweiterung teilen",
  stateReportIntro:
    "Fügen Sie dies bei einer Fehlermeldung ein. Es enthält Ihre Profilnamen, Kontonummern und Rollennamen unverändert. Es enthält keine Anmeldeinformationen und keine Token.",
  stateReportCopy: "Kopieren",
  stateReportRefresh: "Neu lesen",
  stateReportSave: "In Datei speichern",
  stateReportSaved: (name: string) =>
    `In Ihren Downloads als ${name} gespeichert.`,
  stateReportSavedNameCopied: (name: string) =>
    `In Ihren Downloads als ${name} gespeichert. Der Name liegt in der Zwischenablage.`,
  stateReportCopied: "Kopiert.",
  stateReportCopyFailed:
    "In die Zwischenablage konnte nicht geschrieben werden. Kopieren Sie den Inhalt von Hand aus dem Feld unten.",
  stateReportFailed: "Der Zustand konnte nicht gelesen werden.",
  themeLabel: "Erscheinungsbild",
  themeNames: {
    system: "Wie im Browser",
    light: "Hell",
    dark: "Dunkel",
  },
  localeLabel: "Anzeigesprache",
  localeSystem: "An den Browser anpassen",
  lifecycleAutomationLabel: "Automatische Sitzungsverwaltung",
  lifecycleAutomationHelp:
    "Übernimmt die Sitzung einer gewechselten Rolle selbstständig und erneuert sie, bevor sie abläuft. Ist dies ausgeschaltet, geschehen Erneuern und Übernehmen nur, wenn Sie es verlangen.",
  detailsSummary: "Details",
  consoleEnhancementsLabel: "Änderungen an der AWS Console",
  consoleEnhancementsHelp:
    "Was diese Erweiterung an den eigenen Seiten der AWS Console ändert. Jede Änderung lässt sich einzeln ausschalten.",
  consoleEnhancementNames: {
    headerTint: "Kopfzeile in der Farbe des Profils einfärben",
    quietSignOut: "Abmelden, ohne den Tab zu verlassen, den Sie lesen",
    renewalNotice: "Melden, wenn eine Sitzung im Hintergrund erneuert wurde",
    japaneseMenuFit:
      "Kontomenü bei japanischer Anzeige an seinen Inhalt anpassen (Umgehung eines Problems bei AWS)",
    tabGrouping: "Console-Tabs in Chrome-Tabgruppen zusammenfassen",
    sessionChooserNames:
      "Den Profilnamen auf der Sitzungsauswahl von AWS anzeigen",
    signedOutDialogGuard:
      "Tab nicht in eine andere Sitzung verschieben, wenn der Dialog für abgelaufene Sitzungen geschlossen wird",
    resumePrompt:
      "Auf abgelaufenen Seiten eine Schaltfläche zum Fortsetzen anzeigen",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Hat das Profil eine Farbe, wird die Kopfzeile der Console damit eingefärbt.",
    quietSignOut:
      "AWS beendet jede Abmeldung auf der Sitzungsauswahl. Ist diese Option an, geschieht das in einem Hintergrund-Tab, und die Seite, die Sie lesen, bleibt, wo sie ist.",
    renewalNotice:
      "Die Erneuerung selbst ist unsichtbar: Auf der Seite ändert sich nichts, und der Tab ist bereits auf der neuen Sitzung.",
    japaneseMenuFit:
      "Bei japanischer Console läuft das Kontomenü von AWS über seine eigene Breite hinaus, und die Schaltflächen am Rand lassen sich nur durch Scrollen erreichen. Mit dieser Option darf das Element auf die Breite seines Inhalts wachsen.",
    tabGrouping:
      "Bei mehreren geöffneten Sitzungen verrät die Tab-Leiste nicht, welcher Tab zu welchem Konto gehört. Dies fasst die Tabs je Konto zusammen, benannt nach aws_account_name oder, falls das fehlt, nach dem Kontoalias von AWS. Ein Konto ohne beides wird nicht gruppiert. Standardmäßig aus.",
    sessionChooserNames:
      "Die Auswahl von AWS listet Sitzungen nach Kontonummer (in Vierergruppen) und nach Rolle auf. Der Name, unter dem Sie sie führen, ist der des Profils; er wird deshalb oben auf jede Karte gesetzt. Nichts, was AWS dort platziert hat, wird verändert.",
    signedOutDialogGuard:
      "Läuft eine Sitzung ab, zeigt AWS einen Dialog. Wird er durch einen Klick außerhalb oder mit Esc geschlossen, wechselt der Tab ohne Nachfrage zu einer anderen aktiven Sitzung. Mit dieser Option bewirken diese Schließvorgänge nichts. Die Anmelde-Schaltfläche des Dialogs lädt stattdessen die Seite neu, sodass die Sitzungsauswahl von AWS entscheidet.",
    resumePrompt:
      "Setzt eine Schaltfläche zum Fortsetzen auf eine Seite, deren Sitzung abgelaufen ist. Ist die Option aus, wird das Ablaufen dennoch vermerkt, sodass das Popup der Erweiterung die Sitzung trotzdem fortsetzen kann.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Gerade weil es unsichtbar ist, muss man etwas sagen: Bliebe alles still, würde man lernen, dass eine AWS Console nie abläuft, und es erst im ersten Browser ohne diese Erweiterung anders erfahren.",
    japaneseMenuFit:
      "Standardmäßig aus, weil es AWS' eigenes Markup betrifft – alles andere in dieser Liste berührt nur, was diese Erweiterung selbst auf die Seite gesetzt hat. Das Überlaufen wurde ohne installierte Erweiterung gemessen. Es gibt keine Größe vor, sondern lockert nur eine Grenze; sobald AWS das Layout behebt, wird diese Option gegenstandslos, statt mit ihm in Konflikt zu geraten.",
    tabGrouping:
      "Standardmäßig aus, weil es nicht eine Seite, sondern den Browser betrifft. Die Tab-Leiste gehört Ihnen: Sie ordnen sie selbst an, und sie wird mit jedem anderen geöffneten Tab geteilt. Sie für jemanden umzuordnen, der nicht darum gebeten hat, ist ein größerer Eingriff als alles andere hier. Der Name wird immer je Konto festgelegt; so kann die Zahl der Gruppen nie die Zahl der geöffneten Konten übersteigen. Wenn sich zwei Profile desselben Kontos über den Namen uneinig sind, wird keiner gewählt und das Konto nicht gruppiert. Ein Tab in einer von Ihnen angelegten Gruppe bleibt, wo er ist. Ein Tab in einer Gruppe, die diese Funktion benannt hat, wird neu eingeordnet, wenn seine Sitzung zu einem anderen Konto wechselt – halb eingeordnet würde die Tab-Leiste etwas Unwahres über diesen Tab sagen. Ein Tab, der in ein anderes Fenster gezogen wird, wird wieder in seine Gruppe eingeordnet, weil Chrome ihn dabei aus seiner Gruppe entfernt hat.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Im selben Konto aus einer offenen Sitzung direkt wechseln",
  sameAccountSwitchingHelp:
    "Ist das angegebene source_profile nicht geöffnet und liegt genau eine offene Sitzung im Konto des Ziels, wird der Wechsel stattdessen von dieser Sitzung aus gesendet. So funktioniert ein Wechsel von ReadOnly zu Admin innerhalb eines Kontos genau so, wie es beschrieben ist.",
  sameAccountSwitchingDetail:
    "~/.aws/config legt fest, dass eine role_arn über ihr source_profile erreicht wird, und standardmäßig wird der Wechsel von dort aus gesendet. Das gewährt nichts: Die Anfrage ist dieselbe, die die Rollenwechselseite der Console stellen würde, und dieselbe Vertrauensrichtlinie entscheidet. Nur welche Ihrer eigenen Sitzungen sie sendet, ändert sich.",
  sameAccountEntryLegend:
    "Wahl einer anderen Rolle des bereits angezeigten Kontos",
  sameAccountEntryHelp:
    "Was geschieht, wenn die gewählte Rolle zum selben Konto gehört wie der Tab vor Ihnen. Die Wahl eines anderen Kontos fügt wie bisher immer eine Sitzung hinzu.",
  sameAccountEntryNames: {
    ask: "Jedes Mal fragen",
    add: "Sitzung hinzufügen (wie bisher)",
    replace: "Sitzung ersetzen",
  },
  sameAccountEntryHelps: {
    ask: "Zwischen Hinzufügen und Ersetzen wird im entscheidenden Moment gewählt. Das ist der Standard.",
    add: "Das macht prism von sich aus. Jede Rolle erhält einen eigenen Slot, sodass sich der Hostname ändert und eine Sitzung mehr besteht.",
    replace:
      "Schließt die gerade angesehene Sitzung, wechselt und überträgt die geöffnete Seite auf den Host der neuen Sitzung. Der Pfad bleibt erhalten, und die Zahl der Sitzungen wächst nicht.",
  },
  sameAccountEntryDetail: {
    ask: "Ersetzen schließt eine Sitzung, und das sollte nicht unangekündigt geschehen – ausgeschaltet würde es dagegen niemand je finden.",
    replace:
      "Der Wechsel erfolgt weiterhin von der Basis aus, sodass keine Rolle einer anderen vertrauen muss. Das macht es dort handhabbar, wo es Hunderte Konten gibt.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} Min.`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} Std. ${minutes} Min.`,
  spanDays: (days: number) => (days === 1 ? "1 Tag" : `${days} Tage`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
