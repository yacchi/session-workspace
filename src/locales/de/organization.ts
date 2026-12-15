import type { OrganizationCopy } from "../en/organization";

export const organizationCopyDe: OrganizationCopy = {
  title: "Organisation",
  experimental: "Experimentell",
  intro:
    "Einstellungen, die der Administrator Ihrer Organisation verteilt. Kostenlos, solange die Funktion experimentell ist.",
  notSetUp:
    "Nicht eingerichtet. Fügen Sie den Einrichtungscode ein, den Ihr Administrator Ihnen gesendet hat, oder legen Sie dies über die Browser-Richtlinie fest.",
  setupCodeLabel: "Einrichtungscode",
  setupCodeContinue: "Weiter",
  fromSetup: (accountId: string, startUrl: string) =>
    `Aus Konto ${accountId}, gelesen über ${startUrl}`,
  fromPolicy: "Aus der Browser-Richtlinie",
  status: {
    "waiting-for-sign-in":
      "Melden Sie sich beim Provider an, um die Einstellungen Ihrer Organisation zu lesen.",
    "not-assigned":
      "Das Einstellungskonto ist Ihnen nicht zugewiesen, daher werden seine Einstellungen nicht gelesen.",
    unreadable:
      "Die Einstellungen Ihrer Organisation konnten nicht gelesen werden.",
    "no-certificate":
      "Ihre Organisation hat kein Zertifikat, daher werden ihre Einstellungen nicht angewendet. Der Provider bleibt bestehen.",
    "certificate-invalid":
      "Das Zertifikat Ihrer Organisation ist nicht gültig, daher werden ihre Einstellungen nicht angewendet.",
    "certificate-expired":
      "Das Zertifikat Ihrer Organisation ist abgelaufen, daher werden ihre Einstellungen nicht mehr angewendet.",
    "no-document": "Ihre Organisation hat keine Einstellungen veröffentlicht.",
    "document-invalid":
      "Die Einstellungen Ihrer Organisation konnten nicht verarbeitet werden. Es wurde nichts angewendet.",
    "document-newer":
      "Die Einstellungen Ihrer Organisation erfordern eine neuere Version dieser Erweiterung.",
    "awaiting-review":
      "Die Einstellungen Ihrer Organisation warten auf Ihre Prüfung.",
    applied: "Angewendet.",
  },
  validUntil: (date: string) => `Zertifikat gültig bis ${date}`,
  expiredOn: (date: string) => `Zertifikat abgelaufen am ${date}`,
  checkedAt: (time: string) => `Zuletzt geprüft ${time}`,
  refresh: "Erneut prüfen",
  forget: "Nicht mehr verwenden",
  forgetHelp:
    "Der Provider bleibt bestehen. Bereits angewendete Werte bleiben als Ihre eigenen erhalten.",
  reviewIntro:
    "Beim Anwenden werden diese Werte gesetzt. Festgelegte Werte können nicht geändert werden, solange sie gelten. Empfohlene Werte sind ein Ausgangspunkt, den Sie ändern können.",
  apply: "Anwenden",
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
    `Nicht hinzugefügt, weil kein Platz war: ${count}.`,
  administered: "Von Ihrem Administrator festgelegt",
  fromOrganization: "Von Ihrer Organisation",
  popupReview: "Einstellungen der Organisation warten auf Ihre Prüfung",
  setup: {
    title: "Organisation einrichten",
    intro:
      "Dieser Link fügt einen IAM-Identity-Center-Provider hinzu und liest nach Ihrer Anmeldung die Einstellungen Ihrer Organisation. Nichts ändert sich, bis Sie zustimmen.",
    openedFrom: "Geöffnet von",
    unknown: "Unbekannt",
    startUrl: "Start-URL",
    region: "Region",
    account: "Einstellungskonto",
    role: "Gelesen als",
    bucket: "Bucket",
    existing:
      "Für diese Start-URL gibt es bereits einen Provider. Er wird verwendet.",
    approve: "Zustimmen und anmelden",
    cancel: "Abbrechen",
    invalid: "Dieser Einrichtungslink ist nicht gültig.",
    newer:
      "Dieser Einrichtungslink erfordert eine neuere Version dieser Erweiterung.",
    permissionDenied:
      "Die Berechtigung wurde abgelehnt. Es wurde nichts hinzugefügt.",
    full: "Die Provider-Liste ist voll. Entfernen Sie einen Provider und öffnen Sie den Link erneut.",
    disabled:
      "Der Provider für diese Start-URL ist deaktiviert. Aktivieren Sie ihn in den Einstellungen und öffnen Sie den Link erneut.",
    failed: "Der Provider konnte nicht hinzugefügt werden.",
    signingIn: "Melden Sie sich im geöffneten Fenster an.",
    signInAgain: "Erneut anmelden",
    reading: "Die Einstellungen Ihrer Organisation werden gelesen…",
    applied:
      "Die Einstellungen Ihrer Organisation wurden angewendet. Sie können diesen Tab schließen.",
    openSettings: "Einstellungen öffnen",
  },
};
