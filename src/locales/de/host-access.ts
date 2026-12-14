import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyDe: HostAccessCopy = {
  title: "Gewährter Zugriff",
  intro:
    "Die Hosts, die Chrome dieser Erweiterung erlaubt. Bei später gewährten Hosts stehen die Provider, die sie nutzen; einen Host, den kein Provider nutzt, können Sie entfernen.",
  installTime: "Bei der Installation gewährt",
  optional: "Später gewährt",
  hostHeader: "Host",
  purposeHeader: "Zweck",
  usedByHeader: "Genutzt von",
  unused: "Nicht genutzt",
  remove: "Entfernen",
  none: "Keine",
  unreadable: "Der gewährte Zugriff konnte nicht gelesen werden.",
  purpose: {
    console:
      "Rollenwechsel in der Console, Lesen der Sitzungsliste und Funktionen in Console-Tabs",
    signin: "Anmeldung bei der Console (federation) und die Anmeldeseiten",
    sessionChooser: "Die Sitzungsauswahl der Multi-Session",
    switchRole: "Die Seite „Switch Role“",
    s3Object: "Abrufen der Konfigurationsdatei (S3)",
    s3RegionProbe:
      "Von früheren Versionen genutzt, um die Region eines Buckets zu ermitteln; wird nicht mehr genutzt",
    sts: "AssumeRole für Rollenketten (STS)",
    stsGlobal:
      "Ausweichweg, wenn das regionale STS nicht erreichbar ist (globales STS)",
    portal:
      "Ausleihen von Rollen-Anmeldeinformationen aus der Sitzung des AWS-Zugriffsportals",
    oidc: "Anmeldung mit der OIDC-Methode",
    ssoPortal: "Konten, Rollen und Anmeldeinformationen mit der OIDC-Methode",
    loopback:
      "Abfangen der Weiterleitung nach der OIDC-Anmeldung und der lokale Dienst",
  },
};
