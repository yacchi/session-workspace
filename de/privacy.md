# Datenschutzerklärung

Session Workspace for AWS stellt keine Verbindung zu einem Server des Autors her, erhebt keine Daten für den Autor und sendet keine Daten an Analyse- oder Werbedienste. Es führt keinen Remote-Code aus: Jedes Skript, das es ausführt, ist entweder in der Erweiterung enthalten, wurde von Ihnen auf der Einstellungsseite geschrieben oder von einem KI-Agenten vorgeschlagen, den Sie ausführen, und dort von Ihnen übernommen. Skripte laufen in einer Sandbox-Seite, die keine Verbindung nach außen herstellen kann.

## Was verarbeitet wird

All dies wird ausschließlich verwendet, um die Funktionen der Erweiterung bereitzustellen.

- Um Rollen zu wechseln, Sitzungen aufzulisten und sich anzumelden, nutzt die Erweiterung die Sitzungen des Browsers bei der AWS Console und beim AWS-Zugriffsportal. Cookies liest sie nicht. Bei der OIDC-Methode hält sie ein Zugriffstoken mit etwa einer Stunde Lebensdauer, ausschließlich im Sitzungsspeicher. Rollen-Anmeldeinformationen und langlebige Geheimnisse bewahrt sie nicht auf.
- Die Content-Skripte der Erweiterung lesen das Konto, die Rolle und die Sitzungsliste, die auf AWS-Console- und Anmeldeseiten angezeigt werden. Die Berechtigung `tabs` dient dazu, AWS-Console-Tabs zu finden und Sitzungen darin zu öffnen.
- Profile, Provider, das Skript, Tags und Einstellungen werden von Chrome auf diesem Gerät gespeichert. Wenn Sie die Synchronisierung einschalten, werden nur die Konfigurationsdatei und das Skript in Chrome Sync gespeichert, das zu Ihrem Google-Konto gehört. Anmeldestatus, Sitzungen und Diagnosedaten werden nie synchronisiert.
- Daten werden nur an AWS, an den von Ihnen konfigurierten S3-Bucket oder lokalen Dienst und an 127.0.0.1 auf Ihrem Rechner gesendet. Die genauen Hosts sind in der [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) aufgeführt.
- Daten gelangen nur dann an einen KI-Dienst, wenn Sie **Nachricht kopieren** verwenden und die Nachricht selbst einfügen oder **AI-Agenten fragen** mit einem von Ihnen gewählten Agenten ausführen. Siehe [Was gesendet wird](https://yacchi.github.io/session-workspace/de/ai.html#what-is-sent).

Die Verwendung und Weitergabe von Informationen, die über Chrome-APIs empfangen werden, entspricht der [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), einschließlich der Anforderungen zur eingeschränkten Nutzung (Limited Use). Es werden keine Daten verkauft, für Werbung oder zur Bonitätsbewertung verwendet oder von Menschen gelesen.

## Problemmeldungen {#problem-reports}

Die Erweiterung sendet Berichte nie von selbst. Wenn Sie selbst über [Problem melden](https://yacchi.github.io/session-workspace/de/report.html) eine Meldung senden, werden Ihre Beschreibung, der Zustandsbericht (falls eingefügt), Ihre E-Mail-Adresse (falls angegeben) und die Empfangszeit bei AWS in der Region Tokio gespeichert. Berichte mit echten Namen werden abgelehnt. Nur der Autor erhält die Meldung und verwendet sie ausschließlich, um das Problem zu untersuchen und Ihnen zu antworten. Bei der Untersuchung kann ein KI-Dienst eingesetzt werden; Ihre E-Mail-Adresse wird nicht an ihn weitergegeben. Die Meldung wird nach 90 Tagen automatisch gelöscht; bis die Löschung abgeschlossen ist, können einige weitere Tage vergehen. Die Benachrichtigung per E-Mail an den Autor enthält nur die Empfangsnummer, eine Zusammenfassung ohne Namen (Version, Fehlercodes, ob Sie eine Antwort wünschen) und einen Link, der nach 90 Tagen nicht mehr funktioniert; diese E-Mail kann länger erhalten bleiben. Wenn sie früher gelöscht werden soll, nennen Sie uns die Empfangsnummer.

## Ihre Daten löschen

Deinstallieren Sie die Erweiterung. Daten, die Sie synchronisieren ließen, können außerdem entfernt werden, indem Sie in Ihrem Google-Konto die Chrome-Synchronisierungsdaten löschen.

## Kontakt

Bei Fragen nutzen Sie [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Melden Sie Sicherheitsprobleme über die [private Meldung von Sicherheitslücken](https://github.com/yacchi/session-workspace/security/advisories/new).
