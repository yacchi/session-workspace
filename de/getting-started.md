# Erste Schritte

## 1. Installieren

Fügen Sie die Erweiterung über den [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) hinzu. Sie benötigt Chrome 127 oder neuer.

Wenn Sie sie selbst bauen möchten, finden Sie den [Quellcode](https://github.com/yacchi/session-workspace): `pnpm install`, `pnpm build`, dann `dist/` über `chrome://extensions` bei eingeschaltetem **Entwicklermodus** laden.

## 2. Multi-Session aktivieren {#multi-session}

Die Erweiterung funktioniert nur mit der Multi-Session-Unterstützung der AWS Console. Melden Sie sich bei der AWS Console an, öffnen Sie oben rechts das Kontomenü und aktivieren Sie Multi-Session. Dabei wird niemand abgemeldet. Die Console hält dann bis zu fünf Sitzungen in einem Browser.

Ist Multi-Session deaktiviert, weist das Popup darauf hin, und es wird keine Rolle gewechselt.

## 3. Die ersten Profile hinzufügen

Am schnellsten gelingt der Einstieg, indem Sie die Konfiguration einfügen, die Sie bereits haben:

1. Öffnen Sie die Einstellungsseite: Klicken Sie mit der rechten Maustaste auf das Symbol der Erweiterung und wählen Sie **Optionen**, oder klicken Sie im Popup auf das Zahnradsymbol.
2. Öffnen Sie **Konfigurationsdatei**, fügen Sie sie ein und klicken Sie auf **Konfiguration aktivieren**.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

Ihre gemeinsame AWS-Konfigurationsdatei (`~/.aws/config`) lässt sich unverändert einfügen: Abschnitte `[profile …]` mit `role_arn` und `source_profile`, AWS-CLI-Profile für Single Sign-on mit `[sso-session …]`, `sso_account_id` und `sso_role_name` sowie von `aws login` geschriebene Profile werden alle gelesen. Profile mit Single Sign-on lassen sich öffnen, sobald Sie einen [IAM-Identity-Center-Provider](https://yacchi.github.io/session-workspace/de/providers.html#iam-identity-center) verbunden haben. Auch eine AESR-Konfiguration funktioniert unverändert. Die Erweiterung verwendet keine Zugriffsschlüssel, fügen Sie deshalb nicht die Datei `~/.aws/credentials` ein.

Um Profile stattdessen aus IAM Identity Center, S3 oder einer anderen Quelle zu lesen, fügen Sie einen [Provider](https://yacchi.github.io/session-workspace/de/providers.html) hinzu.

## 4. Eine Rolle öffnen

Öffnen Sie das Popup über die Symbolleiste und klicken Sie auf ein Profil. Es wird als AWS-Console-Sitzung in einem eigenen Tab geöffnet. Sie können nach Profil, Rolle oder Konto suchen. Sortieren lässt sich nach Name, nach Nutzungshäufigkeit oder nach `sws_priority`.

Das Popup

## Die Einstellungsseite

| Abschnitt | Inhalt |
| --- | --- |
| Allgemein | Design, Sprache, Console-Optionen und die Hosts, die der Erweiterung gewährt wurden |
| Provider | Woher Profile abgerufen werden |
| Konfigurationsdatei | Die Konfiguration, die Sie einfügen oder schreiben (`~/.aws/config` oder AESR-Format) |
| Tags | Regeln für die Tags Ihrer Profile |
| Skript | Das JavaScript, das jede Quelle in Profile umwandelt und das Popup gestaltet |
| Wirksame Konfiguration | Jedes tatsächlich verwendete Profil, nachdem alle Quellen das Skript durchlaufen haben |
| Mit KI einrichten | Konfigurieren mit einem KI-Agenten |
| Synchronisierung der Konfiguration | Ob die Einstellungen auf diesem Gerät bleiben oder per Chrome sync übertragen werden |
| Organisation | Einstellungen, die Ihre Organisation verteilt (nur sichtbar, wenn es welche gibt) |
| Diagnose | Details für den Fall, dass ein Abruf oder eine Anmeldung fehlschlägt, und die Liste der offenen Sitzungen |

Die wirksame Konfiguration
