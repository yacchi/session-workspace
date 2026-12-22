# Vérifier la version installée

## Pourquoi

L'extension s'exécute dans le même navigateur que votre connexion AWS. Quiconque l'audite, vous, l'équipe de sécurité de votre organisation ou une IA à qui vous demandez de relire le code, doit savoir que le code lu est celui que Chrome exécute. Chaque version publiée sur le Chrome Web Store a une étiquette `v<version>` dans le [dépôt du code source](https://github.com/yacchi/session-workspace) et une [release](https://github.com/yacchi/session-workspace/releases) contenant les fichiers construits à partir de cette étiquette, ce qui permet de les comparer aux fichiers installés.

## Ce que cela montre et ne montre pas

Si tout correspond, cela montre que :

- l'étiquette désigne un seul commit du code source ;
- un workflow GitHub Actions de ce dépôt a construit le zip de la release à partir de ce commit et signé une déclaration en ce sens (l'origine du build) ;
- les fichiers installés par Chrome ont le même contenu que ce build.

Cela ne montre pas que :

- le code est sûr. On le vérifie en le lisant ou en le faisant auditer. Les bibliothèques utilisées et les Actions du workflow font partie de cet audit ; les Actions sont figées dans `.github/workflows/actions.lock`.
- les outils de build, GitHub ou le Chrome Web Store n'ont pas été compromis. La vérification montre que les éléments concordent entre eux.
- une version ultérieure est identique. Vérifiez chaque version que vous installez.

## Étapes

### 1. Trouver le dossier installé

Ouvrez `chrome://extensions`, activez le **mode développeur** et ouvrez les **détails** de l'extension pour voir son ID (`ebjgfmbkkbcpofhpjhhonahibpplednf`) et sa version. Chrome conserve les fichiers installés dans un dossier portant le nom de la version, sous votre profil (`Default` si vous n'en utilisez qu'un) :

| Système | Dossier |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<version>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<version>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<version>_0/` |

Le dossier `_metadata` qu'il contient appartient à Chrome et est exclu de la comparaison.

### 2. Télécharger les listes

Sur la [page des releases](https://github.com/yacchi/session-workspace/releases), ouvrez la release de votre version (`v<version>`) et téléchargez `FILES.sha256` et `FILES.normalized.sha256` dans un même dossier. `FILES.sha256` contient une ligne par fichier du build : son SHA-256 et son chemin. `session-workspace-<version>.zip` est le build lui-même ; téléchargez-le aussi si vous voulez vérifier son origine.

### 3. Comparer les fichiers

Avec [Node.js](https://nodejs.org/), téléchargez les deux petits scripts qui lisent les listes (ils sont dans le dépôt du code source, vous pouvez donc les lire d'abord) et exécutez-les dans le dossier qui contient `FILES.sha256` :

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <dossier de l'extension> FILES.sha256
```

Le script énumère chaque fichier `EQUIVALENT`, `MISMATCH`, `MISSING` ou `EXTRA`, les compte, et ne se termine par `OK` avec le code de sortie 0 que s'il n'y a aucun fichier différent, manquant ou en trop. Le Chrome Web Store ré-encode quelques fichiers à la publication : les JSON sont remis en forme, les icônes PNG recompressées, et `manifest.json` reçoit `key` et `update_url`. Le script les accepte comme `EQUIVALENT` lorsque le contenu est le même, et rien d'autre.

Sans Node.js, sous macOS ou Linux, `shasum` vérifie la même liste. Les fichiers ré-encodés par le store sont signalés `FAILED` ; tous les autres doivent être `OK`. Il ne signale pas les fichiers absents de la liste.

```sh
cd <dossier de l'extension>
shasum -a 256 -c /path/to/FILES.sha256
```

Le store ré-encode les fichiers JSON (`manifest.json` et `_locales/*/messages.json`) et les PNG de `icons/`.

### 4. Vérifier l'origine du build

Avec la [GitHub CLI](https://cli.github.com/), vérifiez le zip par rapport à sa déclaration d'origine :

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

Cela confirme que le zip a été construit par le workflow `release` de `yacchi/session-workspace`. La déclaration ne couvre que le zip. Pour la relier aux listes comparées, décompressez-le dans un dossier vide et exécutez `node verify-installed.mjs <ce dossier> FILES.sha256` ; le résultat doit se terminer par `OK`.

La release contient aussi la déclaration d'origine sous forme de fichier, `session-workspace-<version>.zip.intoto.jsonl`. Pour vérifier avec ce fichier au lieu de récupérer la déclaration depuis GitHub, téléchargez-le dans le même dossier que le zip et exécutez :

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<version>.zip.intoto.jsonl
```

### 5. Ou le construire vous-même

Le build est reproductible : le même commit donne les mêmes fichiers. Le [README](https://github.com/yacchi/session-workspace#verifying-a-release) donne les commandes pour construire une étiquette et comparer `dist/` à `FILES.sha256`.
