# Session Workspace for AWS

AWS Console のロール切り替えを行い、複数の Console セッションを同時に開いておける Chrome 拡張機能です。

**AWS Console のマルチセッション専用です。**ロールごとに、AWS のマルチセッションのサインインで独立したセッションを開くため、AWS Console でマルチセッションを有効にしておく必要があります。無効のままではロールを切り替えられず、この拡張機能を使う意味がありません。[はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html#multi-session)を参照してください。

[Chrome に追加](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html)

利用可能なロール一覧を表示するポップアップ

## 概要

- IAM Identity Center、S3 オブジェクト、127.0.0.1 上のローカルサービス、Builder ID の AWS プロジェクト、または貼り付けた設定からプロファイルを取り込めます。AWS の共有 config ファイル（`~/.aws/config`）も、AESR の設定も、そのまま貼り付けられます。
- AWS マルチセッションサインインを使ってプロファイルごとに独立した AWS Console セッションを開くため、本番環境と開発環境を同時に開いたまま作業できます。Console のヘッダーにはプロファイルの色が付き、**AWS Console のタブをアカウントごとにまとめる**を有効にすると、タブがアカウントごとのタブグループに分かれます。 本番環境と開発環境を並べて開き、タブグループとヘッダーの色で見分ける
- 同じアカウントの別のロールも、今のセッションと並べて、または入れ替えて開けます。どちらにするかはポップアップで選べます。 同じアカウントの別のロールを、今のセッションと並べて開く
- セッションの期限が切れると、そのページに**このロールで再開**ボタンが出ます。押すと、新しいセッションで同じページに戻ります。押すまで拡張機能は何もしません。 期限切れのページを、ボタンから再開する
- AWS のセッション選択ページでは、各セッションの先頭にプロファイル名を表示します。AWS はアカウント番号とロール名でしか並べないので、どのセッションかを名前で見分けられます。 セッション選択ページの各カードに表示されたプロファイル名
- `source_profile` によるロールチェーンを自動でたどります。
- タグや検索、短いスクリプトを使って、ポップアップに表示する項目や名前・色を調整できます。
- AI エージェントに設定やスクリプトの下書きを作成してもらうこともできます。変更は採用するまで反映されません。

タグと検索で絞る

## ドキュメント

- [はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html): インストールから最初のロールを開くまで
- [Provider](https://yacchi.github.io/session-workspace/ja/providers.html): IAM Identity Center・S3・ローカルサービス・AWS プロジェクトからプロファイルを読み込む
- [一覧のカスタマイズ](https://yacchi.github.io/session-workspace/ja/customize.html): タグ、スクリプト、ポップアップのコントロール
- [AI エージェントで設定する](https://yacchi.github.io/session-workspace/ja/ai.html)
- [困ったとき・よくある質問](https://yacchi.github.io/session-workspace/ja/help.html): 動かなくなったときの対処と、よくある質問
- [AESR から移る](https://yacchi.github.io/session-workspace/ja/aesr.html)
- [プライバシー](https://yacchi.github.io/session-workspace/ja/privacy.html)

## プライバシー

この拡張機能は独自のサーバーを持たず、作者や分析サービス、広告向けにデータを送信することはありません。通信先は AWS、設定した S3 バケットやローカルサービス、127.0.0.1 のみです。ロールの認証情報や長期的なシークレットは保持しません。詳しくは[プライバシーポリシー](https://yacchi.github.io/session-workspace/ja/privacy.html)を、ソースコードは [GitHub](https://github.com/yacchi/session-workspace) を参照してください。
