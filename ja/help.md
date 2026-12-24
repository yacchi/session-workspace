# 困ったとき・よくある質問

困ったことは「困ったとき」から、疑問は「よくある質問」から探してください。各項目は最初に試すことを書き、詳しく書いたページへのリンクを付けています。

## 困ったとき {#troubleshooting}

### ポップアップや設定ページが動かない、読み込み中から進まない {#stays-on-loading}

拡張機能のバックグラウンドの処理が応答しなくなっています。拡張機能をオフにしてからオンに戻してください。設定は残ります。

**バージョン 0.3.4 からは、** この状態になるとポップアップと設定ページに **拡張機能を再起動** ボタンが出ます。まずこのボタンを押し、開き直してください。ボタンが出ないとき、押しても直らないときは、次の手順で直します。

1. `chrome://extensions` を開きます。
2. **Session Workspace for AWS** をオフにしてから、もう一度オンにします。
3. ポップアップか設定ページを開き直します。バージョン 0.3.2 からは、この状態になるとページ自身がそう伝えます（「拡張機能の本体が応答しません」）。

拡張機能を削除しないでください。削除すると設定も消えます。AWS へのサインインをやり直す必要がある場合もあります。それでも直らないときは Chrome を再起動してください。まだ直らなければ、[問題を報告するには](https://yacchi.github.io/session-workspace/ja/help.html#report-problem)の手順でお知らせください。

### ロールが開かない {#role-does-not-open}

AWS Console でマルチセッションが無効になっていることが原因の一つです。ポップアップには「AWS Console のマルチセッションが無効です。有効にするまでロールを切り替えられません。」と表示されます。

1. AWS Console の右上にあるアカウントメニューを開き、マルチセッションを有効にします。有効にしてもサインアウトされるセッションはありません。
2. ポップアップでもう一度ロールをクリックします。

別のメッセージが出た場合は、その内容に従って確認してください。「切り替え元のセッションが開いていません」は、ロールを切り替える元になるセッションのタブを開く必要があるという意味です。「切り替え元のセッションからはこのロールを引き受けられない」は、そのプロファイルの `source_profile` にこのロールを引き受ける権限がないという意味です。詳しくは[はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html#multi-session)を参照してください。

### セッションの期限が切れた {#session-expired}

セッションの期限が切れると、そのページには **このロールで再開** ボタンが出ます。拡張機能がセッションを自動で更新することはありません。

1. 期限が切れたページの **このロールで再開** を押すか、ポップアップでプロファイルをクリックします。
2. IAM Identity Center のサインインウィンドウが開いたら、そこで承認します。承認するとロールが再開します。

ボタンが出ない場合は、この機能がオフになっている可能性があります。[AWS Console への変更](https://yacchi.github.io/session-workspace/ja/settings.html#console)を参照してください。

### 一覧にロールがない、または古い {#roles-missing}

次の順に確認してください。

1. **タグの絞り込み。** ポップアップには、押されたタグのプロファイルだけが出ます。同じタグをもう一度押すと絞り込みが解除されます。**検索したときだけ出す** に設定されたタグのプロファイルは、検索するかそのタグを選ぶまで一覧に出ません。
2. **取り直す。** 設定ページの **Provider** で **すべて Fetch** を押すか、一つの Provider の **Fetch** を押します。ポップアップまたは設定ページを開いたとき、[Provider を取り直すまでの時間](https://yacchi.github.io/session-workspace/ja/settings.html#cache)が過ぎていれば、一覧は取り直されます。
3. **Provider のエラー。** ポップアップに「設定の取得に失敗」と出る場合、または Provider の **前回の Fetch** が失敗を示す場合は、設定ページの **診断** を開いて理由を確認してください。

タグの規則については[一覧のカスタマイズ](https://yacchi.github.io/session-workspace/ja/customize.html#tag-rules)を参照してください。

### IAM Identity Center や S3 から取得できない {#fetch-fails}

設定ページの **診断** を開いて読んでください。各リクエストと、取得した設定が受け付けられなかった理由が表示されます。

1. **ポータルのセッション** を使う場合、開始 URL は `https://ssoins-….portal.<region>.app.aws` の形式である必要があります。`awsapps.com` の開始 URL では **OIDC** を使います。
2. S3 のオブジェクトを読む場合、**バケットのリージョン** はバケットのあるリージョンにしてください。
3. S3 のオブジェクトを読む場合、許可セットのパターンは左から順に試され、割り当てられた許可セットのうち一つだけに一致する最初のパターンが使われます。どのパターンにも一致しないものは飛ばします。一つのパターンが複数の許可セットに一致する場合、またはどのパターンも一致しない場合は、取得に失敗します。

各設定の詳細は [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/ja/providers.html#identity-center) を参照してください。

### 設定が同期されない、または保存できない {#settings-not-synced}

- **保存が止まり、拡張機能の更新を求められる。** 別のデバイスが新しいバージョンの拡張機能で同期された設定を書き込んでいます。このデバイスの拡張機能を更新してください。更新すると同期は続きます。
- **一部の項目が同期されない。** Chrome 同期には 96 KB の上限があり、設定ファイルとスクリプトで共有されます。設定ページの **同期の使用量** で使用量を確認できます。入りきらない項目はこのブラウザだけに残ります。
- **まったく同期されない。** **設定の同期** で **Chrome sync** を選んでいるときだけ同期されます。[設定ページの同期](https://yacchi.github.io/session-workspace/ja/settings.html#sync)を参照してください。

### セッションの上限に達した {#session-limit}

AWS は、サインインに使ったセッションを含めて同時に開けるセッションを 5 つまでとしています。ポップアップにも「AWS Console のセッション数が上限の 5 つに達しています」と表示されます。

1. AWS Console で、どれかのセッションからサインアウトします。
2. もう一度ロールに切り替えます。

### リンクを開くとセッション選択ページが表示される {#session-chooser}

どのアカウント向けか分からない Console のリンクを開くと、AWS はセッション選択ページを表示します。ただし、開いているセッションが 1 つだけのときは、別のアカウント向けのリンクでも、選択ページを出さずにそのセッションで開きます。**この拡張機能は、その場合にも選択ページを表示します。** 意図しないアカウントで作業するのを防ぐためです。

- **一覧にあるセッションで開く。** そのセッションを選ぶと、元のページが開きます。
- **別のロールで開く。** ページ内の **ロールを選ぶ** を押し、ポップアップでロールを選びます。

開いているセッションが 1 つも無いときは、これまでどおり AWS のサインイン画面が表示されます。アカウントを指定したリンクは、そのアカウントのセッションが 1 つあれば確認なしで開きます。

AWS の元の動作に戻すには、設定ページで **アカウントの付いていないリンクを開くとき、セッションが1つでも選択画面を出す** をオフにします（[変更の一覧](https://yacchi.github.io/session-workspace/ja/settings.html#console)）。

### 問題を報告するには {#report-problem}

1. [問題を報告](https://yacchi.github.io/session-workspace/ja/report.html)を開き、起きたことを書きます。サインインも GitHub のアカウントも要りません。
2. 設定ページを開けるときは、**診断** へ進み、**状態の共有** の **コピー** を押して、報告ページに貼り付けます。
3. **送信** を押し、受付番号を控えます。[GitHub](https://github.com/yacchi/session-workspace/issues) で公開の Issue も立てるときは、レポートを添付せず、この番号を書いてください。

送った内容は公開されません。作者だけが受け取り、問題の調査にだけ使い、90日後に自動的に削除します。レポートの中のプロファイル、アカウント、ロール、利用者などの名前は、`profile-1` のような仮の名前に置き換えてあります。認証情報やトークンは含まれません。**0.3.2 までの版のレポートには、実際の名前が含まれます。** 報告ページでは受け付けないので、起きたことだけを送ってください。公開の Issue にも貼らないでください。詳しくは[プライバシー](https://yacchi.github.io/session-workspace/ja/privacy.html#problem-reports)を参照してください。

## よくある質問 {#faq}

### AESR とどう違うか、移れるか {#aesr}

Session Workspace は、AESR の設定をキーも含めてそのまま読めます。そのまま貼り付けて使えます。主な違いは、ロールごとに AWS Console のセッションを一つずつ、AWS のマルチセッションサインインで開くことです。試している間は両方を同時に入れても構いません。詳しくは [AESR から移る](https://yacchi.github.io/session-workspace/ja/aesr.html)を参照してください。

### `~/.aws/config` をそのまま使えるか {#aws-config}

使えます。設定ページの **設定ファイル** に貼り付け、**設定を有効化** を押してください。シングルサインオンのプロファイルは、IAM Identity Center の Provider を接続すると開けるようになります。`~/.aws/credentials` は貼り付けないでください。この拡張機能はアクセスキーを使いません。詳しくは[はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html)を参照してください。

### 同じアカウントのロールを複数開けるか {#same-account-roles}

開けます。同じアカウントのロールは、今使っているロールの隣に開くか、そのロールと入れ替えるかを選べます。ポップアップが都度尋ねます。設定ページで既定の動きを決めていれば、尋ねません。詳しくは[同じアカウントのロール](https://yacchi.github.io/session-workspace/ja/settings.html#same-account)を参照してください。

### 認証情報を保存するか、データはどこへ送られるか {#data}

ロールの認証情報や長期的なシークレットは保持しません。OIDC の方式では、約 1 時間有効なアクセストークンをセッションのメモリにだけ保持します。プロファイルや設定は、このデバイス上で Chrome が保存します。**設定の同期** で **Chrome sync** を選ぶと、設定ファイルとスクリプトは Google アカウントの Chrome 同期にも保存されます。データが送られるのは、AWS、設定した S3 バケットやローカルサービス、そしてお使いのマシンの `127.0.0.1` だけです。データが AI のサービスに届くのは、**メッセージをコピー** を押して自分で貼り付けるとき、または **AI エージェントに頼む** を実行するときだけです。詳しくは[プライバシー](https://yacchi.github.io/session-workspace/ja/privacy.html)を参照してください。

### どんな権限が必要で、なぜか {#permissions}

権限と、それぞれを何に使うかは [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) にまとめてあります。拡張機能が Chrome にホストへのアクセスを求めるのは、そのホストを使う Provider を保存または接続するときだけです。

### Edge、Brave、Firefox で動くか {#browsers}

この拡張機能は Chrome 127 以降向けに公開されています。このサイトは他のブラウザでの動作を保証していないので、Chrome を使ってください。

### セッションは自動で更新されるか {#renew}

いいえ。自動更新は 0.3.0 で取り除かれました。拡張機能が、頼んでいない AWS のセッションを新たに開くことはありません。セッションの期限が切れたら **このロールで再開** を押してください。[AWS Console への変更](https://yacchi.github.io/session-workspace/ja/settings.html#console)を参照してください。

### チームで設定を共有できるか {#team}

できます。方法は二つあります。チームは、IAM Identity Center の Provider を通して S3 の INI ファイルを一つ読めます。詳しくは [S3 やローカルサービスに置くもの](https://yacchi.github.io/session-workspace/ja/providers.html#what-to-publish)を参照してください。管理者は組織向けの設定を公開することもできます。その設定には、メンバーが変更できない項目を含められます。詳しくは[組織で使う](https://yacchi.github.io/session-workspace/ja/admin.html)を参照してください。

### 無料か、ソースコードは公開されているか {#free}

無料です。ソースコードは MIT ライセンスで公開されています。ソースコードは [GitHub](https://github.com/yacchi/session-workspace) にあります。

### 別の PC へ移す、設定をバックアップするには {#backup}

設定ページの **設定の同期** で **Chrome sync** を選んでください。設定ファイルとスクリプトが、ほかのデバイスに届きます。同期を使わない場合は、**設定ファイル** と **スクリプト** の文面を、自分で保存したファイルにコピーしてください。詳しくは[設定ページの同期](https://yacchi.github.io/session-workspace/ja/settings.html#sync)を参照してください。

### 状況別のおすすめの設定 {#recommended-setup}

あなたの状況を表から探してください。リンク先に手順があります。

| 状況 | 使うもの | 詳しく |
| --- | --- | --- |
| AESR から移る | AESR の設定をそのまま貼り付ける | [AESR から移る](https://yacchi.github.io/session-workspace/ja/aesr.html) |
| `~/.aws/config` がある | **設定ファイル** に貼り付ける | [はじめに](https://yacchi.github.io/session-workspace/ja/getting-started.html) |
| 会社で IAM Identity Center を使っている | IAM Identity Center の Provider | [Provider: IAM Identity Center](https://yacchi.github.io/session-workspace/ja/providers.html#identity-center) |
| チームで一つの設定を S3 から共有する | S3 に置いた INI ファイルを、IAM Identity Center の Provider で読む | [S3 やローカルサービスに置くもの](https://yacchi.github.io/session-workspace/ja/providers.html#what-to-publish) |
| 管理者が組織全体に配る | S3 に置いた `organization.json`。設定のコード、Chrome のポリシー、または設定ファイルで届ける | [組織で使う](https://yacchi.github.io/session-workspace/ja/admin.html) |
| 自分のツールがプロファイルを作る | `127.0.0.1` のネイティブのローカルサービス | [Provider](https://yacchi.github.io/session-workspace/ja/providers.html#native-local-service) |
| ロールが多く、絞り込みたい | タグとスクリプト | [一覧のカスタマイズ](https://yacchi.github.io/session-workspace/ja/customize.html) |
