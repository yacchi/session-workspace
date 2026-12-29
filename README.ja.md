# Session Workspace for AWS

[English](README.md) | 日本語 | [简体中文](README.zh-CN.md)

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/yacchi/session-workspace/badge)](https://scorecard.dev/viewer/?uri=github.com/yacchi/session-workspace)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18397/badge)](https://www.bestpractices.dev/projects/18397)

ブラウザのツールバーから AWS Console のロールを切り替える拡張機能です。AWS のマルチセッションサインインで、複数のアカウント・ロールの Console を同時に開いておけます。

<img src="https://yacchi.github.io/session-workspace/assets/shots/ja/light/popup.png" alt="拡張機能のポップアップ。検索欄、タグごとに色の付いた AWS のプロファイルの一覧、タグの絞り込み" width="420">

- AWS Extend Switch Roles（AESR）の設定や `~/.aws/config` を、そのまま貼り付けて使えます。
- 複数のアカウント・ロールの Console を、1 つのウィンドウのタブで並べて開けます。
- IAM Identity Center・S3・ローカルのサービスからプロファイルを読み込み、チームで 1 つの設定を共有できます。
- 検索・タグ・色でプロファイルを探せます。画面は 9 言語に対応しています。

**[Chrome に追加](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)** · **[使い方のページ](https://yacchi.github.io/session-workspace/ja/)**

### このリポジトリについて

コードは、利用者・組織・AI がその中身を監査できるように公開しています。以下の節では、拡張機能の通信先と保存するもの、ビルドと検査の仕方、Chrome ウェブストアの版がこのコードからビルドされたことの確かめ方を説明します。

## 概要

S3 またはローカルのサービスから AWS のロールのプロファイル設定を取得し、AWS マネジメントコンソールでロールを切り替える Chrome 拡張機能です。AWS コンソールのマルチセッション対応の上で動き、それがなければ役に立ちません。[Chrome ウェブストア](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)から入れるか、[ソースからビルド](#ソースからのビルド)します。

プロファイルは、IAM Identity Center を使う S3、`127.0.0.1` のローカルサービス、このブラウザでサインインしている AWS のプロジェクト（Builder ID）といったプロバイダから来ます。組織の文書は、承認したあとに 1 つの S3 バケットからだけ読みます。

## 通信先と権限

この拡張機能が通信するのは、AWS のホストと、手元の `127.0.0.1` だけです。作者のサーバーは無く、作者・解析・広告には何も送りません。拡張機能のページの CSP `connect-src` は、接続先を次に限っています。

`'self'` `https://*.amazonaws.com` `https://console.aws.amazon.com` `https://*.console.aws.amazon.com` `https://signin.aws.amazon.com` `https://*.signin.aws.amazon.com` `https://*.app.aws` `http://127.0.0.1:*`

スクリプトを動かすサンドボックスのページは `connect-src 'none'` で、どこにも接続できません。

### セットアップ案内ページからのメッセージ

拡張機能がメッセージを受け付けるのは、設定リンクを配るページ `https://yacchi.github.io/session-workspace/setup/*`（`index.html` を含む）の 1 つだけです。ほかのページからのメッセージは無視します。このページからできるのは次の 2 つです。

- 拡張機能のバージョンを返す（`SETUP_LINK_HELLO`）
- 設定リンクの確認ページを、そのページのタブの隣に新しいタブで開く（`SETUP_LINK_OPEN`）

プロバイダの追加、権限の要求、設定の保存、接続はできません。それらは確認ページで「承認」を押したときだけ行われます。

### インストール時に許可されるホスト

| ホスト                               | 用途                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `https://*.console.aws.amazon.com/*` | ロールの切り替え、コンソールのセッション一覧の読み取り、コンソールのタブのコンテンツスクリプト                                     |
| `https://*.signin.aws.amazon.com/*`  | コンソールへのサインイン（フェデレーション）、ロール切り替えのページ、マルチセッションの選択画面、マルチセッションを有効にする操作 |

### 使うときにオリジンごとに求めるホスト

マニフェストでは広く宣言しますが、拡張機能が Chrome に求めるのは、プロバイダを保存または接続するときに必要なオリジンだけです。断ると、そのプロバイダは使えません。Chrome は 1 つのダイアログに複数のホストを並べることがあるため、ダイアログの数と許可されたホストの数は一致しません（例: ポータルセッション方式での接続では、ポータルと 2 つの STS ホストが 1 つのダイアログに出ます）。AI ブリッジはこの権限を使いません。ブリッジは CORS で拡張機能のページにだけ応答し、接続は CSP の `http://127.0.0.1:*` の範囲に収まります。

| 宣言                        | 実際に求めるオリジン                                                                     | いつ                                                                        |
| --------------------------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `https://*.amazonaws.com/*` | `https://<bucket>.s3.<region>.amazonaws.com/*`                                           | S3 の場所を保存するとき（選んだリージョンのもの）                           |
|                             | `https://sts.<region>.amazonaws.com/*` と `https://sts.amazonaws.com/*`                  | IAM Identity Center のプロバイダに接続するとき（ロールの連鎖の AssumeRole） |
|                             | `https://oidc.<region>.amazonaws.com/*` と `https://portal.sso.<region>.amazonaws.com/*` | OIDC 方式で接続するとき                                                     |
|                             | `https://session-workspace-<account>-<region>-an.s3.<region>.amazonaws.com/*`            | 組織の設定の取り込みを承認するとき（組織の設定アカウントのバケット）        |
| `https://*.app.aws/*`       | `https://<instance>.portal.<region>.app.aws/*`                                           | ポータルセッション方式で接続するとき                                        |
| `http://127.0.0.1/*`        | `http://127.0.0.1/*`                                                                     | OIDC のサインインのリダイレクトの受け取り、ローカルのネイティブサービス     |

### 許可された内容の確認と絞り込み

設定ページの「プロバイダ」にある **許可されたアクセス** の節に、許可されたアクセスの一覧があります。インストール時に許可されたものと、あとから許可されたものに分かれ、それぞれを使うプロバイダも示します。あとから許可され、どのプロバイダも使っていないものは、そこで取り消せます。

プロバイダを削除したとき、またはこのブラウザで S3 の場所・リージョン・開始 URL・接続方式を変更して保存したとき、ほかのプロバイダが使っていないオリジンは返します。別のブラウザから同期された変更は比較しません。その場合は、使われていないオリジンが一覧に出て、取り消せます。

Chrome の権限のダイアログに見覚えのないバケットのホストが出たら、断ってください。

### API の権限

| 権限                                  | 用途                                                                                                                                                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                             | 設定と状態の保存                                                                                                                                                                                                                                                 |
| `tabs`                                | コンソールのタブを探し、新しいタブでセッションを開く。開いている IAM Identity Center のポータル（`*.portal.*.app.aws`）を探し、設定ページ・ツールバーのアイコン・ポップアップで追加を案内する。Chrome では「閲覧履歴の読み取り」と表示されます                   |
| `tabGroups`                           | コンソールのタブをアカウントごとにグループ化する。その設定がオンの間だけ（初期値はオン）                                                                                                                                                                         |
| `scripting`                           | すでに開いているコンソールのタブへコンテンツスクリプトを入れる。上のホストの範囲内だけ                                                                                                                                                                           |
| `alarms`                              | セッションの期限の確認                                                                                                                                                                                                                                           |
| `offscreen`                           | サンドボックスでのスクリプトの実行                                                                                                                                                                                                                               |
| `declarativeNetRequestWithHostAccess` | OIDC のサインインの戻り先（`127.0.0.1`）を拡張機能のページへ転送する。また、AWS のセッション選択画面とアカウントのサインインの URL にパラメータ（`login_hint`）を付け足し、セッションが 1 つでも選択画面を出し、リンクのアカウントを引き継ぐ。設定でオフにできる |

## 保持しないもの、しないこと、守れないもの

- **長期の秘密も、ロールの認証情報も保持しません。** ポータルセッション方式はトークンを一切持ちません。OIDC 方式が持つのは、約 1 時間で切れるアクセストークンまでで、セッションのメモリ上だけ、ディスクには書きません。
- **Cookie やトークンは読みません。** ロールの切り替え、コンソールのセッション一覧の読み取り、サインインは、ブラウザ自身の AWS の Cookie で動きます。Cookie を付けるのはブラウザで、拡張機能は読みません。
- **遠隔コードはありません。** 実行するスクリプトは、同梱のもの、あなたが書いたもの、あなたが動かす AI エージェントが提案してあなたが採用したもの、組織が提供しあなたが採用してから動くものだけです。スクリプトは `connect-src` が `'none'` のサンドボックスのページで動きます。
- **テレメトリはありません。** 作者にも、解析にも、広告にも何も送りません。
- **設定は端末に残ります**（`chrome.storage.local`）。同期をオンにした場合を除きます。サインインの状態、セッション、診断、組織の記録は同期されません。
- **AI の機能が送るのは、あなたが選んだものだけです。** **メッセージをコピー**はクリップボードに文章を置くだけで、貼るのはあなたです。**AI エージェントに頼む**は `127.0.0.1` でブリッジを動かし、一致する `Host` ヘッダーと、ブリッジが 2 つ目の秘密を持っていると示したあとにだけページが送る秘密を受け付けます。AI に届く範囲は **実際の入力値を含める**で決まります。オフなら種類と件数だけ、オンなら実際の値も加わります。**AI に採用させる**は初期値がオフで、接続が終わると切れます。プロバイダの追加・削除や、読み取り先の変更は採用しません。コピーされる依頼文は、[サイト](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md)にある手順の場所と、ブリッジのプログラムの SHA-256 をエージェントに伝えます。プログラムのソースは `src/application/script-agent-bridge.ts` の `AGENT_BRIDGE_SOURCE` です。手順では、一致しないプログラムを実行しないよう指示しています。手順の文章そのものは照合されません。拡張機能がこのためにサイトへ接続することはありません。ブリッジの秘密は、コピーした依頼文と保存された `arw-connection.json` に残ります（仕様です）。ブリッジはどのプログラムが持っているかを確かめないので、どちらもパスワードのように扱ってください。ブラウザポリシーのキー `organizationDocument` は、組織の文書を確認なしで適用します。

守れないもの:

- 乗っ取られた実行中のブラウザや拡張機能、あなたのユーザーで動くマルウェアは、ブラウザのセッションの中で動けて、この拡張機能が扱うセッションを使えます。
- ホスト権限は、乗っ取られた拡張機能がデータを外へ送ることを止めません。拡張機能のページは、CSP の `connect-src` の範囲で、CORS に応答する `*.amazonaws.com` のどのホストにも接続でき、タブを開くことは CSP の外です。ホスト権限の価値は、何が許可されているかを見て絞れることにあります。
- **実際の入力値を含める**をオフにすると AI に送る内容は減りますが、AI が返す内容に値をわざと符号化することは止められません（例: 値をプロファイル数に変えるスクリプトを書く）。

## プライバシー

この節が Session Workspace for AWS のプライバシーポリシーです。

拡張機能に自前のサーバーはありません。作者のために何も収集せず、解析にも広告にも送りません。遠隔コードはありません（上を参照）。

- **AWS のサインイン状態。** ロールの切り替え、セッションの一覧、サインインに、ブラウザの AWS コンソールとアクセスポータルのセッションを使います。Cookie は読みません。
- **AWS コンソールのページとタブ。** コンテンツスクリプトが、AWS コンソールとサインインのページに出ているアカウント・ロール・セッション一覧を読みます。`tabs` 権限は、コンソールのタブを探してセッションを開くために使います。設定ページ・ツールバーのアイコン・ポップアップも開いているタブのアドレスを読みますが、まだ設定していない IAM Identity Center のポータル（`https://ssoins-….portal.<リージョン>.app.aws`）の追加を案内するためだけで、どこにも送りません。追加しないと選んだポータルはこの端末に記録し、同期しません。この検出は設定で止められます（`detect_open_portals`）。
- **設定。** プロファイル、プロバイダ、スクリプト、タグ、設定は、Chrome がこの端末に保存します。設定ページで同期をオンにすると、手動の設定とスクリプトが、Google アカウントに属する Chrome の同期に保存されます。手動の設定に書かれた設定・タグのルール・プロバイダはそれと一緒に届きます。ローカルサービスのプロバイダは同期しません。
- **組織の設定。** 読み取り先を承認したあとにだけ、1 つの S3 バケットの `organization.json` を、1 つの権限セットの認証情報で読み、この端末に置きます。
- **データの送り先。** AWS（[通信先と権限](#通信先と権限)に挙げたホスト）、あなたが設定した S3 バケットまたはローカルのサービス、手元の `127.0.0.1` だけです。
- **AI の機能。** データが AI のサービスに届くのは、コピーしたメッセージをあなたが貼ったとき、またはあなたが選んだエージェントで **AI エージェントに頼む**を動かしたときだけです。

Chrome の API から受け取った情報の利用と転送は、[Chrome ウェブストアのユーザーデータポリシー](https://developer.chrome.com/docs/webstore/program-policies/)（限定的な使用の要件を含む）に従います。データを販売せず、広告や与信の目的に使わず、人が読むこともありません。

プライバシーについての質問は [GitHub Issues](https://github.com/yacchi/session-workspace/issues) へ。データを消すには拡張機能をアンインストールします。同期にしたデータは、Google アカウントで Chrome の同期データを消去しても消せます。

## セキュリティ

していることを、確かめられる事実として並べます。

- **CodeQL**（拡張クエリ）が `main` へのすべての push を走査します。結果はリポジトリのコードスキャンのアラートにあります。
- **Dependabot** のアラートとセキュリティ更新がオンで、GitHub Actions の更新も Dependabot が行います。
- **実行時の依存はゼロ。** `package.json` にあるのは開発用の依存だけで、拡張機能は自分のコードを同梱します。
- **シークレットスキャン**とプッシュ保護がオンです。
- **再現できるビルド。** 同じコミットから同じファイルができます。Chrome ウェブストアに出した版には、タグ `v<版>` と、zip・SHA-256 の一覧・ビルドの出所の証明を付けた GitHub のリリースがあります。[リリースの確かめ方](#リリースの確かめ方)を参照してください。
- **OpenSSF Scorecard** が毎週と `main` への push のたびに動きます。冒頭のバッジから結果に飛べます。
- **最小の権限。** ワークフローは権限をジョブごとに与えて既定は読み取りのみにし、GitHub Actions は `.github/workflows/actions.lock` でコミットの SHA に固定し、拡張機能自身の権限は上に挙げています。
- **自前のサーバーも、長期の秘密もありません。** 拡張機能にバックエンドは無く、リリースのワークフローは保存したシークレットを使いません（GitHub の短命のトークンでサインインします）。

脆弱性は、Issue ではなく [GitHub の非公開の脆弱性報告](https://github.com/yacchi/session-workspace/security/advisories/new)で報告してください。[SECURITY.md](./SECURITY.md)も参照してください。

## リリースの確かめ方

Chrome ウェブストアに出した各版には、このリポジトリにタグ `v<版>`（例: `v0.2.1`）があり、そのタグから `release` ワークフローが作ったビルドを載せた [GitHub のリリース](https://github.com/yacchi/session-workspace/releases)があります。

- `session-workspace-<版>.zip`: ビルドした拡張機能。並びと時刻を固定して zip にしたもの。
- `session-workspace-<version>.zip.intoto.jsonl`: zip のビルドの来歴証明。
- `SHA256SUMS`: zip のハッシュ。
- `FILES.sha256`: zip の中のすべてのファイルのハッシュ。1 ファイル 1 行の `<sha256>  <パス>` で、並べ替え済み、パスは拡張機能のルートからの相対。
- `coverage-summary.txt`: そのビルドのテストカバレッジの要約。
- `FILES.normalized.sha256`: JSON と PNG のファイルについて、符号化の仕方によらない内容のハッシュ（下を参照）。

リリースが示すのは、ビルドの出どころ（このリポジトリの、このタグを、このワークフローで作った）ことです。コードが安全であることは示しません。それは読んで確かめてください。

**ビルドの出所を確かめる。** [GitHub CLI](https://cli.github.com/) で、zip をダウンロードしたフォルダで実行します。

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

GitHub から取得する代わりに、リリースにある証明のファイルを使う場合:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<version>.zip.intoto.jsonl
```

**自分で組み直す。** ビルドは再現できます。同じコミットからは同じファイルができます。

```sh
git clone https://github.com/yacchi/session-workspace.git
cd session-workspace
git checkout v<version>
pnpm install --frozen-lockfile
pnpm build
node scripts/file-hashes.mjs dist | diff - FILES.sha256
```

古いタグにリリースを付けるには、`main` から `release` ワークフローを手で動かしてタグを入力します。リリースのワークフローができる前に作ったタグには `scripts/file-hashes.mjs` が入っていません。新しい checkout のものを、そのタグの `dist/` に対して実行してください。

**インストールした拡張機能と比べる。** Chrome は、インストールしたファイルを `<profile>/Extensions/<拡張機能の ID>/<版>_0/` に置きます。`<profile>` は、Chrome のユーザーデータのディレクトリの中の `Default` などのフォルダです。

| OS      | ユーザーデータのディレクトリ                  |
| ------- | --------------------------------------------- |
| macOS   | `~/Library/Application Support/Google/Chrome` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data`      |
| Linux   | `~/.config/google-chrome`                     |

拡張機能の ID は Chrome ウェブストアのアドレスの最後の部分で、`chrome://extensions` にも出ます。リリースから `FILES.sha256` と `FILES.normalized.sha256` を 1 つのフォルダにダウンロードし、Node.js で実行します。

```sh
node scripts/verify-installed.mjs <extension-dir> FILES.sha256
```

スクリプトは、Chrome が足す `_metadata/` を除く `<extension-dir>` のすべてのファイルのハッシュを取り、`MISMATCH`・`MISSING`・`EXTRA` のファイルを報告します。1 つも無いときだけ終了コード 0 で終わります。Chrome ウェブストアは公開時にいくつかのファイルを再符号化します。JSON は整形し直され、PNG は圧縮し直され、`manifest.json` には `key` と `update_url` が加わります。スクリプトは、`FILES.sha256` の隣の `FILES.normalized.sha256` を使い、内容が同じならこれらを `EQUIVALENT` として受け入れ、ほかの変更は受け入れません。そのファイルが無いと、これらのファイルは `MISMATCH` になります。

## 貢献

- **Issue は歓迎します。** 不具合の報告、質問、アイデアは [GitHub Issues](https://github.com/yacchi/session-workspace/issues) へ。
- **プルリクエストは受け付けません。** 作成できるのはメンテナと Dependabot だけで、リポジトリの設定で強制しています。AWS のサインインを扱う拡張機能に、外からのコードを入れないためです。
- Issue をきっかけにした修正はメンテナが書き、報告者を `Co-authored-by` に記します。
- 脆弱性は Issue ではなく非公開で報告してください（[セキュリティ](#セキュリティ)を参照）。

[CONTRIBUTING.md](./CONTRIBUTING.md)も参照してください（英語）。

## ソースからのビルド

```sh
pnpm install --frozen-lockfile
pnpm build
```

そのあと `chrome://extensions`（デベロッパーモードをオン）で **パッケージ化されていない拡張機能を読み込む**から `dist/` を読み込みます。`pnpm check` は整形・lint・型・テスト・ビルドを行い、`pnpm test:coverage` はカバレッジの要約を出します。

## ライセンス

[MIT](./LICENSE)

## 商標

これは独立したプロジェクトです。Amazon Web Services, Inc. およびその関連会社とは提携しておらず、後援も承認も受けていません。Amazon Web Services、AWS、AWS のサービスの名前は、Amazon.com, Inc. またはその関連会社の商標です。
