# Session Workspace for AWS

Eine Chrome-Erweiterung, mit der Sie in der AWS Console die Rolle wechseln und mehrere Console-Sitzungen nebeneinander geöffnet halten.

**Nur für die Multi-Session-Funktion der AWS Console.** Die Erweiterung öffnet jede Rolle über die Multi-Session-Anmeldung von AWS als eigene Sitzung, daher muss Multi-Session in der AWS Console aktiviert sein. Ist sie deaktiviert, kann keine Rolle gewechselt werden und die Erweiterung ist nutzlos. Siehe [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html#multi-session).

[Zu Chrome hinzufügen](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html)

Popup der Erweiterung mit verfügbaren AWS-Rollen

## Überblick

- Lädt Profile aus IAM Identity Center, einem S3-Objekt, einem lokalen Dienst auf `127.0.0.1`, AWS-Projekten (Builder ID) oder einer eingefügten Konfiguration. Sie können Ihre gemeinsame AWS-Konfigurationsdatei (`~/.aws/config`) oder eine AESR-Konfiguration unverändert einfügen.
- Öffnet jedes Profil über die Multi-Session-Anmeldung von AWS als eigene AWS-Console-Sitzung, sodass Produktion und Entwicklung gleichzeitig geöffnet bleiben können. Die Kopfzeile der Console erhält die Farbe des Profils, und wenn **Console-Tabs nach Konto gruppieren** aktiviert ist, liegen die Tabs jedes Kontos in einer eigenen Tabgruppe. Produktion und Entwicklung nebeneinander geöffnet, unterschieden an Tabgruppe und Farbe der Kopfzeile
- Öffnet eine weitere Rolle desselben Kontos neben der Rolle, die Sie gerade verwenden, oder an ihrer Stelle. Das Popup fragt, was Sie möchten. Eine weitere Rolle desselben Kontos neben der aktuellen öffnen
- Wenn eine Sitzung abläuft, zeigt die Seite die Schaltfläche **Diese Rolle fortsetzen**. Ein Klick darauf öffnet dieselbe Seite mit einer neuen Sitzung erneut. Bis Sie klicken, unternimmt die Erweiterung nichts. Eine abgelaufene Seite über ihre Schaltfläche fortsetzen
- Auf der AWS-Sitzungsauswahl zeigt jede Sitzung oben ihren Profilnamen. AWS listet Sitzungen nur nach Kontonummer und Rolle auf; am Namen erkennen Sie, welche welche ist. Profilnamen auf den Karten der AWS-Sitzungsauswahl
- Folgt `source_profile`-Rollenketten automatisch.
- Steuert mit Tags, Suche und einem kurzen Skript, welche Profile im Popup erscheinen, wie sie heißen und welche Farbe sie haben.
- Lässt optional einen KI-Agenten Ihre Konfiguration und Ihr Skript entwerfen; nichts ändert sich, bevor Sie es übernehmen.

Nach Tag filtern und suchen

## Dokumentation

- [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html): die Erweiterung installieren und die erste Rolle öffnen
- [Provider](https://yacchi.github.io/session-workspace/de/providers.html): Profile aus IAM Identity Center, S3, einem lokalen Dienst oder AWS-Projekten laden
- [Die Liste anpassen](https://yacchi.github.io/session-workspace/de/customize.html): Tags, das Skript und die Bedienelemente im Popup
- [Konfigurieren mit einem KI-Agenten](https://yacchi.github.io/session-workspace/de/ai.html)
- [Fehlerbehebung und häufige Fragen](https://yacchi.github.io/session-workspace/de/help.html): was zu tun ist, wenn etwas nicht mehr funktioniert, und häufige Fragen
- [Umstieg von AESR](https://yacchi.github.io/session-workspace/de/aesr.html)
- [Datenschutz](https://yacchi.github.io/session-workspace/de/privacy.html)

## Datenschutz

Die Erweiterung hat keinen eigenen Server und sendet keine Daten an den Autor, an Analyse- oder Werbedienste. Sie verbindet sich nur mit AWS, dem von Ihnen konfigurierten S3-Bucket oder lokalen Dienst und mit 127.0.0.1. Rollen-Anmeldeinformationen und langlebige Geheimnisse werden nicht gespeichert. Einzelheiten stehen in der [Datenschutzerklärung](https://yacchi.github.io/session-workspace/de/privacy.html); der Quellcode liegt auf [GitHub](https://github.com/yacchi/session-workspace).
