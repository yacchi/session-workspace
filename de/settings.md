# Einstellungsseite

Die Einstellungsseite hält ihre Texte kurz. Die Einzelheiten stehen hier. Die meisten Einträge lassen sich auch im Abschnitt `[sws-settings]` der Konfigurationsdatei mit den unten genannten Schlüsseln schreiben.

## Einstellungen synchronisieren {#sync}

Wählen Sie, wo die Einstellungen gespeichert werden: **Nur in diesem Browser** oder **Chrome sync**. Diese Auswahl selbst wird nicht synchronisiert.

### Was synchronisiert wird

Chrome sync überträgt nur zwei Dinge:

- die Konfigurationsdatei
- das Skript

Einstellungen, Tag-Regeln, Anzeigeeinstellungen sowie die Provider für IAM Identity Center und AWS-Projekte stehen in der Konfigurationsdatei. Andere Geräte bauen sie aus der empfangenen Konfigurationsdatei neu auf.

### Was auf dem Gerät bleibt

- Provider für lokale Dienste
- S3-Provider, für die kein Konto und kein Berechtigungssatz zum Lesen festgelegt ist
- Provider, die sich nicht in die Konfigurationsdatei schreiben ließen (zum Beispiel, weil der Name schon vergeben ist)
- Anmeldedaten (Zugriffstoken, OIDC-Client-Secrets, temporäre AWS-Anmeldedaten)
- Diagnoseprotokoll, Sitzungsliste und laufende Wechsel
- Position des Bestätigungsfensters und der zuletzt geöffnete Eintrag der Einstellungsseite
- Was jeder Provider abgerufen hat, und das Protokoll der Abrufe (per Fetch erneut aus dem Provider aufbauen)

### Größe

Chrome sync hat ein Größenlimit. Konfigurationsdatei und Skript teilen sich ein Limit; die Seite zeigt es als „Gesamt belegt / 96 KB“. Die Größen werden nach der Kompression gemessen.

Ist nicht genug Platz frei, wird der Eintrag nicht synchronisiert und nur in diesem Browser gespeichert. Auch andere Erweiterungen und Geräte nutzen denselben Chrome-sync-Speicher.

### Daten einer neueren Version

Wurden die synchronisierten Daten von einer neueren Version der Erweiterung geschrieben als der, die Sie verwenden, überschreibt dieser Browser sie nicht. Das Speichern wird abgelehnt, und die Seite bittet um ein Update der Erweiterung. Nach dem Update läuft die Synchronisierung mit den neuesten Daten weiter.

### Kopien aus früheren Versionen

Bis 0.2.x wurden Einstellungen, Tag-Regeln und Provider als einzelne Einträge synchronisiert. Nach dem Update werden diese alten Kopien einmal in die Konfigurationsdatei übernommen und dann aus dem Sync-Bereich entfernt.

### Zurückwechseln

Wechseln Sie zurück zu **Nur in diesem Browser**, werden die synchronisierten Einstellungen in diesen Browser kopiert. Die synchronisierte Kopie bleibt bestehen, damit andere Geräte sie weiter nutzen können.

## Rollen im selben Konto {#same-account}

So verhält sich der Wechsel, wenn Sie eine andere Rolle im selben Konto wie der angezeigte Tab wählen. Wählen Sie eine Rolle in einem anderen Konto, wird wie gewohnt eine weitere Sitzung geöffnet.

### Wo der Wechsel beginnt

Standardmäßig beginnt der Wechsel in der `source_profile`-Sitzung, wie in `~/.aws/config`. Schalten Sie **Aus einer offenen Sitzung im selben Konto wechseln** (`same_account_switching`) ein: Ist die `source_profile`-Sitzung nicht offen, aber genau eine Sitzung desselben Kontos, beginnt der Wechsel dort.

Das fügt keine Berechtigungen hinzu. Die Anfrage ist dieselbe wie die der AWS-Seite zum Rollenwechsel, und ob sie gelingt, entscheidet die Vertrauensrichtlinie der Rolle.

### Wenn Sie eine andere Rolle wählen

**Wenn Sie eine andere Rolle im selben Konto wählen** (`same_account_entry`) legt das Verhalten fest.

| Wert | Verhalten |
| --- | --- |
| `ask` (Standard) | Fragt jedes Mal, ob hinzugefügt oder ersetzt werden soll, weil Ersetzen eine Sitzung schließt. |
| `add` | Das übliche AWS-Verhalten. Jede Rolle öffnet sich als eigene Sitzung, es kommt also eine Sitzung hinzu. |
| `replace` | Schließt die angezeigte Sitzung, wechselt und öffnet die aktuelle Seite in der neuen Sitzung erneut. Die Zahl der Sitzungen wächst nicht. |

Auch beim Ersetzen wird aus der Quellsitzung gewechselt, die Rollen müssen einander also nicht vertrauen.

Haben Sie im Bestätigungsdialog **Diese Auswahl merken** gewählt, können Sie sie hier ändern.

Eine andere Rolle im selben Konto wählen

## Änderungen an der AWS Console {#console}

Das sind die Änderungen, die die Erweiterung an AWS-Console-Seiten vornimmt. Jede lässt sich einzeln ausschalten. In der Konfigurationsdatei verwenden Sie diese Schlüssel in `[sws-settings]`.

Alle acht sind standardmäßig an.

