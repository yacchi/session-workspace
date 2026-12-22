# Die installierte Version überprüfen

## Warum

Die Erweiterung läuft im selben Browser wie Ihre AWS-Anmeldung. Wer sie prüft, sei es Sie, das Sicherheitsteam Ihrer Organisation oder eine KI, die den Code durchsieht, muss wissen, dass der gelesene Code der Code ist, den Chrome ausführt. Jede im Chrome Web Store veröffentlichte Version hat im [Quell-Repository](https://github.com/yacchi/session-workspace) ein Tag `v<Version>` und ein [Release](https://github.com/yacchi/session-workspace/releases) mit den aus diesem Tag gebauten Dateien. Die installierten Dateien lassen sich damit vergleichen.

## Was das zeigt und was nicht

Stimmt alles überein, ist gezeigt, dass:

- das Tag auf genau einen Commit des Quellcodes verweist,
- ein GitHub-Actions-Workflow dieses Repositorys die ZIP-Datei des Releases aus diesem Commit gebaut und eine signierte Aussage darüber abgelegt hat (die Herkunft des Builds), und
- die von Chrome installierten Dateien denselben Inhalt haben wie dieser Build.

Nicht gezeigt ist, dass:

- der Code sicher ist. Das klärt man durch Lesen oder ein Audit. Die verwendeten Bibliotheken und die Actions des Workflows gehören dazu; die Actions sind in `.github/workflows/actions.lock` festgelegt.
- die Build-Werkzeuge, GitHub oder der Chrome Web Store nicht kompromittiert wurden. Geprüft wird nur, dass die Teile zueinander passen.
- eine spätere Version genauso ist. Prüfen Sie jede Version, die Sie installieren.

## Schritte

### 1. Den installierten Ordner finden

Öffnen Sie `chrome://extensions`, aktivieren Sie den **Entwicklermodus** und öffnen Sie die **Details** der Erweiterung, um ID (`ebjgfmbkkbcpofhpjhhonahibpplednf`) und Version zu sehen. Chrome legt die installierten Dateien in einem nach der Version benannten Ordner in Ihrem Profil ab (`Default`, wenn Sie nur ein Profil nutzen):

| System | Ordner |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<Version>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<Version>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<Version>_0/` |

Der Ordner `_metadata` darin gehört Chrome und bleibt beim Vergleich außen vor.

### 2. Die Listen herunterladen

Öffnen Sie auf der [Release-Seite](https://github.com/yacchi/session-workspace/releases) das Release Ihrer Version (`v<Version>`) und laden Sie `FILES.sha256` und `FILES.normalized.sha256` in einen Ordner herunter. `FILES.sha256` enthält pro Datei des Builds eine Zeile mit SHA-256 und Pfad. `session-workspace-<Version>.zip` ist der Build selbst; laden Sie ihn auch herunter, wenn Sie seine Herkunft prüfen wollen.

### 3. Die Dateien vergleichen

Laden Sie mit [Node.js](https://nodejs.org/) die beiden kleinen Skripte herunter, die die Listen lesen (sie liegen im Quell-Repository, Sie können sie vorher lesen), und führen Sie sie in dem Ordner aus, der `FILES.sha256` enthält:

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <Erweiterungsordner> FILES.sha256
```

Das Skript nennt jede Datei, die `EQUIVALENT`, `MISMATCH`, `MISSING` oder `EXTRA` ist, zählt sie und endet nur dann mit `OK` und Exit-Code 0, wenn es keine abweichende, fehlende oder zusätzliche Datei gibt. Der Chrome Web Store kodiert beim Veröffentlichen einige Dateien neu: JSON-Dateien werden neu formatiert, PNG-Symbole neu komprimiert, und `manifest.json` erhält `key` und `update_url`. Das Skript akzeptiert diese als `EQUIVALENT`, wenn der Inhalt gleich ist, und sonst nichts.

Ohne Node.js prüft unter macOS oder Linux `shasum` dieselbe Liste. Vom Store neu kodierte Dateien melden `FAILED`; jede andere Datei muss `OK` sein. Dateien, die nicht in der Liste stehen, meldet es nicht.

```sh
cd <Erweiterungsordner>
shasum -a 256 -c /path/to/FILES.sha256
```

Neu kodiert werden die JSON-Dateien (`manifest.json` und `_locales/*/messages.json`) und die PNG-Dateien in `icons/`.

### 4. Die Herkunft des Builds prüfen

Prüfen Sie mit der [GitHub CLI](https://cli.github.com/) die ZIP-Datei gegen ihre Herkunftsaussage:

```sh
gh attestation verify session-workspace-<Version>.zip -R yacchi/session-workspace
```

Das bestätigt, dass die ZIP-Datei vom Workflow `release` von `yacchi/session-workspace` gebaut wurde. Die Aussage gilt nur für die ZIP-Datei. Um sie mit den verglichenen Listen zu verbinden, entpacken Sie die Datei in einen leeren Ordner und führen Sie `node verify-installed.mjs <dieser Ordner> FILES.sha256` aus; es muss mit `OK` enden.

Das Release enthält die Herkunftsaussage auch als Datei `session-workspace-<Version>.zip.intoto.jsonl`. Um mit dieser Datei zu prüfen, statt die Aussage von GitHub abzurufen, laden Sie sie in denselben Ordner wie die ZIP-Datei herunter und führen Sie Folgendes aus:

```sh
gh attestation verify session-workspace-<Version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<Version>.zip.intoto.jsonl
```

### 5. Oder selbst bauen

Der Build ist reproduzierbar: derselbe Commit ergibt dieselben Dateien. Die [README](https://github.com/yacchi/session-workspace#verifying-a-release) nennt die Befehle, um ein Tag zu bauen und `dist/` mit `FILES.sha256` zu vergleichen.
