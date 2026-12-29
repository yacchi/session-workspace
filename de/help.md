# Fehlerbehebung und häufige Fragen

Ein Problem finden Sie unter Fehlerbehebung, eine Frage unter häufige Fragen. Jeder Eintrag nennt zuerst das, was Sie als Erstes versuchen können, und verlinkt auf die Seite mit den Einzelheiten.

## Fehlerbehebung {#troubleshooting}

### Das Popup oder die Einstellungsseite bleibt im Laden hängen {#stays-on-loading}

Der Hintergrundprozess der Erweiterung antwortet nicht mehr. Schalten Sie die Erweiterung aus und wieder ein. Ihre Einstellungen bleiben erhalten.

**Ab Version 0.3.4** zeigen das Popup und die Einstellungsseite in diesem Fall die Schaltfläche **Erweiterung neu starten**. Klicken Sie zuerst darauf und öffnen Sie die Seite dann erneut. Wenn die Schaltfläche fehlt oder nicht hilft, gehen Sie so vor.

1. Öffnen Sie `chrome://extensions`.
2. Schalten Sie **Session Workspace for AWS** aus und dann wieder ein.
3. Öffnen Sie das Popup oder die Einstellungsseite erneut. Ab Version 0.3.2 zeigt die Seite selbst an, wenn dieser Zustand auftritt („Der Hintergrundprozess der Erweiterung antwortet nicht“).

