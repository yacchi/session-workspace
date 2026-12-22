# プライバシーポリシー

Session Workspace for AWS は独自のサーバーを持たず、作者向けのデータ収集や、分析・広告への送信も行いません。リモートのコードも実行しません。実行するスクリプトは、拡張機能に同梱されたもの、設定ページで自分で書いたもの、自分で動かした AI エージェントが提案して設定ページで採用したもののいずれかです。スクリプトは、どこにも接続できないサンドボックスのページで動きます。

## 扱うもの

これらはすべて、拡張機能の機能を提供するためだけに使います。

- ロールの切り替え、セッションの一覧表示、サインインのために、ブラウザの AWS Console とアクセスポータルのセッションを使います。Cookie は読みません。OIDC の方式では、約 1 時間有効なアクセストークンを、セッションのメモリにだけ保持します。ロールの認証情報や長期間有効なシークレットは保持しません。
- コンテンツスクリプトが、AWS Console とサインインのページに表示されるアカウント、ロール、セッションの一覧を読みます。`tabs` 権限は、AWS Console のタブを見つけ、そこにセッションを開くために使います。
- プロファイル、Provider、スクリプト、タグ、設定は、この端末の Chrome に保存されます。同期を有効にすると、設定ファイルとスクリプトだけが、お使いの Google アカウントに属する Chrome の同期に保存されます。サインイン状態、セッション、診断ログは同期されません。
- データの送信先は、AWS、設定した S3 バケットやローカルのサービス、そしてお使いのマシンの 127.0.0.1 だけです。正確なホストは [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) に一覧があります。
- データが AI のサービスに届くのは、**メッセージをコピー**を使って自分で貼り付けるとき、または自分で選んだエージェントで **AI エージェントに頼む**を実行するときだけです。[送られるもの](https://yacchi.github.io/session-workspace/ja/ai.html#what-is-sent)を参照してください。

Chrome の API から受け取った情報の使用と転送は、Limited Use の要件を含む [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/) に従います。データが販売されたり、広告や信用力の判断に使われたり、人に読まれたりすることはありません。

## データの削除

拡張機能をアンインストールしてください。同期を有効にしたデータは、Google アカウントで Chrome の同期データを消去することでも削除できます。

## お問い合わせ

質問は [GitHub Issues](https://github.com/yacchi/session-workspace/issues) へお寄せください。セキュリティ上の問題は、[非公開の脆弱性報告](https://github.com/yacchi/session-workspace/security/advisories/new)から報告してください。
