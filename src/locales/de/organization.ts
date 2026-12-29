import type { OrganizationCopy } from "../en/organization";

export const organizationCopyDe: OrganizationCopy = {
  title: "Organisation",
  intro: "Einstellungen, die der Administrator Ihrer Organisation verteilt.",
  setupCodeSummary: "Wenn sich ein Einrichtungslink nicht öffnen lässt",
  setupCodeLabel:
    "Fügen Sie den Link ein, den Ihr Administrator Ihnen gegeben hat",
  setupCodeContinue: "Weiter",
  fromSetup: (accountId: string, startUrl: string) =>
    `Liest aus Konto ${accountId}, nachdem Sie sich unter ${startUrl} angemeldet haben`,
  fromPolicy: "Aus der Browser-Richtlinie",
  policyOffer:
    "Die Browser-Richtlinie gibt an, wo die Einstellungen Ihrer Organisation liegen.",
  iniOffer: (sessionName: string) =>
    `Der Abschnitt [sso-session ${sessionName}] der Konfigurationsdatei gibt an, wo die Einstellungen Ihrer Organisation liegen.`,
  discoveredOffer:
    "Ihr Administrator hat Ihnen den Berechtigungssatz zugewiesen, der die Einstellungen Ihrer Organisation bereitstellt.",
  permissionSets: (patterns: string) => `Berechtigungssatz: ${patterns}`,
  setUp: "Einrichten",
  connectFirst: (sessionName: string) =>
    `Verbinden Sie zuerst den Provider ${sessionName} und richten Sie dann die Organisation ein.`,
  status: {
    "waiting-for-sign-in":
      "Melden Sie sich beim Provider an, um die Einstellungen Ihrer Organisation zu lesen.",
    "not-assigned":
      "Das Einstellungskonto ist Ihnen nicht zugewiesen, daher werden seine Einstellungen nicht gelesen.",
    "permission-set-ambiguous":
      "Mehr als einer Ihrer Berechtigungssätze im Einstellungskonto passt, daher werden seine Einstellungen nicht gelesen.",
    unreadable:
      "Die Einstellungen Ihrer Organisation konnten nicht gelesen werden.",
    "no-document": "Ihre Organisation hat keine Einstellungen veröffentlicht.",
    "document-invalid":
      "Die Einstellungen Ihrer Organisation haben kein gültiges Format. Es wurde nichts angewendet.",
    "document-newer":
      "Aktualisieren Sie diese Erweiterung auf eine neuere Version, um die Einstellungen Ihrer Organisation zu verwenden.",
    "awaiting-review":
      "Die Einstellungen Ihrer Organisation warten auf Ihre Prüfung.",
    applied: "Angewendet.",
  },
  checkedAt: (time: string) => `Zuletzt geprüft ${time}`,
  refresh: "Erneut prüfen",
  forget: "Nicht mehr verwenden",
  forgetHelp: "Der Provider und die bereits angewendeten Werte bleiben.",
  reviewIntro:
    "„Festgelegt“-Werte lassen sich während der Anwendung nicht ändern, „Empfohlen“-Werte später schon.",
  apply: "Anwenden",
  notConnected:
    "Einige Provider Ihrer Organisation sind nicht verbunden. Verbinden Sie sie über die Provider-Liste in den Einstellungen.",
  fixed: "Festgelegt",
  recommended: "Empfohlen",
  settingsHeading: "Einstellungen",
  tagRulesHeading: "Tag-Regeln",
  providersHeading: "Provider",
  scriptHeading: "Skript",
  scriptOffered:
    "Ihre Organisation stellt dieses Skript bereit. Es wird erst ausgeführt, nachdem Sie es im Skript-Editor übernommen haben.",
  scriptAdopted:
    "Ihr Skript ist das Skript, das Ihre Organisation bereitstellt.",
  openScript: "Im Skript-Editor öffnen",
  skipped: (count: number) =>
    `${count} Einträge wurden nicht hinzugefügt, weil das Limit überschritten war.`,
  administered: "Von Ihrem Administrator festgelegt",
  fromOrganization: "Von Ihrer Organisation",
  popupReview: "Einstellungen der Organisation warten auf Ihre Prüfung",
  popupDiscovered:
    "Ihre Organisation stellt Einstellungen für diese Erweiterung bereit",
  setup: {
    title: "Organisation einrichten",
    intro:
      "Damit kann die Erweiterung die Einstellungen lesen, die Ihre Organisation verteilt. Bis Sie zustimmen, ändert sich nichts.",
    startUrl: "Start-URL",
    region: "Region",
    account: "Einstellungskonto",
    role: "Berechtigungssatz",
    bucket: "Bucket",
    adding: "Für diese Start-URL wird ein Provider hinzugefügt.",
    existing:
      "Für diese Start-URL gibt es bereits einen Provider. Er wird verwendet.",
    approve: "Zustimmen und anmelden",
    cancel: "Abbrechen",
    invalid: "Dieser Einrichtungslink ist nicht gültig.",
    newer:
      "Aktualisieren Sie diese Erweiterung auf eine neuere Version, um diesen Einrichtungslink zu verwenden.",
    permissionDenied:
      "Die Berechtigung wurde abgelehnt. Es wurde nichts hinzugefügt.",
    full: "Die Provider-Liste ist voll. Entfernen Sie einen Provider und öffnen Sie den Einrichtungslink erneut.",
    disabled:
      "Der Provider für diese Start-URL ist deaktiviert. Aktivieren Sie ihn auf der Einstellungsseite und öffnen Sie den Einrichtungslink erneut.",
    failed: "Der Provider konnte nicht hinzugefügt werden.",
    signingIn: "Melden Sie sich im geöffneten Fenster an.",
    signInAgain: "Erneut anmelden",
    reading: "Die Einstellungen Ihrer Organisation werden gelesen…",
    applied:
      "Die Einstellungen Ihrer Organisation wurden angewendet. Sie können diesen Tab schließen.",
    openSettings: "Einstellungen öffnen",
    portalIntro:
      "Dieser Schritt fügt das folgende Portal zur Erweiterung hinzu. Bis Sie zustimmen, ändert sich nichts.",
    portalAdding:
      "Das Portal wird hinzugefügt. Nach Ihrer Zustimmung melden Sie sich bei diesem Portal an.",
    portalExisting:
      "Das Portal ist bereits hinzugefügt und wird verwendet. Nach Ihrer Zustimmung melden Sie sich bei diesem Portal an.",
    portalAdded:
      "Das Portal wurde hinzugefügt. Melden Sie sich im geöffneten Fenster an.",
    portalConnected: "Mit dem Portal verbunden.",
  },
};