| Eintrag | Schlüssel | Wirkung |
| --- | --- | --- |
| Kopfzeile mit der Profile-Farbe einfärben | `console_header_tint` | Hat das Profile, zu dem Sie gewechselt haben, eine Farbe, übernimmt die Kopfzeile der Console diese Farbe. |
| Beim Abmelden den angezeigten Tab behalten | `console_quiet_sign_out` | AWS wechselt nach dem Abmelden zur Sitzungsauswahl. Dieser Wechsel läuft in einem Hintergrund-Tab, Ihre Seite bleibt, wie sie ist. |
| Kontomenü auf Japanisch nicht abschneiden | `console_japanese_menu_fit` | Auf Japanisch passt das AWS-Kontomenü nicht in seine Breite, und die Schaltflächen am Rand erfordern Scrollen. Das Menü wird auf die Breite des Inhalts erweitert. |
| Console-Tabs nach Konto gruppieren | `console_tab_grouping` | Legt die Tabs jedes Kontos in eine Tab-Gruppe. Standardmäßig an. Der Gruppenname ist `aws_account_name`, sonst der Konto-Alias; Konten ohne Namen werden nicht gruppiert. Tabs in selbst erstellten Gruppen werden nicht verschoben. |
| Profile-Namen in der Sitzungsauswahl anzeigen | `console_session_chooser_names` | Die AWS-Sitzungsauswahl zeigt Sitzungen als Kontonummer und Rollenname. Dies fügt oben auf jeder Karte den Profile-Namen hinzu. Der AWS-Text bleibt unverändert. |
| Auch bei nur einer Sitzung die Sitzungsauswahl für Links ohne Konto anzeigen | `console_ask_before_sole_session` | Hat ein Console-Link kein Konto und ist nur eine Sitzung offen, öffnet AWS ihn ohne Rückfrage in dieser Sitzung, auch wenn er für ein anderes Konto gedacht war. Mit dieser Option erscheint zuerst die AWS-Sitzungsauswahl. Siehe [Hilfe](https://yacchi.github.io/session-workspace/de/help.html#session-chooser). |
| Beim Schließen des Ablauf-Dialogs nicht zu einer anderen Sitzung wechseln | `console_signed_out_dialog_guard` | Läuft eine Sitzung ab, zeigt AWS einen Dialog; ein Klick daneben oder Esc wechselt ohne Rückfrage zu einer anderen Sitzung. Das wird unterbunden. Bei „Erneut anmelden“ wird dieselbe Seite neu geladen. |
| Auf abgelaufenen Seiten eine Fortsetzen-Schaltfläche zeigen | `console_resume_prompt` | Zeigt auf einer Seite mit abgelaufener Sitzung die Schaltfläche „Diese Rolle fortsetzen“. Erst nach dem Klick passiert etwas. Auch bei ausgeschalteter Option können Sie das Profil über das Popup wieder öffnen. |

Die Fortsetzen-Schaltfläche auf einer abgelaufenen Seite

## Wann Provider erneut abgerufen werden {#cache}

Die Provider-Liste (Konten und Rollen) wird erneut abgerufen:

- wenn Sie das Popup oder die Einstellungsseite öffnen und der letzte Abruf länger als **Zeit bis zum erneuten Abruf der Liste** zurückliegt
- direkt nach der Anmeldung oder dem Verbinden
- direkt nachdem ein Rollenwechsel abgelehnt wurde, weil Ihnen die Rolle nicht zugewiesen ist
- immer, wenn Sie **Fetch** drücken

Die Zeit ist **Minuten bis zum erneuten Abruf der Liste** (`provider_cache_max_age_minutes`). Der Standard sind 60 Minuten, das Minimum 10. Mit **Nur manuell** entfällt der zeitgesteuerte Abruf oben.

## Darstellung {#appearance}

- **Farbschema** (`theme`): wie der Browser, hell oder dunkel.
- **Sprache** (`locale`): wie der Browser oder eine feste Sprache.
- **Sortierung** (`profile_order`): Reihenfolge der Profile im Popup: nach Name, nach Nutzungshäufigkeit oder nach `sws_priority`. Bei `sws_priority` gelten die Gewichte der [Tag-Regeln](https://yacchi.github.io/session-workspace/de/customize.html#tag-rules).
- **Spalten** (`effective_columns`): die Spalten in der Tabelle der [wirksamen Konfiguration](https://yacchi.github.io/session-workspace/de/customize.html#effective-configuration).
- **Tag-Farbe vor der Profile-Farbe verwenden** (`prefer_tag_color`): Ist die Option an, übernimmt ein Profile, auf das eine Tag-Regel mit Farbe passt, die Farbe der Regel, auch wenn es eine eigene `color` hat. Sinnvoll, wenn jedes Profile eine `color` hat. Die Sortiergewichte ändern sich nicht.

## Erweiterung aktualisieren {#update}

Der Browser lädt neue Versionen selbst herunter, wendet sie aber nicht an, solange die Erweiterung verwendet wird. Ist eine bereit, zeigt das Popup ihre Versionsnummer und die Schaltfläche **Aktualisieren**.

Um selbst nachzusehen, klicken Sie unten auf der Einstellungsseite unter der Versionsnummer auf **Nach Updates suchen**. Beim Aktualisieren wird die Einstellungsseite geschlossen. Speichern Sie Ihre Änderungen vorher.
