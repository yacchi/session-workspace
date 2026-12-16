import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyDe: HostAccessCopy = {
  title: "Gewährter Zugriff",
  intro:
    "Die Hosts, die Chrome dieser Erweiterung erlaubt. Bei später gewährten Hosts stehen die Provider, die sie nutzen. Einen Host, den kein Provider nutzt, können Sie entfernen.",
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
    s3Object: "Abrufen der Konfigurationsdatei von S3",
    s3RegionProbe:
      "Von früheren Versionen genutzt, um die Region eines Buckets zu ermitteln (wird nicht mehr genutzt)",
    sts: "Übernehmen von Rollen in einer Rollenkette (STS AssumeRole)",
    stsGlobal:
      "Globales STS, genutzt, wenn das regionale STS nicht erreichbar ist",
    portal:
      "Abrufen von Rollen-Anmeldeinformationen mit der Sitzung des AWS-Zugriffsportals",
    oidc: "Anmeldung mit der OIDC-Methode",
    ssoPortal:
      "Auflisten von Konten und Rollen und Abrufen von Anmeldeinformationen mit der OIDC-Methode",
    loopback:
      "Rückkehr nach der OIDC-Anmeldung und Abrufen der Konfiguration von einem Provider vom Typ „Lokaler Dienst“",
  },
};
