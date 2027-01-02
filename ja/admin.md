# 管理者向け: 組織の設定

組織は、全員に同じ初期設定（設定・タグの規則・Provider・スクリプト）を配れます。一部は変更できない（fixed）ようにもできます。設定は、ある AWS アカウントの S3 バケットに置く 1 つの JSON ファイル `organization.json` です。メンバーには、その場所だけを伝えます。

## しくみ

1. **入口。** 拡張機能に場所を伝える 4 つの値は、IAM Identity Center の開始 URL とそのリージョン、バケットを持つアカウント、メンバーが使う許可セットの名前（カンマ区切り。`*` は任意の文字列に一致。8 個まで）です。[設定リンク](https://yacchi.github.io/session-workspace/ja/setup-link.html)、Chrome の管理ポリシー、AWS の設定ファイルの行のどれかで配ります。
2. **バケット。** 拡張機能は、そのアカウントのバケット `session-workspace-<アカウント ID>-<リージョン>-an` から `organization.json` を読みます。メンバー自身の許可セットで IAM Identity Center にサインインして読み、バケットがそのアカウントのものであることを確かめます。
3. **文書。** `organization.json` には、設定・タグの規則・Provider・スクリプトを書きます。設定は 1 つずつ、`recommended`（メンバーが変えてよい）か `fixed`（変えられない）を選びます。スクリプトだけは自動で反映されず、メンバーが各自スクリプトエディターで採用するまで動きません。
4. **確認は 1 回。** バケットから読んだ文書を初めて反映する前に、メンバーに確認を 1 回取ります。文書そのものを Chrome の管理ポリシー（`organizationDocument`）で届けた場合は、確認なしで反映します。

## 値を作る

[設定リンクを作る](https://yacchi.github.io/session-workspace/ja/setup-link.html)のページに値を入れると、設定リンク、管理ポリシーの JSON、設定ファイルの行、`organization.json` の雛形が出ます。計算はすべてブラウザの中で行います。

## 1. バケットを作る

バケットは「アカウントリージョナルの名前空間」に作ります。名前がそのアカウントのものとして予約されます。`us-east-1` では `--create-bucket-configuration` を省きます。ブロックパブリックアクセスは有効のままにします。

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

メンバーは許可セットを通じてファイルを読みます。許可セット（のインラインポリシー）には、この文書の読み取りだけを許可します。

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::session-workspace-210987654321-ap-northeast-1-an/organization.json"
        }
    ]
}
```

すでにあるバケットを使うときは、[設定リンク](https://yacchi.github.io/session-workspace/ja/setup-link.html)に設定ファイルの S3 の URL を指定します。メンバーの許可セットには、そのオブジェクトの `s3:GetObject` を許可してください。管理ポリシーと AWS の設定ファイルでは、既定のバケットだけが使えます。

## 2. organization.json を書く

ファイルは、バケットの最上位に、この名前のままアップロードします。recommended と fixed を 1 つずつ入れた小さな例です。

```json
{
    "version": 1,
    "settings": {
        "sameAccountEntry": {
            "strength": "recommended",
            "value": "ask"
        },
        "providerCacheMaxAgeMinutes": {
            "strength": "fixed",
            "value": 30
        }
    }
}
```

組織の設定を反映すると、組織の Provider もそのまま接続されます。Provider の `awsDeployment` の `method` は省略でき、省略すると `portal-session`（ポータルのセッション）になります。OIDC を使う Provider だけ `"method": "oidc"` と書きます。

```json
{
    "id": "org-data",
    "strength": "fixed",
    "kind": "s3",
    "name": "Organization",
    "sources": ["s3"],
    "region": "ap-northeast-1",
    "bucket": "session-workspace-210987654321-ap-northeast-1-an",
    "key": "profiles.ini",
    "awsDeployment": {
        "kind": "identity-center",
        "startUrl": "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        "oidcRegion": "ap-northeast-1"
    },
    "fetchIdentity": null
}
```

これは `organization.json` の `providers` の要素です。Provider・タグの規則・スクリプトも同じファイルに書きます。[Provider](https://yacchi.github.io/session-workspace/ja/providers.html)と[一覧を整える](https://yacchi.github.io/session-workspace/ja/customize.html)を参照してください。`policy` の鍵は書かないでください。予約されていて、知らない鍵があると、拡張機能の更新を求める表示になります。

## 3. メンバーに入口を渡す

どれか 1 つを選びます。どれも同じ場所につながります。

### 設定リンク

[設定リンクを作る](https://yacchi.github.io/session-workspace/ja/setup-link.html)のページで作ったリンクを送ります。メンバーはリンクを開いて承認します。リンクを開けないときは、拡張機能の **オプション → 組織** に貼り付けます。全員に同じリンクで使えます。

### AWS の設定ファイル

`~/.aws/config` に、次のようなセクションを足します。`sws_s3_url`・`sws_s3_region`・`sws_s3_profile` は書きません。その IAM Identity Center の Provider に接続すると、組織の設定を反映するボタンが出ます。

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Chrome の管理ポリシー

管理ポリシーは、メンバーが外せません。拡張機能は、ポリシーの鍵 `organizationLocation`（設定リンクと同じ 4 つの値のオブジェクト）を読みます。文書そのものを JSON の文字列で渡す `organizationDocument` も使えます。拡張機能の ID は `ebjgfmbkkbcpofhpjhhonahibpplednf` です。

#### Google 管理コンソール

**デバイス → Chrome → アプリと拡張機能**で拡張機能を選び、**拡張機能のポリシー**に次を貼り付けます。

```json
{
    "organizationLocation": {
        "Value": {
            "sso_start_url": "https://d-1234567890.awsapps.com/start",
            "sso_region": "ap-northeast-1",
            "sso_account_id": "210987654321",
            "sso_role_name": "SessionWorkspaceReader"
        }
    }
}
```

#### Windows と Intune

拡張機能の `3rdparty` ポリシーのパスに値を書きます。`.reg` ファイル、グループポリシーの基本設定、Intune の PowerShell スクリプトなど、レジストリに書ける方法ならどれでもかまいません。

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

MDM で構成プロファイルを配ります。ペイロードの種類は、拡張機能の管理設定のドメインです。

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadType</key>
    <string>Configuration</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadIdentifier</key>
    <string>com.example.session-workspace</string>
    <key>PayloadUUID</key>
    <string>00000000-0000-0000-0000-000000000001</string>
    <key>PayloadDisplayName</key>
    <string>Session Workspace for AWS</string>
    <key>PayloadContent</key>
    <array>
        <dict>
            <key>PayloadType</key>
            <string>com.google.Chrome.extensions.ebjgfmbkkbcpofhpjhhonahibpplednf</string>
            <key>PayloadVersion</key>
            <integer>1</integer>
            <key>PayloadIdentifier</key>
            <string>com.example.session-workspace.chrome</string>
            <key>PayloadUUID</key>
            <string>00000000-0000-0000-0000-000000000002</string>
            <key>organizationLocation</key>
            <dict>
                <key>sso_start_url</key>
                <string>https://d-1234567890.awsapps.com/start</string>
                <key>sso_region</key>
                <string>ap-northeast-1</string>
                <key>sso_account_id</key>
                <string>210987654321</string>
                <key>sso_role_name</key>
                <string>SessionWorkspaceReader</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

識別子と UUID は自分のものに置き換えてください。

## メンバーから見えるもの {#member-view}

入口がどれでも、メンバーは IAM Identity Center にサインインし、拡張機能が文書を読みます。最初は値の一覧が出るので、メンバーは 1 回の確認で反映します。以後、**Fixed** の値は変えられず、**Recommended** の値は変えられます。入口を管理ポリシーで配ると、メンバーは何も入力せず、入口を外すこともできません。許可セットがパターンに合わない場合や文書が見つからない場合は、設定ページの「組織」の欄にそう表示されます。

上のアカウント ID・開始 URL・許可セットの名前は、例として置いた値です。

### 「組織の設定を作る」ページとのやり取り {#editor-screens}

[組織の設定を作る](https://yacchi.github.io/session-workspace/ja/organization.html)のページは、バージョン 0.7.0 以降の拡張機能に、次の 2 つを頼めます。どちらも拡張機能の画面が開き、あなたの設定は変わりません。

- **設定をページに渡す。**ページに渡す内容を先にすべて表示し、ボタンを押したときだけ渡します。スクリプト、自分で書いた設定ファイル、ロールの一覧、サインインの情報は渡しません。ページは受け取った内容をブラウザの中だけで使い、送信も保存もしません。
- **下書きのプレビュー。**作りかけの設定で、自分のロールの色や表示がどう変わるかを示します。ロールの一覧はページに渡しません。