Entfernen Sie die Erweiterung nicht. Dabei werden Ihre Einstellungen gelöscht. Unter Umständen müssen Sie sich bei AWS erneut anmelden. Wenn die Seite weiterhin nicht lädt, starten Sie Chrome neu. Melden Sie es dann wie unter [Ein Problem melden](https://yacchi.github.io/session-workspace/de/help.html#report-problem) beschrieben.

### Eine Rolle öffnet sich nicht {#role-does-not-open}

Eine Ursache ist, dass Multi-Session in der AWS Console ausgeschaltet ist. Das Popup zeigt dann „In dieser AWS Console ist Multi-Session deaktiviert. Aktivieren Sie sie, um Rollen zu wechseln.“ an.

1. Öffnen Sie oben rechts in der AWS Console das Kontomenü und aktivieren Sie die Multi-Session-Unterstützung. Dabei werden keine Sitzungen abgemeldet.
2. Klicken Sie im Popup erneut auf die Rolle.

Erscheint eine andere Meldung, nennt sie, was Sie prüfen müssen. „Die Sitzung, aus der Sie wechseln, ist nicht geöffnet“ bedeutet, dass Sie den Tab der Sitzung öffnen müssen, aus der gewechselt wird. „Laut AWS darf die Sitzung, aus der Sie wechseln, diese Rolle nicht übernehmen“ bedeutet, dass das `source_profile` des Profils diese Rolle nicht übernehmen darf. Details finden Sie unter [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html#multi-session).

### Die Sitzung ist abgelaufen {#session-expired}

Läuft eine Sitzung ab, zeigt die Seite die Schaltfläche **Diese Rolle fortsetzen**. Die Erweiterung erneuert Sitzungen nicht selbst.

1. Klicken Sie auf der abgelaufenen Seite auf **Diese Rolle fortsetzen** oder im Popup auf das Profil.
2. Öffnet sich ein Anmeldefenster für IAM Identity Center, bestätigen Sie dort. Danach wird die Rolle fortgesetzt.

Erscheint die Schaltfläche nicht, ist die Option möglicherweise ausgeschaltet. Siehe [Änderungen an der AWS Console](https://yacchi.github.io/session-workspace/de/settings.html#console).

### Eine Rolle fehlt in der Liste oder ist veraltet {#roles-missing}

Prüfen Sie diese Punkte der Reihe nach.

1. **Tag-Filter.** Das Popup zeigt nur die Profile des gedrückten Tags. Drücken Sie denselben Tag erneut, um den Filter aufzuheben. Ein Tag mit der Einstellung **Nur bei Suche auflisten** blendet seine Profile aus, bis Sie suchen oder den Tag wählen.
2. **Erneut abrufen.** Drücken Sie auf der Einstellungsseite unter **Provider** **Alle aktualisieren** oder bei einem Provider **Abrufen / aktualisieren**. Die Liste wird außerdem beim Öffnen des Popups oder der Einstellungsseite erneut abgerufen, wenn die Zeit aus [Wann Provider erneut abgerufen werden](https://yacchi.github.io/session-workspace/de/settings.html#cache) verstrichen ist.
3. **Fehler beim Provider.** Zeigt das Popup „Abruf der Einstellungen fehlgeschlagen“ oder meldet **Letzter Abruf** einen Fehler, öffnen Sie auf der Einstellungsseite **Diagnose**. Dort steht, warum der Abruf fehlgeschlagen ist.

Die Tag-Regeln finden Sie unter [Die Liste anpassen](https://yacchi.github.io/session-workspace/de/customize.html#tag-rules).

### Der Abruf von IAM Identity Center oder S3 schlägt fehl {#fetch-fails}

Öffnen Sie auf der Einstellungsseite den Abschnitt **Diagnose** und lesen Sie ihn. Dort stehen jede Anfrage und der Grund, warum eine abgerufene Konfiguration abgelehnt wurde.

1. Bei **Portal-Sitzung** muss die Start-URL die Form `https://ssoins-….portal.<region>.app.aws` haben. Eine Start-URL mit `awsapps.com` benötigt **OIDC**.
2. Bei einem S3-Objekt muss **Bucket-Region** die Region des Buckets sein.
3. Bei einem S3-Objekt werden die Muster des Berechtigungssatzes von links nach rechts geprüft. Verwendet wird das erste Muster, das genau einem Ihnen zugewiesenen Berechtigungssatz entspricht. Ein Muster ohne Treffer wird übersprungen. Das Abrufen schlägt fehl, wenn ein Muster mehrere Berechtigungssätze trifft oder wenn kein Muster einen trifft.

Zu den einzelnen Einstellungen siehe [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/de/providers.html#identity-center).

### Einstellungen werden nicht synchronisiert, oder das Speichern bricht ab {#settings-not-synced}

- **Das Speichern bricht ab und fordert ein Update der Erweiterung.** Ein anderes Gerät hat die synchronisierten Einstellungen mit einer neueren Version der Erweiterung geschrieben. Aktualisieren Sie die Erweiterung auf diesem Gerät. Danach wird weiter synchronisiert.
- **Einige Einträge werden nicht synchronisiert.** Die Chrome-Synchronisierung hat ein Limit von 96 KB, das sich Konfigurationsdatei und Skript teilen. Unter **Nutzung der Synchronisierung** auf der Einstellungsseite sehen Sie, wie viel belegt ist. Was nicht hineinpasst, bleibt nur in diesem Browser.
- **Es wird gar nichts synchronisiert.** Die Synchronisierung ist nur aktiv, wenn Sie unter **Synchronisierung der Konfiguration** **Chrome sync** gewählt haben. Siehe [Synchronisierung der Einstellungen](https://yacchi.github.io/session-workspace/de/settings.html#sync).

### Das Limit für geöffnete Sitzungen ist erreicht {#session-limit}

AWS erlaubt höchstens fünf Sitzungen gleichzeitig, einschließlich der Sitzung, mit der Sie angemeldet sind. Das Popup meldet dies ebenfalls.

1. Melden Sie sich in der AWS Console von einer der Sitzungen ab.
2. Wechseln Sie danach erneut zur Rolle.

### Ein Link zeigt die Sitzungsauswahl {#session-chooser}

Gibt ein Console-Link nicht an, für welches Konto er gilt, zeigt AWS die Sitzungsauswahl. Ist nur eine Sitzung offen, überspringt AWS sie normalerweise und öffnet den Link in dieser Sitzung, auch wenn er für ein anderes Konto gedacht war. **Diese Erweiterung zeigt die Auswahl auch in diesem Fall**, damit Sie nicht im falschen Konto arbeiten.

- **Eine Sitzung aus der Liste verwenden:** Wählen Sie die Sitzung. Die gewünschte Seite wird geöffnet.
- **Eine andere Rolle verwenden:** Klicken Sie auf der Seite auf **Rolle wählen** und wählen Sie die Rolle im Popup.

Ist keine Sitzung offen, erscheint wie gewohnt die AWS-Anmeldeseite. Ein Link mit Kontoangabe wird ohne Rückfrage geöffnet, wenn Sie eine Sitzung für dieses Konto haben.

Um das ursprüngliche Verhalten von AWS wiederherzustellen, schalten Sie auf der Einstellungsseite **Auch bei nur einer Sitzung die Sitzungsauswahl für Links ohne Konto anzeigen** aus ([Liste der Änderungen](https://yacchi.github.io/session-workspace/de/settings.html#console)).

### Ein Problem melden {#report-problem}

1. Öffnen Sie [Problem melden](https://yacchi.github.io/session-workspace/de/report.html) und beschreiben Sie, was passiert ist. Eine Anmeldung oder ein GitHub-Konto ist nicht nötig.
2. Wenn sich die Einstellungsseite öffnen lässt, wechseln Sie zu **Diagnose**. Drücken Sie unter **Zustand dieser Erweiterung teilen** auf **Kopieren** und fügen Sie den Text auf der Meldeseite ein.
3. Senden Sie die Meldung mit **Senden** ab und notieren Sie die Empfangsnummer. Wenn Sie zusätzlich ein öffentliches Issue auf [GitHub](https://github.com/yacchi/session-workspace/issues) eröffnen, geben Sie dort diese Nummer an, statt den Bericht anzuhängen.

Ihre Meldung wird nicht veröffentlicht. Nur der Autor erhält sie, verwendet sie ausschließlich zur Untersuchung des Problems, und sie wird nach 90 Tagen automatisch gelöscht. Im Bericht sind Namen von Profilen, Konten, Rollen und Benutzern durch Platzhalter wie `profile-1` ersetzt. Zugangsdaten und Token enthält er nicht. **Bis Version 0.3.2 enthält der Bericht die echten Namen.** Die Meldeseite nimmt ihn dann nicht an; senden Sie in diesem Fall nur eine Beschreibung und fügen Sie den Bericht auch nicht in ein öffentliches Issue ein. Näheres unter [Datenschutz](https://yacchi.github.io/session-workspace/de/privacy.html#problem-reports).

## Häufige Fragen {#faq}

### Wie unterscheidet sich das von AESR, und kann ich wechseln? {#aesr}

Session Workspace liest Ihre AESR-Konfiguration unverändert mit denselben Schlüsseln, Sie können sie also einfach einfügen. Der Hauptunterschied: Jede Rolle öffnet sich als eigene AWS-Console-Sitzung über die Multi-Session-Anmeldung von AWS. Während Sie es ausprobieren, dürfen beide Erweiterungen gleichzeitig installiert sein. Siehe [Von AESR wechseln](https://yacchi.github.io/session-workspace/de/aesr.html).

### Kann ich meine `~/.aws/config` unverändert verwenden? {#aws-config}

Ja. Fügen Sie die Datei auf der Einstellungsseite unter **Konfigurationsdatei** ein und klicken Sie auf **Konfiguration aktivieren**. Single-Sign-on-Profile werden geöffnet, sobald Sie einen IAM-Identity-Center-Provider verbinden. Fügen Sie keine `~/.aws/credentials` ein, denn die Erweiterung verwendet keine Zugriffsschlüssel. Siehe [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html).

### Kann ich mehrere Rollen im selben Konto öffnen? {#same-account-roles}

Ja. Eine Rolle im selben Konto öffnet sich neben der aktuellen oder ersetzt sie. Das Popup fragt nach, sofern Sie auf der Einstellungsseite keine Standardaktion gewählt haben. Siehe [Rollen im selben Konto](https://yacchi.github.io/session-workspace/de/settings.html#same-account).

### Speichert die Erweiterung Zugangsdaten, und wohin gehen meine Daten? {#data}

Sie speichert keine Zugangsdaten für Rollen und kein langlebiges Geheimnis. Die OIDC-Methode behält ein Zugriffstoken, das etwa eine Stunde gültig ist, nur im Speicher der Sitzung. Profile und Einstellungen speichert Chrome auf diesem Gerät. Wenn Sie unter **Synchronisierung der Konfiguration** **Chrome sync** wählen, werden Konfigurationsdatei und Skript zusätzlich in der Chrome-Synchronisierung Ihres Google-Kontos gespeichert. Daten gehen nur an AWS, an den S3-Bucket oder den lokalen Dienst, den Sie konfigurieren, und an `127.0.0.1` auf Ihrem Rechner. Daten erreichen einen KI-Dienst nur, wenn Sie **Nachricht kopieren** verwenden und die Nachricht selbst einfügen, oder wenn Sie **KI-Agenten fragen** mit einem Agenten Ihrer Wahl ausführen. Siehe [Datenschutz](https://yacchi.github.io/session-workspace/de/privacy.html).

### Welche Berechtigungen braucht die Erweiterung, und warum? {#permissions}

Die Berechtigungen und die Hosts, für die sie verwendet werden, stehen in der [README](https://github.com/yacchi/session-workspace#network-access-and-permissions). Die Erweiterung fragt Chrome nach dem Zugriff auf den Host eines Providers erst, wenn Sie diesen Provider speichern oder verbinden.

### Funktioniert es in Edge, Brave oder Firefox? {#browsers}

Die Erweiterung ist für Chrome ab Version 127 veröffentlicht. Diese Seite sagt nicht, dass sie in anderen Browsern funktioniert. Verwenden Sie daher Chrome.

### Erneuert die Erweiterung Sitzungen automatisch? {#renew}

Nein. Die automatische Erneuerung wurde in Version 0.3.0 entfernt. Die Erweiterung startet nie eine neue AWS-Sitzung, die Sie nicht angefordert haben. Wenn eine Sitzung abläuft, drücken Sie **Diese Rolle fortsetzen**. Siehe [Änderungen an der AWS Console](https://yacchi.github.io/session-workspace/de/settings.html#console).

### Kann ich Einstellungen mit meinem Team teilen? {#team}

Ja, auf zwei Wegen. Ihr Team kann eine INI-Datei aus S3 über einen IAM-Identity-Center-Provider lesen, siehe [Was in S3 oder den lokalen Dienst gehört](https://yacchi.github.io/session-workspace/de/providers.html#what-to-publish). Ein Administrator kann außerdem eine Organisationskonfiguration veröffentlichen, in der einige Einstellungen festgelegt sind und Mitglieder sie nicht ändern können. Siehe [Für Administratoren](https://yacchi.github.io/session-workspace/de/admin.html).

### Ist es kostenlos, und ist der Quellcode offen? {#free}

Ja, es ist kostenlos, und der Quellcode steht unter der MIT-Lizenz. Der Quellcode ist auf [GitHub](https://github.com/yacchi/session-workspace) zu finden.

### Wie wechsle ich auf einen anderen PC, oder wie sichere ich meine Einstellungen? {#backup}

Wählen Sie auf der Einstellungsseite unter **Synchronisierung der Konfiguration** die Option **Chrome sync**. Konfigurationsdatei und Skript erreichen dann Ihre anderen Geräte. Ohne Synchronisierung kopieren Sie den Text von **Konfigurationsdatei** und **Skript** in eigene Dateien. Siehe [Synchronisierung der Einstellungen](https://yacchi.github.io/session-workspace/de/settings.html#sync).

### Empfohlene Einrichtung nach Situation {#recommended-setup}

Suchen Sie Ihre Situation in der Tabelle. Der Link führt zur Seite mit den Schritten.

| Situation | Was verwenden | Details |
| --- | --- | --- |
| Sie wechseln von AESR | Ihre AESR-Konfiguration unverändert einfügen | [Von AESR wechseln](https://yacchi.github.io/session-workspace/de/aesr.html) |
| Sie haben eine `~/.aws/config` | In **Konfigurationsdatei** einfügen | [Erste Schritte](https://yacchi.github.io/session-workspace/de/getting-started.html) |
| Ihr Unternehmen nutzt IAM Identity Center | Ein IAM-Identity-Center-Provider | [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/de/providers.html#identity-center) |
| Ihr Team teilt eine Konfiguration aus S3 | Eine INI-Datei in S3, gelesen über einen IAM-Identity-Center-Provider | [Was in S3 oder den lokalen Dienst gehört](https://yacchi.github.io/session-workspace/de/providers.html#what-to-publish) |
| Ein Administrator rollt es im ganzen Unternehmen aus | `organization.json` in S3, verteilt über Einrichtungslink, Chrome-Richtlinie oder Konfigurationsdatei | [Für Administratoren](https://yacchi.github.io/session-workspace/de/admin.html) |
| Ihr eigenes Werkzeug erzeugt die Profile | Ein nativer lokaler Dienst auf `127.0.0.1` | [Provider](https://yacchi.github.io/session-workspace/de/providers.html#native-local-service) |
| Sie haben viele Rollen und wollen eingrenzen | Tags und Skript | [Die Liste anpassen](https://yacchi.github.io/session-workspace/de/customize.html) |
