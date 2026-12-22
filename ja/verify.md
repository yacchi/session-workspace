# インストールした版を確かめる

## なぜ確かめるのか

この拡張機能は、AWS のサインインと同じブラウザの中で動きます。監査する人（あなた、組織のセキュリティ担当、コードの確認を頼んだ AI）は、読んだコードと Chrome が実行しているコードが同じだと分かる必要があります。Chrome ウェブストアに出した版には、[ソースのリポジトリ](https://github.com/yacchi/session-workspace)に `v<版>` のタグがあり、そのタグから作ったファイルが[リリース](https://github.com/yacchi/session-workspace/releases)に置いてあります。インストールされたファイルをそれと照合できます。

## 確かめられること・確かめられないこと

一致すれば、次のことが分かります。

- タグがソースコードの一つのコミットを指していること。
- そのリポジトリの GitHub Actions のワークフローが、そのコミットからリリースの zip を作り、そう述べる署名つきの記録（ビルドの出どころ）を残したこと。
- Chrome がインストールしたファイルの中身が、そのビルドと同じであること。

次のことは分かりません。

- コードが安全であること。安全かどうかは、コードを読むか監査して確かめます。使っているライブラリとワークフローが使う Actions も監査の対象です。Actions は `.github/workflows/actions.lock` で版を固定しています。
- ビルドの道具・GitHub・Chrome ウェブストアが侵害されていないこと。確かめるのは、それぞれの部品が互いに食い違わないことです。
- 後の版も同じであること。インストールする版ごとに確かめてください。

## 手順

### 1. インストールされたフォルダを探す

`chrome://extensions` を開き、**デベロッパー モード**をオンにして、拡張機能の**詳細**で ID（`ebjgfmbkkbcpofhpjhhonahibpplednf`）と版を確かめます。Chrome はインストールしたファイルを、プロファイル（複数使っていなければ `Default`）の下の、版の名前のフォルダに置きます。

| OS | フォルダ |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<版>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<版>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<版>_0/` |

中にある `_metadata` フォルダは Chrome 自身のもので、照合の対象から外します。

### 2. 一覧をダウンロードする

[リリースのページ](https://github.com/yacchi/session-workspace/releases)で自分の版（`v<版>`）のリリースを開き、`FILES.sha256` と `FILES.normalized.sha256` を同じフォルダにダウンロードします。`FILES.sha256` は、ビルドのファイルごとに SHA-256 とパスを 1 行で書いた一覧です。`session-workspace-<版>.zip` はビルドそのものです。出どころも確かめるなら、これもダウンロードします。

### 3. ファイルを照合する

[Node.js](https://nodejs.org/) があれば、一覧を読む二つの小さなスクリプトをダウンロードして（ソースのリポジトリにあるので、先に読めます）、`FILES.sha256` のあるフォルダで実行します。

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <拡張機能のフォルダ> FILES.sha256
```

`EQUIVALENT`・`MISMATCH`・`MISSING`・`EXTRA` のファイルを一つずつ挙げ、件数を出します。食い違い・不足・余分なファイルが無いときだけ、最後に `OK` と出て終了コードが 0 になります。Chrome ウェブストアは、公開するときに一部のファイルを作り直します。JSON は整形し直され、PNG のアイコンは圧縮し直され、`manifest.json` には `key` と `update_url` が足されます。スクリプトは、これらを中身が同じなら `EQUIVALENT` として受け入れ、ほかの違いは受け入れません。

Node.js が無い macOS・Linux では、`shasum` で同じ一覧を確かめられます。ストアが作り直したファイルは `FAILED` と出ますが、ほかのファイルはすべて `OK` でなければなりません。一覧に無いファイルは報告されません。

```sh
cd <拡張機能のフォルダ>
shasum -a 256 -c /path/to/FILES.sha256
```

ストアが作り直すのは、JSON のファイル（`manifest.json` と `_locales/*/messages.json`）と `icons/` の PNG です。

### 4. ビルドの出どころを確かめる

[GitHub CLI](https://cli.github.com/) で、zip を出どころの記録と照合します。

```sh
gh attestation verify session-workspace-<版>.zip -R yacchi/session-workspace
```

zip が `yacchi/session-workspace` の `release` ワークフローで作られたことが確かめられます。記録が保証するのは zip だけです。照合した一覧と結びつけるには、zip を空のフォルダに展開して `node verify-installed.mjs <そのフォルダ> FILES.sha256` を実行し、最後に `OK` と出ることを確かめます。

リリースには、出どころの記録が `session-workspace-<版>.zip.intoto.jsonl` というファイルでも置いてあります。GitHub から記録を取得せずにこのファイルで確かめるなら、zip と同じフォルダにダウンロードして実行します。

```sh
gh attestation verify session-workspace-<版>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<版>.zip.intoto.jsonl
```

### 5. 自分でビルドする

ビルドは再現します。同じコミットからは同じファイルができます。タグをビルドして `dist/` を `FILES.sha256` と比べる手順は、[README](https://github.com/yacchi/session-workspace#verifying-a-release) にあります。
