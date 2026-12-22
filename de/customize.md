# Die Liste anpassen

## Tags

Tags ordnen Profile ein. Ein Tag bewirkt allein nichts, solange Sie nicht auf der Einstellungsseite unter **Tags** eine Regel dafür anlegen. Die Erweiterung leitet Tags nie aus einem Rollen- oder Kontonamen ab.

### Tags schreiben

- In der INI stehen sie in `sws_tags`, durch Kommas getrennt. Ein Tag besteht aus 1 bis 32 Kleinbuchstaben, Ziffern, `.`, `_` und `-` und beginnt mit einem Buchstaben oder einer Ziffer. Ein ungültiges Tag wird mit einer Warnung verworfen; höchstens 16 werden behalten.
- Im Skript wendet `arw.tag(tag, match)` das `tag` auf jedes Profil an, das `match` auswählt. `match` kann ein Profilname sein, ein RegExp, der gegen den Namen geprüft wird, oder eine Funktion, die das Profil erhält. Tags aus anderen Zeilen bleiben erhalten.

### Tag-Regeln {#tag-rules}

Der Abschnitt **Tags** ist eine einzige Tabelle. Zuerst stehen die Tags mit einer Regel, in der Reihenfolge der Regeln. Darunter folgen die Tags ohne Regel, jeweils mit der Schaltfläche **Regel hinzufügen**. Die Spalte **Profile** zählt die Profile mit diesem Tag in der [wirksamen Konfiguration](https://yacchi.github.io/session-workspace/de/customize.html#effective-configuration). Es sind bis zu 32 Regeln möglich. Eine Regel hat:

- **Anzeige in der Liste**: **Immer auflisten** (Standard) oder **Nur bei Suche auflisten**. Ein Profil mit einem Tag, das nur bei der Suche gelistet wird, erscheint nicht im Popup, bis Sie suchen oder das Tag auswählen.
- **Farbe**: für ein Profil mit diesem Tag, das keine eigene `color` hat.
- **Sortiergewicht (sws_priority)**: wird als `sws_priority` (−1000000 bis 1000000) verwendet, wenn das Popup mit **Nach sws_priority** sortiert wird.

Die Regeln werden von oben nach unten gelesen; passen mehrere, gewinnt die obere. Die Reihenfolge ändern Sie, indem Sie den Griff (⋮⋮) links in der Zeile ziehen, mit den Schaltflächen **↑** und **↓** oder mit Alt+↑ und Alt+↓, solange der Griff den Fokus hat. Diese Reihenfolge ist die Reihenfolge der `[sws-tag]`-Abschnitte in der Konfigurationsdatei und wird mit ihr synchronisiert. Die eigenen `color` und `sws_priority` eines Profils haben Vorrang vor jeder Regel.

Die Tabelle der Tag-Regeln

Im Popup erhält jedes Tag mit einer Regel eine Schaltfläche. Ein Klick darauf listet nur die Profile mit diesem Tag; ein weiterer Klick hebt den Filter auf.
Schalten Sie **Tag-Farbe vor der Profil-Farbe verwenden** (`prefer_tag_color`) ein, übernimmt ein Profil, auf das eine Tag-Regel mit Farbe passt, die Farbe der Regel, auch wenn es eine eigene `color` hat. Nutzen Sie das, wenn jedes Profil eine `color` hat. Die Sortiergewichte ändern sich nicht.

Nach Tag filtern

## Das Skript {#script}

Jede Quelle durchläuft ein einziges JavaScript-Skript, das sie in Profile umwandelt und deren Namen, Farben, Tags und Filterung festlegt. Ein Standardskript ist installiert, und Sie müssen es nie anfassen. Wenn Sie etwas ändern möchten, bearbeiten Sie es unter **Skript** und klicken auf **Ohne Speichern testen**, um das Ergebnis zuerst an Ihrer echten Konfiguration in der Vorschau zu sehen.

Das Skript und sein Testlauf

Die Typen stehen in [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) und werden neben dem Editor angezeigt. Legen Sie diese Datei neben Ihr Skript, dann prüft Ihr Editor es für Sie.

### Das Popup gestalten

Neben `pipeline` kann ein Skript zwei optionale Funktionen deklarieren:

- `controls(context)` gibt bis zu 6 Schalter und Auswahlfelder zurück, die im linken Bereich des Popups erscheinen. Ihre Zustände bleiben nur in diesem Browser gespeichert.
- `visibleProfiles(profiles, context)` gibt die zu listenden Profile in der gewünschten Reihenfolge zurück. Der Kontext enthält die Zustände der Bedienelemente, das Konto des aktiven Tabs, die offenen Sitzungen und die Profilnamen, die jetzt geöffnet werden können.

Jeder Aufruf hat ein Limit von 500 ms. Löst eine Funktion einen Fehler aus, gibt einen ungültigen Wert zurück oder ist zu langsam, zeigt das Popup für dieses Öffnen seine Standardliste.

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

Danach wendet das Popup weiterhin die Suche, die Tag-Schaltflächen, die nur bei der Suche gelisteten Tags und den Kontobereich der aktiven Seite an.

## Die wirksame Konfiguration {#effective-configuration}

**Wirksame Konfiguration** auf der Einstellungsseite zeigt jedes tatsächlich verwendete Profil, nachdem alle Quellen das Skript durchlaufen haben: Konto, Rolle, Farbe, Tags, Herkunft, wie oft Sie es verwendet haben und ob es jetzt geöffnet werden kann. Ein Profil, das dort nicht erscheint, wird nirgends verwendet.

Im Suchfeld über der Tabelle suchen Sie nach Name oder Konto. Die Tag-Schaltflächen filtern wie im Popup: Es bleiben nur Profile, die alle gedrückten Tags tragen.

Die wirksame Konfiguration
