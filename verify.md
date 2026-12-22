# Verify the version you installed

## Why

The extension runs in your browser next to your AWS sign-in. Anyone who audits it, whether you, your organization's security team or an AI you ask to review the code, needs to know that the code they read is the code Chrome runs. Every version published to the Chrome Web Store has a tag `v<version>` in the [source repository](https://github.com/yacchi/session-workspace) and a [release](https://github.com/yacchi/session-workspace/releases) with the files built from that tag, so the installed files can be compared with them.

## What this shows and what it does not

A match shows that:

- the tag names one commit of the source code,
- a GitHub Actions workflow in that repository built the release's zip from that commit, and signed a statement saying so (the build's provenance), and
- the files Chrome installed have the same content as that build.

It does not show that:

- the code is safe. Read it, or have it audited. The libraries it uses and the Actions the workflow uses are part of that audit; the Actions are pinned in `.github/workflows/actions.lock`.
- the build tools, GitHub or the Chrome Web Store were not compromised. The check shows that the pieces agree with each other.
- a later version is the same. Check each version you install.

## Steps

### 1. Find the installed folder

Open `chrome://extensions`, turn on **Developer mode**, and open the extension's **Details** to see its ID (`ebjgfmbkkbcpofhpjhhonahibpplednf`) and version. Chrome keeps the installed files in a folder named after the version, under your profile (`Default` unless you use several profiles):

| OS | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<version>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<version>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<version>_0/` |

The `_metadata` folder inside it is Chrome's own and is left out of the comparison.

### 2. Download the lists

On the [releases page](https://github.com/yacchi/session-workspace/releases), open the release for your version (`v<version>`) and download `FILES.sha256` and `FILES.normalized.sha256` into one folder. `FILES.sha256` has one line per file of the build: its SHA-256 and its path. `session-workspace-<version>.zip` is the build itself; download it too if you want to check its provenance.

### 3. Compare the files

With [Node.js](https://nodejs.org/), download the two small scripts that read the lists (they are in the source repository, so you can read them first), and run them in the folder that holds `FILES.sha256`:

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <extension folder> FILES.sha256
```

The script lists each file that is `EQUIVALENT`, `MISMATCH`, `MISSING` or `EXTRA`, then counts them, and ends with `OK` and exit code 0 only when there is no mismatch, missing or extra file. The Chrome Web Store re-encodes a few files when it publishes them: JSON files are reformatted, PNG icons are recompressed, and `manifest.json` gains `key` and `update_url`. The script accepts those as `EQUIVALENT` when the content is the same, and nothing else.

Without Node.js, on macOS or Linux, `shasum` checks the same list. Files the store re-encoded are reported `FAILED`; every other file must be `OK`. It does not report files that are not in the list.

```sh
cd <extension folder>
shasum -a 256 -c /path/to/FILES.sha256
```

The files the store re-encodes are the JSON files (`manifest.json` and `_locales/*/messages.json`) and the PNG files in `icons/`.

### 4. Check where the build came from

With the [GitHub CLI](https://cli.github.com/), check the zip against its provenance statement:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

It confirms that the zip was built by the `release` workflow of `yacchi/session-workspace`. The statement covers the zip only. To tie it to the lists you compared, unzip it into an empty folder and run `node verify-installed.mjs <that folder> FILES.sha256`; it must end with `OK`.

The release also has the provenance statement as a file, `session-workspace-<version>.zip.intoto.jsonl`. To check against that file instead of fetching the statement from GitHub, download it next to the zip and run:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<version>.zip.intoto.jsonl
```

### 5. Or build it yourself

The build is reproducible: the same commit gives the same files. The [README](https://github.com/yacchi/session-workspace#verifying-a-release) lists the commands to build a tag and compare `dist/` with `FILES.sha256`.
