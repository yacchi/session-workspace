# Provider

Provider はプロファイルの取得元です。設定ページの **Provider** から追加します。有効なすべての Provider と設定ファイルがまとめて[スクリプト](https://yacchi.github.io/session-workspace/ja/customize.html)で処理され、その結果が実際に使われる設定になります。

| 種類 | 取得対象 | サインイン方式 |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/ja/providers.html#identity-center) | 割り当てられたアカウントとロール、S3 オブジェクト、またはその両方 | アクセスポータルのセッションを利用、または OIDC |
| [ローカルサービス](https://yacchi.github.io/session-workspace/ja/providers.html#native-local-service) | 127.0.0.1 のエンドポイント | なし |
| [AWS のプロジェクト（Builder ID）](https://yacchi.github.io/session-workspace/ja/providers.html#aws-projects-builder-id) | このブラウザでサインインしているプロジェクト | トークンなし |

## Provider の一覧

設定ページの **Provider** では、一覧の上に **すべて Fetch** と **Provider を追加** があります。一覧の下の **Provider の設定** で、次の 2 つを決めます。

- **開いている IAM Identity Center のポータルを検出する**（`detect_open_portals`）: まだ設定していない IAM Identity Center のポータルをタブで開いているとき、ツールバーのアイコンのバッジとポップアップの 1 行で、Provider の追加を案内します。**追加**を押すと、sso-session の名前を確認して保存し、そのまま接続します。**追加しない**で、そのポータルの案内を閉じられます。
- **一覧を取り直すまでの時間**（`provider_cache_max_age_minutes`）: [Provider の取り直し](https://yacchi.github.io/session-workspace/ja/settings.html#cache)を参照してください。

Provider の一覧

S3 のオブジェクトやローカルサービスに何を置けばよいかは、[S3 やローカルサービスに何を置くか](https://yacchi.github.io/session-workspace/ja/providers.html#what-to-publish) を参照してください。

Chrome へのホスト権限のリクエストは、そのホストを必要とする Provider を保存または接続するときにだけ行われます。ホストと用途の一覧は [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) に記載しています。

## IAM Identity Center {#identity-center}

### 設定

IAM Identity Center の Provider の追加画面

**種別**に **IAM Identity Center** を選び、次を入力します。

- **名前**: 一覧に表示される名前です。Provider の名前を変えても、認可と取得済みのデータは残ります。
- **sso-session**: 設定ファイルの `[sso-session …]` のセクションから選びます。start URL（`sso_start_url`）とリージョン（`sso_region`）はここから取られます。変えるには設定ファイルを変えてください。
- **接続の方式**: **ポータルのセッション**（既定）または **OIDC** を選びます（詳細は後述）。
- **データソース**: **Identity Center API（アカウントとロールの一覧）**、**S3 オブジェクト**、またはその両方を選びます。両方を選ぶと、スクリプトはこの Provider から 2 つの Source を受け取ります。
- **S3 URI**: **S3 オブジェクト**を使う場合のみ指定します。`s3://<bucket>/<key>` または `https://<bucket>.s3.<region>.amazonaws.com/<key>` の形式で入力します。
- **バケットのリージョン**: **S3 オブジェクト**を使う場合のみ指定します。誤ったリージョンで保存しようとすると、拡張機能がバケットの場所を知らせ、保存は行われません。
- **アカウント ID**・**許可セット**: **S3 オブジェクト**を使う場合のみ指定します。オブジェクトを読み取るロールのアカウントと許可セットです。許可セットにはパターンが使えます（[許可セットのパターン](https://yacchi.github.io/session-workspace/ja/providers.html#permission-set-patterns)）。

Provider の詳細では、start URL は AWS access portal へのリンクになります。

### S3 の URL {#s3-url}

**S3 の URL** は `s3://<バケット>/<キー>` か `https://<バケット>.s3.<リージョン>.amazonaws.com/<キー>` の形で入力します。保存すると、Chrome はそのバケットのホストへのアクセスだけを求めます。リージョンの初期値は sso-session の `sso_region` です。URL にリージョンが含まれているときは、その値を使います。

キーには、サインインしているユーザーの値に置き換わる変数を書けます。取得のたびに置き換えます。

| 変数 | 置き換わる値 |
| --- | --- |
| `{sso_user_name}` | IAM Identity Center のユーザー名 |
| `{sso_email}` | ユーザーのメールアドレス |
| `{sso_attr:<キー>}` | IAM Identity Center でユーザーに付いた属性の値 |

例: `users/{sso_user_name}/roles.ini`。ほかの変数は使えません。値が空のとき、または `/`・`{`・`}`・`*`・`?` を含むときは、オブジェクトを取得しません。

### 許可セットのパターン {#permission-set-patterns}

S3 のオブジェクトは、設定したアカウントの許可セットのロールで読み取ります（sso-session の `sws_s3_account_id` と `sws_s3_role_name`）。許可セットはパターンで書きます。

- `*` は任意の文字列に一致します。
- カンマで区切ると、8 個まで並べられます。
- 左から順に調べ、あなたに割り当てられた許可セットのうち、ちょうど 1 件に一致した最初のパターンを使います。一致するものがないパターンは飛ばします。
- 一致する許可セットが複数あるパターンに当たったときは、曖昧なので S3 のオブジェクトを取得しません。パターンを絞ってください。
- どのパターンにも一致しないときも取得しません。画面には、割り当てられている許可セットが表示されます。

### 許可セットごとに S3 の URL を分ける {#s3-url-per-permission-set}

個人の許可セットとグループの許可セットで別のオブジェクトを読むには、Provider の編集画面で **許可セットごとに S3 の URL を分ける** をオンにし、許可セットごとに 1 行ずつ入力します。設定ファイルでは、`sws_s3_role_name` のパターンと同じ順に、`sws_s3_url` へ URL をカンマで区切って並べます。

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- 使われたパターンと組になっている URL だけを読みます。読めなければ取得は失敗し、ほかの URL は試しません。
- URL は 1 つだけ書くか、パターンと同じ数だけ書きます。すべて同じバケットとリージョンにしてください。
- これは読むファイルを選ぶ設定で、アクセスの制限ではありません。だれが読めるかは、許可セットのポリシーかバケットポリシーで制限してください。
- 複数の URL を使う前に、すべてのブラウザの拡張機能を 0.4.1 以降に更新してください。以前の版はその Provider を読めず、`organization.json` に含まれているときはファイル全体を受け付けません。

### 設定ファイルのキー {#ini-keys}

手動設定の `[sso-session …]` に次のキーを書くと、Provider を設定できます。どれかを含む節を貼り付けると、**Provider** の一覧に接続待ちとして表示されます。

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| キー | 意味 |
| --- | --- |
| `sws_sources` | 読み取るもの。`identity-center`、`s3`、またはその両方をカンマで区切って書きます。省略すると、S3 の URL があれば両方、なければ `identity-center` だけを読みます |
| `sws_s3_url` | S3 の URL。許可セットのパターンごとに 1 つずつ並べることもできます |
| `sws_s3_region` | バケットのリージョン。`sso_region` と異なり、URL にも含まれないときだけ必要です |
| `sws_s3_account_id` | オブジェクトを読み取るロールのアカウント |
| `sws_s3_role_name` | 許可セットのパターン（カンマ区切り） |
| `sws_tags` | この Provider のすべてのプロファイルに付けるタグ |

### ポータルのセッション（既定） {#portal-session}

拡張機能は、ブラウザ上の AWS access portal のセッションをそのまま利用します。OIDC クライアントもトークンも持たず、認証情報も保持しません。ロールの認証情報は、使うたびに取得し直します。

- start URL には `https://ssoins-….portal.<region>.app.aws` のような app.aws 形式が必要です。`~/.aws/config` の `sso_start_url` または IAM Identity Center のコンソールで確認できます。`awsapps.com` 形式の start URL の場合は OIDC を使ってください。
- **Connect** を押すと、ポータルのホストへの許可を一度だけ求められます。
- 自分で始めた操作（Connect、ロールのクリック、**Fetch**）でポータルのセッションが見つからない場合は、access portal が小さなウィンドウで開きます。そこでサインインするとウィンドウは自動で閉じ、操作が続きます。
- タイマーによる更新でこのウィンドウが開くことはありません。
- ポータルのセッションの残り時間は、設定ページに表示されます。期限が近いときはポップアップにも表示されます。
- ポータル自身の API が想定どおりに応答しなくなった場合、設定ページに OIDC への一時的な切り替えが表示されます。どちらに切り替えるかは、常に自分で選べます。

外部の SAML ID プロバイダーを使う場合、app.aws のポータルは IdP に ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…` を送ります。IdP の SAML アプリケーションに `https://<region>.signin.aws.amazon.com/platform/saml/acs/…` しかないと、IdP での認証が済んだあとに AWS がサインインを拒否します。IdP 側に ACS URL を追加するか、`awsapps.com` の start URL と OIDC を使ってください。

### OIDC {#oidc}

1. 設定ページで **Connect** を押します。初回は、Chrome が S3 と IAM Identity Center のホスト、そしてサインインのリダイレクトを受け取る `http://127.0.0.1/*` の許可を求めます。許可してください。
2. AWS のサインイン画面が小さなウィンドウで開きます。サインインしてアクセスを許可してください。ウィンドウを閉じるとキャンセルされます。
3. 設定ページに結果が表示されたら、**Fetch** を押します。

拡張機能が保持するのは、クライアント登録と約 1 時間有効なアクセストークンだけで、どちらもセッションのメモリ上にのみ置かれます。リフレッシュトークンは保持しません。トークンが切れたら、次に自分で始めた操作で承認ウィンドウが開きます。IAM Identity Center または IdP のサインインが有効であればウィンドウは自動で閉じ、操作が続きます。タイマーによる更新でこのウィンドウが開くことはありません。

### トラブルシューティング

設定ページの**診断ログ**では、各リクエストのエンドポイント、ステータス、所要時間、および取得した設定が拒否された理由を確認できます。連鎖を拡張機能の外で試すには、[ソースコード](https://github.com/yacchi/session-workspace)の `scripts/probe-identity-center.ts` を使います。

## ローカルサービス

ローカルサービスの Provider の追加画面

自分のツール（たとえば `aws sso login` と小さなローカルサービス）が設定を管理しているときに使います。

1. **Provider** で**ローカルサービス**を選び、その URL を入力します。
2. **保存して接続**を押します。Chrome から `http://127.0.0.1/*` への許可を求められます。続けて **Fetch** を押します。

エンドポイントは次を満たす必要があります。

- 正確に `http://127.0.0.1:<port>/<path>` で、`GET` のみ、リダイレクトなし
- 設定内容を返す `200`、または変更がない場合の `304`
- UTF-8 で、Content-Type は `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini`、`application/json` のいずれか
- 任意で、リビジョンのヘッダー `x-arw-revision: <token>`

そのまま使える INI を返しても、スクリプトでプロファイルに変換できるデータを返しても構いません。

## S3 やローカルサービスに何を置くか {#what-to-publish}

### `~/.aws/config` と同じ INI

いちばん簡単なのは、AWS の共有 config ファイル（`~/.aws/config`）と同じ形式の INI を置くことです。設定ファイルに貼り付けられるものと同じ形式で、スクリプトは要りません。

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

`source_profile` には、設定ファイルなど別の取得元で定義したプロファイルも指定できます。すべての取得元は、まとめてスクリプトに渡されるためです。

- UTF-8 で、4 MiB までです。
- S3 では、オブジェクトの Content-Type が `text/plain`・`text/ini`・`text/x-ini`・`application/x-ini`・`application/json`・`application/octet-stream` / `binary/octet-stream`（種類を指定せずにアップロードしたときに S3 が付けるもの）のどれかなら読めます。例: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`
- ローカルサービスは `text/plain`・`text/ini`・`text/x-ini`・`application/x-ini`・`application/json` のどれかで返してください。こちらでは `application/octet-stream` は受け付けません。

### ほかの形式は、スクリプトで読む

INI として読めなかったものは、[スクリプト](https://yacchi.github.io/session-workspace/ja/customize.html#the-script)に渡されます。`parseSource(source)` を書いて、プロファイルを返してください。`source.text` に中身が入り、`source.kind` と `source.identity` で取得元が分かります（`s3` ならバケットとキー、`loopback` ならエンドポイント）。

たとえば次のような JSON なら、

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

スクリプトに次を足します。

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

自分の担当でないものには `null` を返します。保存する前に **保存せずに試す** で結果を確かめられます。

### ローカルサービスの最小の例

127.0.0.1 で HTTP を使ってファイルを返すものなら、何でも使えます。Python なら次のとおりです。

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

URL には `http://127.0.0.1:8080/config.txt` を指定します。ファイル名は `.txt` にしてください。Python は `.txt` を `text/plain` で返しますが、`.ini` は `application/octet-stream` で返すため、ローカルサービスでは使えません。

## AWS のプロジェクト（Builder ID）

AWS のプロジェクトの Provider の追加画面

Builder ID でサインインしているプロジェクトを、INI を書かずにプロファイルにします。

1. **Provider** で **AWS のプロジェクト（Builder ID）**を選びます。
2. **保存して接続**を押します。プロジェクトはすぐに一度取得されます。

- トークンは持ちません。ブラウザの AWS サインインで `https://signin.aws.amazon.com/sessions/v1/connected-accounts` を読みます。
- 各プロジェクトは、`aws_account_id`、`role_name`、`aws_account_name`、`sws_source = projects` を持つプロファイルとして取り込まれます。ほかのプロファイルは `source_profile` でそのうちの 1 つを参照できます。
- サインインしていない場合は、Provider に `https://settings.aws.com/projects` への**サインイン**リンクが表示され、ポップアップの状態行にもその旨が表示されます。最後に取得したプロジェクトは、次に取得が成功するまで残ります。
