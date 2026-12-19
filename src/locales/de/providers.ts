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
  sourceKindHelp: {
    "identity-center":
      "Liest die Konten und Rollen, die Ihnen in diesem IAM Identity Center zugewiesen sind. Es gibt dafür keine Einstellungen.",
    s3: "Liest ein Konfigurationsobjekt aus S3. Geben Sie unten seine S3-URL ein.",
  },
  authStateNames: {
    connected: "Verbunden",
    unreachable: "AWS nicht erreichbar",
    expired: "Abgelaufen",
    "not-connected": "Nicht verbunden",
  },
  providersIntro:
    "Provider rufen die Konfiguration für das Skript ab. Jeder aktivierte Provider wird dem Skript als Quelle übergeben. Die Konfigurationsdatei ist kein Provider und hat einen eigenen Eintrag im Menü.",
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
  refreshAllHelp:
    "Ruft von jedem aktivierten Provider ab und führt das Skript erneut aus. Jede Zeile zeigt ihr eigenes Ergebnis.",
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
  providerTooLarge:
    "Die Provider-Liste ist zu groß zum Synchronisieren. Kürzen Sie die Namen, S3-Schlüssel oder Start-URLs, oder entfernen Sie einen Provider.",
  columnName: "Name",
  columnKind: "Typ",
  columnTarget: "Ziel",
  portal: "Portal",
  columnAuth: "Autorisierung",
  columnSources: "Datenquellen",
  providerSources: "Datenquellen",
  providerSourcesHelp:
    "Was über diese Verbindung abgerufen wird. Wählen Sie beides, erhält das Skript von diesem Provider zwei Quellen.",
  providerSourcesRequired:
    "Wählen Sie mindestens eine Datenquelle. Ohne Datenquelle ruft dieser Provider nichts ab.",
  providerSourcesNone: "Keine",
  providerTags: "Tags",
  editorAddTitle: "Provider hinzufügen",
  detailsTitle: "Provider-Details",
  detailsSettingsTitle: "Einstellungen",
  providerName: "Name",
  providerNameHelp:
    "Der Name in der Liste. Beim Umbenennen bleiben die Anmeldung und die abgerufenen Daten erhalten.",
  providerNameFromSession:
    "Der Name der sso-session in der Konfigurationsdatei. Zum Umbenennen bearbeiten Sie die Konfigurationsdatei.",
  saveAndConnect: "Speichern und verbinden",
  s3ListAfterConnect:
    "Nach dem Verbinden können Sie das Konto und den Berechtigungssatz aus einer Liste auswählen.",
  providerKind: "Typ",
  providerKindHelp:
    "S3 meldet sich über IAM Identity Center an. Ein lokaler Dienst ist ein HTTP-Endpunkt auf 127.0.0.1.",
  projectKindHelp:
    "Liest die AWS-Projekte (Builder ID), bei denen dieser Browser angemeldet ist. Es wird kein Token gespeichert. Ein Browser kann nur einen solchen Provider haben, und er heißt immer „AWS-Projekte“. Beim Speichern wird einmal abgerufen.",
  providerEnabled: "Aktiviert",
  providerEnabledHelp:
    "Ein deaktivierter Provider behält seine Einstellungen, wird aber nicht abgerufen und nicht an das Skript übergeben.",
  cancel: "Abbrechen",
  stateDisabled: "Deaktiviert",
  stateSignedOut: "Nicht angemeldet",
  stateNotFetched: "Noch nicht abgerufen",
  uri: "S3-URL (s3://bucket/key)",
  uriHelp:
    "Das Konfigurationsobjekt, als s3://<bucket>/<key> oder https://<bucket>.s3.<region>.amazonaws.com/<key>. Beim Speichern wird nur Zugriff auf den regionalen Host dieses Buckets angefordert.",
  s3Region: "Bucket-Region",
  s3RegionHelp:
    "Die Region, in der der Bucket liegt. Standardmäßig das sso_region der sso-session. Bei einer URL der Form https://<bucket>.s3.<region>.amazonaws.com/<key> wird die Region aus der URL verwendet.",
  s3RegionDefaultChoice: (region: string) => `Standard (${region})`,
  s3RegionOther: "Region eingeben",
  s3RegionTyped: "Region",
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
  roleName: "Berechtigungssatz",
  accountChoice: "AWS-Konto",
  accountChoicePlaceholder: "Konto auswählen",
  accountChoiceOther: "Konto-ID eingeben",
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
    "Wählen Sie aus den [sso-session …]-Abschnitten der Konfigurationsdatei. Sitzungen, deren IAM Identity Center bereits hinzugefügt ist, werden nicht aufgeführt.",
  identityCenterMethod: "Verbindungsmethode",
  identityCenterMethodHelp:
    "Die Portal-Sitzung nutzt die Anmeldung Ihres Browsers am AWS-Zugriffsportal; die Erweiterung speichert kein Token. OIDC nutzt ebenfalls die Anmeldung Ihres Browsers bei IAM Identity Center und speichert nur die Client-Registrierung und ein einstündiges Zugriffstoken, kein Refresh-Token. Ist das Token abgelaufen, öffnet Ihre nächste Aktion das Genehmigungsfenster erneut; es schließt sich von selbst, solange Sie noch angemeldet sind. Wenn die Portal-API nicht mehr funktioniert, können Sie vorübergehend zu OIDC wechseln.",
  identityCenterMethodPortal: "Portal-Sitzung (Standard)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Diese Start-URL hat die Form awsapps.com, daher ist nur OIDC verfügbar. Um die Portal-Sitzung zu nutzen, ändern Sie sso_start_url in der Konfigurationsdatei auf die Form app.aws (https://ssoins-….portal.<region>.app.aws). Diese URL finden Sie unter sso_start_url in ~/.aws/config oder in den Einstellungen der IAM-Identity-Center-Console.",
  identityCenterPortalUnavailable:
    "Die Portal-Sitzung braucht eine Start-URL der Form app.aws (https://ssoins-….portal.<region>.app.aws).",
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
    "Zeigt ein Tab ein noch nicht eingerichtetes IAM Identity Center-Portal, wird hier, am Symbol in der Symbolleiste und im Pop-up angeboten, es hinzuzufügen.",
  providerCacheMaxAgeLabel: "Minuten bis zum erneuten Abruf der Liste",
  providerCacheManual: "Nur manuell",
  providerCacheMaxAgeHelp:
    "Beim Öffnen des Popups oder der Optionsseite wird ein Provider erneut abgerufen, wenn sein letzter Abruf länger zurückliegt. Direkt nach einer Anmeldung oder Verbindung und beim manuellen Aktualisieren wird immer abgerufen.",
  portalTabDialogTitle: "Portal hinzufügen",
  portalTabDialogMessage: (startUrl: string) =>
    `Fügt der Konfigurationsdatei einen [sso-session …]-Abschnitt mit sso_start_url = ${startUrl} hinzu und fährt dann mit dem Hinzufügen des Providers fort.`,
  portalTabSessionName: "Name der sso-session",
  portalTabAddFailed: (name: string) =>
    `[sso-session ${name}] konnte der Konfigurationsdatei nicht hinzugefügt werden.`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider aus der Konfigurationsdatei aktualisiert.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider verwenden eine sso-session, die nicht mehr in der Konfigurationsdatei steht. Nichts wurde gelöscht. Fügen Sie die Sitzung wieder hinzu oder entfernen Sie den Provider.`,
  providersUnlinked: (unlinked: string) =>
    `Bei ${unlinked} Providern fehlt die [sso-session] in der Konfigurationsdatei. Die Provider bleiben erhalten; beim Speichern wird sie wieder hinzugefügt.`,
  roleNameHelp:
    "Name des Berechtigungssatzes in IAM Identity Center, der das Objekt liest. Er kann * enthalten, und mehrere lassen sich durch Kommas trennen. Es gilt das erste Muster, das genau auf einen zugewiesenen Berechtigungssatz passt.",
  signedInAs: "Angemeldet als",
  keyVariables: "Variablen für den S3-Schlüssel",
  keyVariablesHelp:
    "Verwenden Sie diese im Schlüssel der S3-URL, zum Beispiel users/{sso_user_name}/roles.ini. Bei jedem Abruf werden sie mit den Werten des angemeldeten Benutzers ausgefüllt.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Ihr Provider liest S3 erst, wenn dies behoben ist.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Er hat einen sws_s3_-Schlüssel, den die Erweiterung nicht kennt.",
    "url-invalid": "sws_s3_url ist keine S3-URL (s3://bucket/key).",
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
  pendingHelp:
    "„Verbinden“ fragt nach Zugriff auf das IAM Identity Center und den S3-Bucket dieses Providers und meldet Sie dann an. Bis Sie zustimmen, wird nichts gespeichert oder abgerufen.",
  pendingHelpIdentityCenter:
    "„Verbinden“ fragt nach Zugriff auf das IAM Identity Center dieses Providers und meldet Sie dann an. Bis Sie zustimmen, wird nichts gespeichert oder abgerufen.",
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
  lastFetchLocal:
    "Nur in diesem Browser gespeichert. Wird nicht synchronisiert.",
  loopback: "URL des lokalen Dienstes",
  loopbackHelp: "Zum Beispiel http://127.0.0.1:8765/config",
  optionsTitle: "Einstellungen von Session Workspace",
  optionsIntro:
    "Hier verwalten Sie die Provider, die Konfigurationsdatei und das Diagnoseprotokoll. Das Popup zeigt nur den Verbindungsstatus und Aktionen.",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Konfigurationsdatei",
  manualFieldLabel: "INI",
  sectionScript: "Skript",
  sectionAssistant: "Mit KI einrichten",
  sectionEffective: "Wirksame Konfiguration",
  sectionTags: "Tags",
  tagsIntro:
    "Regeln gelten von oben nach unten. Von den Regeln, die zu den Tags eines Profils passen, legt die oberste dessen Farbe und Sortiergewicht fest. Die eigenen Werte color und sws_priority eines Profils haben Vorrang vor jeder Regel; bei Farben kann die Einstellung unten den Regeln den Vorrang geben.",
  tagPreferColorLabel:
    "Tag-Farben haben Vorrang vor dem Wert color eines Profils",
  tagPreferColorHelp:
    "Ist dies an, erhält ein Profil, das zu einer Regel mit Farbe passt, die Farbe der Regel, auch wenn es einen eigenen Wert color hat. Verwenden Sie dies, wenn jedes Profil einen Wert color hat, wie bei aus AESR übernommenen Konfigurationen. Sortiergewichte bleiben unverändert.",
  tagsDetail:
    "Profile mit einem Tag, das auf „Nur bei Suche auflisten“ steht, erscheinen nicht in der Popup-Liste, bis Sie suchen oder das Tag im Popup auswählen. Farben erscheinen in der Popup-Liste und in der Kopfzeile der AWS Console. Sortiergewichte wirken nur, wenn im Popup die Sortierung „Nach sws_priority“ gewählt ist.",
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
  tagRuleColorCode: "Farbcode",
  tagRuleColorInvalid: "Geben Sie einen Farbcode wie #1a73e8 ein.",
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
    "Tags der Profile in der wirksamen Konfiguration, mit der Anzahl der Profile je Tag. Sie können für jedes Tag eine Regel hinzufügen.",
  tagsInConfigEmpty:
    "Noch keine Tags in der Konfiguration. Schreiben Sie sie in sws_tags eines Profils, dann erscheinen sie hier.",
  tagCount: (count: number) => (count === 1 ? "1 Profil" : `${count} Profile`),
  tagHasRule: "Hat eine Regel",
  tagAddRuleFor: (tag: string) => `Regel für ${tag} hinzufügen`,
  optionsMenu: "Einstellungsbereiche",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Vorschlag ausstehend",
  sectionAppearance: "Allgemein",
  appearanceTitle: "Anzeige",
  appearanceIntro: "Wie diese Einstellungsseite und das Popup aussehen.",
  sectionSession: "Sitzungen",
  sessionIntro:
    "Wie Sitzungen beim Rollenwechsel erstellt und gehalten werden.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Zustand dieser Erweiterung teilen",
  stateReportIntro:
    "Fügen Sie dies ein, wenn Sie ein Problem melden. Es enthält Profilnamen, Konto-IDs und Rollennamen unverändert. Anmeldeinformationen und Token sind nicht enthalten.",
  stateReportCopy: "Kopieren",
  stateReportRefresh: "Aktualisieren",
  stateReportSave: "In Datei speichern",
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
    "Setzt die Sitzung einer gewechselten Rolle automatisch fort und erneuert sie, bevor sie abläuft. Ist dies aus, werden Sitzungen nur auf Ihre Anforderung erneuert und fortgesetzt.",
  detailsSummary: "Details",
  helpButtonLabel: (name: string) => `Info zu „${name}“`,
  featureHelp: {
    sameAccountRole:
      "Wählen Sie im Popup eine andere Rolle im selben Konto, werden Sie gefragt, ob sie neben der aktuellen Sitzung geöffnet werden soll oder ob die aktuelle Sitzung geschlossen und gewechselt werden soll. Wird sie hinzugefügt, bleiben beide Sitzungen nebeneinander geöffnet.",
    resume:
      "Läuft eine Sitzung ab, zeigt die Seite eine Schaltfläche zum Fortsetzen der Rolle. Bis Sie sie drücken, geschieht nichts. Beim Drücken wird die Rolle fortgesetzt und dieselbe Seite erneut geöffnet.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Der Wechsel zu einer Rolle in einem anderen Konto öffnet eine neue Sitzung, sodass Produktion und Entwicklung gleichzeitig geöffnet bleiben können. Die Kopfzeile der AWS Console zeigt die Farbe des jeweiligen Profils. Solange „${tabGroupingName}“ eingeschaltet ist, werden die Tabs jedes Kontos gruppiert.`,
    tagFilter:
      "Tags mit einer Regel erscheinen unten in der linken Spalte des Popups. Drücken Sie welche, um nur die Profile aufzulisten, die alle gedrückten Tags haben; erneutes Drücken nimmt ein Tag wieder heraus. Die Auswahl bleibt auf diesem Gerät erhalten.",
  },
  consoleEnhancementsLabel: "Änderungen an der AWS Console",
  consoleEnhancementsHelp:
    "Änderungen, die diese Erweiterung an Seiten der AWS Console vornimmt. Sie können jede einzeln ausschalten.",
  consoleEnhancementNames: {
    headerTint: "Kopfzeile in der Farbe des Profils einfärben",
    quietSignOut: "Beim Abmelden im aktuellen Tab bleiben",
    renewalNotice:
      "Hinweis anzeigen, wenn eine Sitzung im Hintergrund erneuert wird",
    japaneseMenuFit: "Kontomenü bei japanischer Anzeige passend verbreitern",
    tabGrouping: "Console-Tabs nach Konto gruppieren",
    sessionChooserNames: "Profilnamen in der Sitzungsauswahl von AWS anzeigen",
    signedOutDialogGuard:
      "In der Sitzung bleiben, wenn der Dialog für abgelaufene Sitzungen geschlossen wird",
    resumePrompt:
      "Auf abgelaufenen Seiten eine Schaltfläche zum Fortsetzen anzeigen",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Hat das Profil eine Farbe, verwendet die Kopfzeile der Console sie.",
    quietSignOut:
      "AWS öffnet nach jeder Abmeldung seine Sitzungsauswahl. Ist dies an, geschieht das in einem Hintergrund-Tab, und die aktuelle Seite bleibt geöffnet.",
    renewalNotice:
      "Das Erneuern einer Sitzung ändert nichts auf der Seite. Ist dies an, zeigt die Seite einen Hinweis, dass die Sitzung erneuert wurde.",
    japaneseMenuFit:
      "Auf Japanisch ist das Kontomenü von AWS breiter als sein Rahmen, sodass die Schaltflächen am Rand nur durch Scrollen erreichbar sind. Ist dies an, wird das Menü passend verbreitert.",
    tabGrouping:
      "Fasst Console-Tabs je Konto zusammen, benannt nach aws_account_name oder, falls das fehlt, nach dem AWS-Kontoalias. Konten ohne beides werden nicht gruppiert.",
    sessionChooserNames:
      "Die Sitzungsauswahl von AWS listet Sitzungen nach Konto-ID und Rolle auf. Dies setzt den Profilnamen oben auf jede Karte und ändert sonst nichts.",
    signedOutDialogGuard:
      "Läuft eine Sitzung ab, zeigt AWS einen Dialog. Ein Klick außerhalb oder Esc schaltet den Tab ohne Nachfrage auf eine andere offene Sitzung um. Ist dies an, bewirken beide nichts. Die Anmelde-Schaltfläche des Dialogs lädt dieselbe Seite neu.",
    resumePrompt:
      "Zeigt auf einer Seite mit abgelaufener Sitzung die Schaltfläche „Diese Rolle fortsetzen“. Ist dies aus, können Sie die Sitzung weiterhin über das Popup fortsetzen.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Der Hinweis soll Sie daran erinnern, dass Sitzungen ablaufen.",
    tabGrouping:
      "Tabs in Gruppen, die Sie selbst angelegt haben, werden nicht verschoben.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Im selben Konto aus einer offenen Sitzung direkt wechseln",
  sameAccountSwitchingHelp:
    "Ist die Sitzung von source_profile nicht geöffnet, aber genau eine Sitzung im selben Konto, wird der Wechsel von dieser Sitzung aus gemacht.",
  sameAccountSwitchingDetail:
    "In ~/.aws/config wird eine role_arn über ihr source_profile erreicht, und standardmäßig wird der Wechsel von dort aus gemacht. Diese Einstellung gewährt keine zusätzlichen Berechtigungen: Die Anfrage ist dieselbe wie die der Rollenwechselseite der Console, und die Vertrauensrichtlinie der Rolle entscheidet weiterhin. Geändert wird nur, welche Ihrer Sitzungen sie sendet.",
  sameAccountEntryLegend: "Wenn Sie eine andere Rolle im selben Konto wählen",
  sameAccountEntryHelp:
    "Was geschieht, wenn Sie eine Rolle im selben Konto wie der aktuelle Tab wählen. Eine Rolle in einem anderen Konto fügt wie bisher eine Sitzung hinzu.",
  sameAccountEntryNames: {
    ask: "Jedes Mal fragen",
    add: "Sitzung hinzufügen (wie bisher)",
    replace: "Sitzung ersetzen",
  },
  sameAccountEntryHelps: {
    ask: "Jedes Mal zwischen Hinzufügen und Ersetzen wählen. Das ist der Standard.",
    add: "Standardverhalten von AWS. Jede Rolle wird als eigene Sitzung geöffnet, daher haben Sie eine Sitzung mehr.",
    replace:
      "Schließt die aktuelle Sitzung, wechselt und öffnet dieselbe Seite in der neuen Sitzung. Die Zahl der Sitzungen bleibt gleich.",
  },
  sameAccountEntryDetail: {
    ask: "Ersetzen schließt eine Sitzung, daher sollte es nicht ohne Nachfrage geschehen.",
    replace:
      "Der Wechsel startet weiterhin von der Quellsitzung, daher müssen Rollen einander nicht vertrauen.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} Min.`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} Std. ${minutes} Min.`,
  spanDays: (days: number) => (days === 1 ? "1 Tag" : `${days} Tage`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
