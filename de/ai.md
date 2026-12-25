# Konfigurieren mit einem KI-Agenten

Auf der Einstellungsseite können Sie Ihre Konfiguration auf zwei Arten mit einer KI teilen:

- **Nachricht kopieren** kopiert eine Nachricht mit den Typen, dem aktuellen Skript und der Form Ihrer Eingaben. Fügen Sie sie in einen Chat wie claude.ai ein und kopieren Sie die Antwort selbst zurück.
- **AI-Agenten fragen** kopiert eine Anfrage für einen Coding-Agenten wie Claude Code. Die Anfrage umfasst wenige Zeilen: wo die Schritte auf dieser Website stehen, einen Wert zum Prüfen des Bridge-Programms und die Verbindung. Der Agent lädt das kleine Bridge-Programm herunter und führt es mit Node.js auf Ihrem Rechner aus. Darüber kann der Agent Ihre Konfiguration lesen, einen Entwurf prüfen und in der Vorschau ansehen, eine Änderung senden und die Provider erneut abrufen.

Änderungen, die die KI sendet, erscheinen auf der Einstellungsseite und werden erst wirksam, wenn Sie sie übernehmen.

## Was gesendet wird {#what-is-sent}

**Die tatsächlichen Eingabewerte einbeziehen** legt fest, was die KI erhält:

- **Aus**: die Arten und Anzahlen der Quellen, die Form der manuellen und der wirksamen Konfiguration, bekannte Schlüsselnamen, das aktuelle Skript im Wortlaut und Ihre Einstellungen; die Tag-Regeln werden nur als Anzahl gesendet. Profilnamen und Werte werden nicht gesendet.
- **An**: zusätzlich die tatsächlichen Werte, darunter Konto-IDs, Rollennamen, Start-URLs und Profilnamen.

Alles, was gesendet wird, geht an den Dienst der KI.

## KI übernehmen lassen

Standardmäßig ist das aus, und es gilt nur für die aktuelle Verbindung. Die Einstellung wird nie gespeichert. Solange sie an ist, kann die KI ihre eigenen Änderungen an der manuellen Konfiguration, den Einstellungen und dem Skript selbst übernehmen. Das Gleiche gilt bei einem bestehenden Provider für den Namen, den Aktivierungsstatus und das Profil, unter dem gelesen wird.

Die KI fügt nie einen Provider hinzu oder löscht einen, ändert nicht, woher einer liest, und berührt weder Anmeldung noch Synchronisierung noch Multi-Session. Das erledigen Sie selbst auf der Einstellungsseite.

## Die lokale Bridge

- Sie lauscht nur auf 127.0.0.1 und weist jeden anderen Host-Header ab.
- Die Schritte weisen den Agenten an, das heruntergeladene Programm mit dem SHA-256 aus der Anfrage zu vergleichen und es bei einer Abweichung nicht auszuführen. Der Text der Schritte selbst wird nicht geprüft. Lässt sich `github.io` nicht öffnen, verwenden Sie **Nachricht kopieren**.
- Die kopierte Anfrage und die gespeicherte Datei `arw-connection.json` enthalten ein Geheimnis. Wer es kennt, wird als der Agent behandelt. Behandeln Sie beide wie ein Passwort.
- Die Einstellungsseite sendet dieses Geheimnis erst, nachdem die Bridge nachgewiesen hat, dass sie ein zweites Geheimnis aus derselben Anfrage kennt.

## Ein Skill zum Schreiben der Konfiguration {#skill}

Soll ein Agent Konfigurationsdateien ohne Verbindung zur Einstellungsseite schreiben, etwa ein S3-Setup für ein Team, verwenden Sie den auf dieser Website veröffentlichten Skill. Er enthält die Schritte und Prüfpunkte und liest diese Anleitung nur bei Bedarf.

```sh
# Einmal verwenden, ohne Installation (Claude Code)
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# Installieren
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- In Claude Code rufen Sie ihn nach der Installation mit `/session-workspace-config` auf. Claude lädt ihn nicht von selbst.
- `npx skills` ist ein Drittanbieter-Tool und sendet anonyme Nutzungsdaten. Um das zu verhindern, setzen Sie `DISABLE_TELEMETRY=1`.
- Ohne `npx` speichern Sie die [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) als `~/.claude/skills/session-workspace-config/SKILL.md` (Claude Code) oder geben dem Agenten die URL.
