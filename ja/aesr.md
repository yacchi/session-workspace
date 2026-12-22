# AWS Extend Switch Roles から移る

Session Workspace は、AWS Extend Switch Roles (AESR) 用に書いた設定をそのまま読みます。AESR の設定は AWS の共有 config ファイル（`~/.aws/config`）と同じ INI の形式で、Session Workspace はそちらも読めます。

1. AESR のオプションで、設定の全文をコピーします。
2. [Session Workspace をインストール](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)して、設定ページを開きます。
3. **設定ファイル**を開いて貼り付け、**設定を有効化**を押します。
4. **実際に使われる設定**を開いて、すべてのプロファイルが揃っていて開けることを確かめます。

AESR で使っていたキーは同じ意味のまま使えます。`aws_account_id`、`role_name`、`role_arn`、`source_profile`、`target_role_name`、`color`、`region`、`image`、`role_name_display` です。

## 違うところ

- 各プロファイルは AWS のマルチセッションのサインインで、それぞれ独立した Console セッションとして開くため、複数のアカウントを並べて開いたままにできます。**AWS Console のタブをアカウントごとにまとめる**を有効にすると、タブがアカウントごとのタブグループに分かれます。 本番環境と開発環境を並べて開き、タブグループとヘッダーの色で見分ける
- 同じアカウントの別のロールは、今のセッションと並べて、または入れ替えて開けます。どちらにするかはポップアップで選べます。 同じアカウントの別のロールを、今のセッションと並べて開く
- セッションの期限が切れると、そのページに**このロールで再開**ボタンが出て、押すと同じページに戻ります。 期限切れのページを、ボタンから再開する
- 貼り付けた INI のほかに、[IAM Identity Center、S3、ローカルのサービス、AWS projects](https://yacchi.github.io/session-workspace/ja/providers.html) からもプロファイルを取り込めます。
- タグとスクリプトでポップアップの一覧を整えられます。[一覧を整える](https://yacchi.github.io/session-workspace/ja/customize.html)を参照してください。
- 同期は任意です。設定は、Chrome の同期を有効にしない限りこの端末の中だけに置かれます。有効にするには**設定の同期**で切り替えます。

試している間は、両方の拡張機能を同時にインストールしておけます。
