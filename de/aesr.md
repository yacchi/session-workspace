# Umstieg von AWS Extend Switch Roles

Session Workspace liest Ihre bestehende Konfiguration von AWS Extend Switch Roles (AESR) unverändert ein. Sie hat dasselbe INI-Format wie die gemeinsame AWS-Konfigurationsdatei (`~/.aws/config`), die Session Workspace ebenfalls liest.

1. Kopieren Sie in den Optionen von AESR die gesamte Konfiguration.
2. [Installieren Sie Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) und öffnen Sie die Einstellungsseite.
3. Öffnen Sie **Konfigurationsdatei**, fügen Sie die Konfiguration ein und klicken Sie auf **Konfiguration aktivieren**.
4. Prüfen Sie unter **Wirksame Konfiguration**, ob alle Profile vorhanden sind und geöffnet werden können.

Die Standardschlüssel von AESR behalten ihre Bedeutung: `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image` und `role_name_display`.

## Was anders ist

- Jedes Profil wird über die Multi-Session-Anmeldung von AWS als eigene Console-Sitzung geöffnet. So bleiben mehrere Konten nebeneinander geöffnet. Wenn **Console-Tabs nach Konto gruppieren** aktiviert ist, liegen die Tabs jedes Kontos in einer eigenen Tabgruppe. Produktion und Entwicklung nebeneinander geöffnet, unterschieden an Tabgruppe und Farbe der Kopfzeile
- Eine weitere Rolle desselben Kontos wird neben der Rolle, die Sie gerade verwenden, oder an ihrer Stelle geöffnet; das Popup fragt, was Sie möchten. Eine weitere Rolle desselben Kontos neben der aktuellen öffnen
- Wenn eine Sitzung abläuft, zeigt die Seite die Schaltfläche **Diese Rolle fortsetzen**, die dieselbe Seite zurückbringt. Eine abgelaufene Seite über ihre Schaltfläche fortsetzen
- Neben der eingefügten INI können Profile auch aus [IAM Identity Center, S3, einem lokalen Dienst oder AWS-Projekten](https://yacchi.github.io/session-workspace/de/providers.html) stammen.
- Tags und ein Skript bestimmen, wie das Popup aussieht. Siehe [Die Liste anpassen](https://yacchi.github.io/session-workspace/de/customize.html).
- Die Synchronisierung ist optional: Die Einstellungen bleiben auf diesem Gerät, solange Sie nicht unter **Synchronisierung der Konfiguration** den Speicherort **Chrome sync** wählen.

Beide Erweiterungen können zum Ausprobieren gleichzeitig installiert sein.
