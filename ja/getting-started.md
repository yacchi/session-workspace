# はじめに

## 1. インストール

[Chrome ウェブストア](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)から拡張機能を追加します。Chrome 127 以降が必要です。

自分でビルドする場合は、[ソースコード](https://github.com/yacchi/session-workspace)を参照してください。`pnpm install`、`pnpm build` のあと、`chrome://extensions` で**デベロッパー モード**をオンにして `dist/` を読み込みます。

## 2. マルチセッションを有効にする {#multi-session}

この拡張機能は、AWS Console のマルチセッションでだけ動きます。AWS Console にサインインし、右上のアカウントメニューからマルチセッションを有効にしてください。有効にしても、誰もサインアウトされません。有効にすると、1 つのブラウザで最大 5 つのセッションを開いておけます。

マルチセッションが無効のときは、ポップアップにそのことが表示され、ロールは切り替わりません。

## 3. 最初のプロファイルを追加する

いちばん手早いのは、手元にある設定を貼り付ける方法です。

1. 設定ページを開きます。拡張機能のアイコンを右クリックして**オプション**を選ぶか、ポップアップの歯車アイコンをクリックします。
2. **設定ファイル**を開き、設定を貼り付けて**設定を有効化**をクリックします。

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

AWS の共有 config ファイル（`~/.aws/config`）は、そのまま貼り付けられます。`role_arn` と `source_profile` を書いた `[profile …]`、`[sso-session …]` と `sso_account_id`・`sso_role_name` を使う AWS CLI のシングルサインオンのプロファイル、`aws login` が書いたプロファイルのどれも読み込めます。シングルサインオンのプロファイルを開くには、[IAM Identity Center の Provider](https://yacchi.github.io/session-workspace/ja/providers.html#iam-identity-center) を接続してください。AESR の設定もそのまま使えます。この拡張機能はアクセスキーを使わないので、`~/.aws/credentials` は貼り付けないでください。

IAM Identity Center や S3 などからプロファイルを読み込むには、[Provider](https://yacchi.github.io/session-workspace/ja/providers.html) を追加します。

## 4. ロールを開く

ツールバーからポップアップを開き、プロファイルをクリックすると、専用のタブに AWS Console のセッションとして開きます。プロファイル名・ロール・アカウントで検索でき、並び順は名前順・利用頻度順・`sws_priority` 順から選べます。

ポップアップ

## 設定ページ

| セクション | 内容 |
| --- | --- |
| 一般 | 配色、表示言語、セッション、Console のオプション、拡張機能がアクセスを許可されているホスト |
| Provider | プロファイルの取得元 |
| 設定ファイル | 貼り付けたり書いたりした設定（`~/.aws/config` または AESR の形式） |
| タグ | タグごとの色・並び順・一覧での表示の規則 |
| スクリプト | 各取得元のデータをプロファイルに変換し、ポップアップの表示を決める JavaScript |
| 実際に使われる設定 | 取得元とスクリプトを経て、実際に使われているプロファイルの一覧 |
| AI と設定する | AI エージェントでの設定 |
| 設定の同期 | 設定をこの端末にだけ保存するか、Chrome の同期で共有するか |
| 組織の設定 | 組織から配られた設定（組織の設定があるときだけ表示されます） |
| 診断 | 取得やサインインに失敗したときの詳細、開いているセッションの一覧 |

実際に使われる設定
