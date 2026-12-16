import type { ProvidersCopy } from "../en/providers";

export const providersCopyJa: ProvidersCopy = {
  select: "操作する Provider",
  selectHelp: "Connect・Fetch・Disconnect の対象になる Provider を選びます。",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "ローカルサービス",
    project: "AWS のプロジェクト（Builder ID）",
  },
  projectProviderName: "AWS のプロジェクト",
  sourceKindNames: {
    "identity-center": "Identity Center API（アカウントとロールの一覧）",
    s3: "S3 オブジェクト",
    loopback: "ローカルサービス",
    project: "プロジェクトの一覧",
  },
  sourceKindHelp: {
    "identity-center":
      "この接続が認証している IAM Identity Center から、割り当て済みのアカウントとロールを読み取ります。この Source 固有の設定はありません。",
    s3: "S3 上の設定オブジェクトを 1 件読み取ります。読み取る位置はこの下で指定します。",
  },
  authStateNames: {
    connected: "接続済み",
    unreachable: "到達不可",
    expired: "期限切れ",
    "not-connected": "未接続",
  },
  providersIntro:
    "設定を取得する Provider を一覧で管理します。有効な Provider はそれぞれ 1 件の Source としてスクリプトに渡されます。手動設定は Provider ではなく、メニューの独立した項目です。",
  providersEmpty: "Provider はまだありません。",
  providersUnreadable:
    "Provider の一覧を読み込めませんでした。設定は消えていません。",
  providersNone: "Provider が設定されていません。",
  providerAdd: "Provider を追加",
  providerRemove: "削除",
  providerRemoveTitle: "Provider の削除",
  providerRemoveConfirm: (name: string) =>
    `Provider「${name}」を削除します。この Provider の認証状態と取得済みデータも削除されます。よろしいですか?`,
  rowDetails: "詳細",
  rowEnable: "有効にする",
  rowRunning: "実行中",
  rowSignIn: "サインイン",
  listStatusScope: "Provider 一覧:",
  refreshAll: "すべて Fetch",
  refreshAllHelp:
    "有効な Provider すべてから取得し直し、スクリプトをもう一度実行します。Provider ごとの結果はそれぞれの行に表示します。",
  refreshRunning: "Fetch しています…",
  refreshSkipped: "無効のため対象外です。",
  refreshNone:
    "有効な Provider がありません。先にどれか 1 件を有効にしてください。",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `有効な Provider ${attempted} 件のうち ${result.ok} 件を取得しました。`,
    ];
    if (result.failed > 0)
      parts.push(`${result.failed} 件が失敗しました（結果は各行に表示）。`);
    if (result.skipped > 0)
      parts.push(`無効な Provider ${result.skipped} 件は対象外です。`);
    return parts.join("");
  },
  detailsEdit: "設定を編集",
  detailsClose: "閉じる",
  discardTitle: "編集の破棄",
  discardMessage: "保存していない変更があります。破棄して詳細に戻りますか?",
  discardKeep: "編集を続ける",
  discardConfirm: "変更を破棄",
  providerTooLarge:
    "Provider の一覧が同期できる上限を超えます。名前・S3 キー・start URL を短くするか、不要な Provider を削除してください。",
  columnName: "名前",
  columnKind: "種別",
  columnTarget: "取得先",
  portal: "ポータル",
  columnAuth: "認証",
  columnSources: "データソース",
  providerSources: "データソース",
  providerSourcesHelp:
    "この接続から取得するものを選びます。両方を選ぶと、スクリプトにはこの Provider から 2 件の Source が渡されます。",
  providerSourcesRequired:
    "データソースを 1 つ以上選んでください。1 つも選ばないと、この Provider は何も取得しません。",
  providerSourcesNone: "なし",
  editorAddTitle: "Provider の追加",
  detailsTitle: "Provider の詳細",
  detailsSettingsTitle: "設定",
  providerName: "名前",
  providerNameHelp:
    "一覧に表示される名前です。名前を変えても認証状態や取得済みデータは失われません。",
  providerKind: "種別",
  providerKindHelp:
    "S3 は IAM Identity Center で認証します。ローカルサービスは 127.0.0.1 の HTTP エンドポイントです。",
  projectKindHelp:
    "このブラウザがサインインしている AWS のプロジェクト（Builder ID）の一覧を読みます。トークンは持ちません。ブラウザに 1 つだけ追加でき、名前は「AWS のプロジェクト」に決まっています。保存するとすぐに 1 回取得します。",
  providerEnabled: "有効にする",
  providerEnabledHelp:
    "無効にすると設定は残したまま、Fetch もスクリプトへの受け渡しも行いません。",
  cancel: "キャンセル",
  stateDisabled: "無効",
  stateSignedOut: "サインインしていません",
  stateNotFetched: "まだ取得していません",
  uri: "S3 URI (s3://bucket/key)",
  uriHelp:
    "設定ファイルの正確な位置を s3://<バケット>/<キー> か https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形で指定します。保存すると、そのバケットのリージョン付きのホストへの権限だけを求めます。",
  s3Region: "バケットのリージョン",
  s3RegionHelp:
    "バケットがあるリージョン。初期値は sso-session の sso_region です。https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形で S3 の位置を入れたときは、その URL のリージョンを使います。",
  bucketRegionElsewhere: (region: string) =>
    `バケットは ${region} にあります。リージョンを直して保存してください。`,
  bucketRegionUnverified:
    "バケットのリージョンを確かめられませんでした。バケット名とリージョンを確かめて、もう一度保存してください。",
  startUrl: "IAM Identity Center start URL",
  startUrlHelp: "例: https://example.awsapps.com/start",
  oidcRegion: "OIDC リージョン",
  oidcRegionHelp:
    "IAM Identity Center インスタンスのリージョン。例: ap-northeast-1",
  accountId: "AWS アカウント ID (12 桁)",
  accountIdHelp: "設定ファイルを読むロールが存在するアカウントです。",
  roleName: "ロール名",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `${startUrl}（${region}）に接続します。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `手動設定の [sso-session ${sessionName}] です。${startUrl}（${region}）に接続します。この値は手動設定側で変えてください。`,
  identityCenterSessionHelp:
    "手動設定にある [sso-session …] から選びます。IAM Identity Center が追加済みの sso-session は出ません。",
  identityCenterMethod: "接続の方式",
  identityCenterMethodHelp:
    "ポータルのセッションは、ブラウザでサインインしている AWS access portal のセッションを借ります。拡張機能はトークンを持ちません。OIDC もブラウザの IAM Identity Center のサインインを借ります。保持するのはクライアント登録と 1 時間のアクセストークンだけで、refresh token は持ちません。トークンが切れたあとの次の操作で承認ウィンドウが再び開き、そのサインインが続いている間は自動で閉じます。ポータルの API が使えなくなったときは、一時的に OIDC に切り替えて使えます。",
  identityCenterMethodPortal: "ポータルのセッション（既定）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "この start URL は awsapps.com の形なので、使えるのは OIDC だけです。ポータルのセッションを使うには、手動設定の sso_start_url を app.aws の形（https://ssoins-….portal.<リージョン>.app.aws）にしてください。その URL は ~/.aws/config の sso_start_url か、IAM Identity Center のコンソールの設定で確かめられます。",
  identityCenterPortalUnavailable:
    "ポータルのセッションは、app.aws の形の start URL（https://ssoins-….portal.<リージョン>.app.aws）で使えます。",
  portalAwaitingSignIn:
    "AWS access portal を別の窓で開きました。サインインが済むと窓は自動で閉じ、操作が続きます。",
  portalSessionRemaining: "ポータルのセッションの残り",
  portalBroken:
    "AWS access portal の API が想定と違う応答を返しました。AWS 側の変更で使えなくなった可能性があります。一時的に OIDC の方式へ切り替えられます。",
  portalSwitchToOidc: "一時的に OIDC に切り替える",
  portalSwitchedToOidc:
    "OIDC の方式に切り替えました。Connect でサインインしてください。ポータルのセッションへ戻すときは、詳細の編集で「接続の方式」を選び直してください。",
  identityCenterNoSession:
    "追加できる sso-session がありません。手動設定に [sso-session …] を書いてから有効化してください。",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `以前の設定で、アカウント ${accountId} のロール ${roleName} を直接指しています。profile を選ぶと置き換わります。`,
  providersRefreshed: (updated: string) =>
    `手動設定に合わせて Provider を ${updated} 件更新しました。`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned} 件の出どころの sso-session が手動設定にありません。設定は消していないので、書き戻すか Provider を削除してください。`,
  fetchProfile: "取得に使う profile",
  fetchProfileHelp:
    "手動設定の [profile …] の名前。許可セットではないロールも、その profile が書いている連鎖をたどって使えます。S3 を読むときは必須です。以前の版でアカウントとロールを設定した Provider は、空のままならそれを使います。",
  roleNameHelp:
    "IAM Identity Center の許可セット名（S3 の読み取り権限が必要です）。",
  signedInAs: "サインイン中",
  keyVariables: "S3 キーの変数",
  keyVariablesHelp:
    "S3 の住所のキーに書けます（例: users/{sso_user_name}/roles.ini）。取得のたびに、この接続の値で埋められます。",
  resolvedKey: "読む S3 のキー",
  resolvedKeyUnavailable:
    "まだ埋められません。接続するか、キーの変数を確かめてください。",
  copyAsIni: "Copy as INI",
  copyAllAsIni: "Copy all as INI",
  iniCopied:
    "INI としてコピーしました。手動設定に貼り付けて有効化してください。手動設定で Connect または Import を押すまで、何も反映されません。",
  iniCopyFailed: "クリップボードに書き込めませんでした。",
  iniNothingToCopy: "ここには INI として書けるものがありません。",
  iniPasteCaution:
    "このテキストは、この拡張機能の手動設定に貼り付けるためのものです。~/.aws/config では、AWS Extend Switch Roles や AWS SDK for Java などの一部のツールや SDK が [sws-…] セクションを Profile として扱ったり、警告やエラーにしたりします。",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: INI として書けるのは IAM Identity Center の Provider だけなので、除外しました。`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: その S3 オブジェクトは profile ではなくアカウントとロールとして読まれるため、sws_s3_profile は書きません。貼り付ける前に [sso-session ${session}] へ追加してください。`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: 接続の方式は書きません。[sso-session ${session}] から追加された Provider は、既定の方式で始まります。`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: [sso-session ${session}] から追加された Provider は、IAM Identity Center API も読みます。`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: [sso-session ${session}] として書くため、そこから追加された Provider の名前は ${session} になります。`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} これを直すまで、その Provider は S3 を読みません。`,
  iniS3ProblemNames: {
    "key-unknown": "拡張機能が知らない sws_s3_ のキーがあります。",
    "url-invalid": "sws_s3_url が S3 の住所（s3://bucket/key）ではありません。",
    "region-invalid":
      "S3 のリージョンが、拡張機能で読めるリージョンではありません。",
    "profile-missing": "sws_s3_profile がありません。",
    "profile-unresolved":
      "sws_s3_profile が、許可セットに届く profile を指していません。",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url の ${token} は、使える変数（{sso_user_name}・{sso_email}・{sso_attr:<キー>}）ではありません。`,
  iniS3Declared: (session: string) =>
    `手動設定の [sso-session ${session}] で設定されています。変更するには手動設定で行ってください。`,
  pendingState: "接続待ち",
  pendingFromManual: (session: string) =>
    `手動設定の [sso-session ${session}] から。`,
  pendingHelp:
    "Connect を押すと、IAM Identity Center と S3 バケットへのアクセスを求めたあと、サインインします。許可するまで、何も保存・取得されません。",
  settingsImportTitle: "手動設定のタグ規則と設定",
  settingsImportIntro:
    "手動設定に、あなたの設定と異なるタグ規則または設定があります。Import するまで、何も変わりません。",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} から ${after} へ`,
  settingsImportNone: "未設定",
  settingsImportAction: "Import",
  settingsImportProblem: (where: string) =>
    `${where} は取り込みません。拡張機能がこの名前または値を知らないためです。`,
  sessionRemaining: "セッションの残り",
  lastFetch: "最後の Fetch",
  lastFetchNever: "まだ Fetch していません。",
  lastFetchOk: (when: string) => `${when} に成功しました。`,
  lastFetchFailed: (when: string, code: string) =>
    `${when} に失敗しました (${code})。`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `${when} に失敗しました。${reason} (${code})。`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "サーバーがエラーの状態を返しました。S3 なら、そのバケットとキーにオブジェクトがあるか確かめてください",
    ACCESS_DENIED:
      "アクセスが拒否されました。ロールがオブジェクトを読めるか（s3:GetObject）確かめてください。s3:ListBucket が無いと、オブジェクトが無いときも S3 はこう答えます",
    CONTENT_TYPE_REJECTED:
      "Content-Type がテキストとして読む種類（text/plain など）ではありません",
    CONTENT_LENGTH_REJECTED:
      "本文が大きすぎるか、圧縮されているか、宣言された長さと違います",
    UTF8_REJECTED: "本文が UTF-8 のテキストではありません",
  },
  lastFetchLastSuccess: (when: string) => `最後に成功したのは ${when} です。`,
  lastFetchLocal: "この記録はこのブラウザのものです（同期しません）。",
  loopback: "ローカルサービス URL",
  loopbackHelp: "例: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace の設定",
  optionsIntro:
    "Provider、手動設定、診断ログをここで管理します。ポップアップには接続状態と操作だけを表示します。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "手動設定",
  manualFieldLabel: "INI",
  sectionScript: "スクリプト",
  sectionAssistant: "AI と設定する",
  sectionEffective: "実際に使われる設定",
  sectionTags: "タグ",
  tagsIntro:
    "タグごとの設定です。規則は上から順に読まれ、profileが持つタグに当たる規則のうち一覧の上のものが、色と並び順の重み（sws_priority）を決めます。profile自身の color と sws_priority は、どの規則よりも優先されます。",
  tagRulesTitle: "規則",
  tagRulesEmpty:
    "規則はまだありません。下の一覧からタグを選ぶか、タグ名を入れて追加します。",
  tagRuleListed: "一覧への出し方",
  tagListingNames: {
    always: "いつも一覧に出す",
    search: "検索したときだけ出す",
  },
  tagRuleListedSearchHint:
    "検索するか、ポップアップでこのタグを選ぶまで、このタグを持つprofileは一覧に出ません。",
  tagRuleColor: "色",
  tagRuleNoColor: "色を付けない",
  tagRulePriority: "並び順の重み（sws_priority）",
  tagRulePriorityHelp: "空欄なら重みを付けません。",
  tagRulePriorityInvalid: (limit: number) =>
    `整数で入力します（-${limit} から ${limit} まで）。`,
  tagRuleMoveUp: "上へ",
  tagRuleMoveUpFor: (tag: string) => `${tag} の規則を上へ移す`,
  tagRuleMoveDown: "下へ",
  tagRuleMoveDownFor: (tag: string) => `${tag} の規則を下へ移す`,
  tagRuleDelete: "削除",
  tagRuleDeleteFor: (tag: string) => `${tag} の規則を削除`,
  tagAddLabel: "タグ名",
  tagAddHelp:
    "小文字の英数字と . _ - で、32 文字まで。追加した規則は「いつも一覧に出す」から始まります。",
  tagAddButton: "規則を追加",
  tagAddInvalid: "タグ名は小文字の英数字と . _ - で、32 文字までです。",
  tagAddDuplicate: (tag: string) => `${tag} の規則はすでにあります。`,
  tagAddFull: (limit: number) => `規則は ${limit} 件までです。`,
  tagsInConfigTitle: "構成に現れているタグ",
  tagsInConfigHelp:
    "実際に使われる設定のprofileが持つタグと、そのタグを持つprofileの数です。規則のないタグにも規則を書けます。",
  tagsInConfigEmpty:
    "構成にタグはまだありません。profileの sws_tags に書くと、ここに現れます。",
  tagCount: (count: number) => `${count} 件のプロファイル`,
  tagHasRule: "規則あり",
  tagAddRuleFor: (tag: string) => `${tag} に規則を追加`,
  optionsMenu: "設定の項目",
  optionsProposalMark: "提案があります",
  sectionAppearance: "一般",
  appearanceTitle: "表示設定",
  appearanceIntro: "この設定ページとポップアップの見え方です。",
  sectionSession: "セッション",
  sessionIntro:
    "ロールを切り替えたとき、セッションをどう作り、どう保つかの設定です。",
  sectionConsole: "AWS Console",
  stateReportTitle: "状態の共有",
  stateReportIntro:
    "不具合を報告するときに、この内容をそのまま貼ってください。profile 名・アカウント番号・ロール名がそのまま入っています。認証情報とトークンは入りません。",
  stateReportCopy: "コピー",
  stateReportRefresh: "取り直す",
  stateReportSave: "ファイルに保存",
  stateReportSaved: (name: string) => `ダウンロードに ${name} を保存しました。`,
  stateReportSavedNameCopied: (name: string) =>
    `ダウンロードに ${name} を保存しました。名前はクリップボードに入れています。`,
  stateReportCopied: "コピーしました。",
  stateReportCopyFailed:
    "クリップボードに書けませんでした。下の枠から手でコピーしてください。",
  stateReportFailed: "状態を読めませんでした。",
  themeLabel: "配色",
  themeNames: {
    system: "ブラウザに合わせる",
    light: "ライト",
    dark: "ダーク",
  },
  localeLabel: "表示言語",
  localeSystem: "ブラウザに合わせる",
  lifecycleAutomationLabel: "セッションの自動処理",
  lifecycleAutomationHelp:
    "切り替えたロールのセッションを自動で引き継ぎ、期限が近づいたら自動で更新します。オフにすると、更新も引き継ぎも操作したときだけ行います。",
  detailsSummary: "詳しく",
  consoleEnhancementsLabel: "AWS Console に加える変更",
  consoleEnhancementsHelp:
    "この拡張機能が AWS Console のページ自体に加える変更です。どれも個別に無効にできます。",
  consoleEnhancementNames: {
    headerTint: "ヘッダーを Profile の色で着色する",
    quietSignOut: "サインアウトで今見ているタブを奪わない",
    renewalNotice: "裏で有効期限を更新したら、そのことを知らせる",
    japaneseMenuFit:
      "日本語表示でアカウントメニューが見切れるのを緩和する（AWS 側の問題の回避）",
    tabGrouping: "Console のタブを Chrome のタブグループにまとめる",
    sessionChooserNames: "AWS のセッション選択ページに Profile 名を出す",
    signedOutDialogGuard:
      "期限切れの画面を閉じても、別のセッションへ移らないようにする",
    resumePrompt: "期限切れのページに再開ボタンを出す",
  },
  consoleEnhancementHelp: {
    headerTint:
      "切り替え先の Profile に色が設定されている場合、Console のヘッダーをその色で着色します。",
    quietSignOut:
      "AWS はサインアウトのたびにセッション選択ページへ遷移します。有効にすると裏のタブで処理し、読んでいたページはそのまま残します。",
    renewalNotice:
      "更新そのものは目に見えません。画面上は何も変わらず、そのタブは既に新しいセッションの上にいます。",
    japaneseMenuFit:
      "日本語表示のとき AWS のアカウントメニューは自分の幅からはみ出し、端のボタンがスクロールしないと押せません。有効にすると、その要素が内容の幅まで広がることを許します。",
    tabGrouping:
      "セッションを複数開くと、タブの並びだけではどれがどのアカウントか分かりません。アカウント単位でタブをまとめます。名前は aws_account_name、無ければ AWS のアカウントエイリアス。どちらも無いアカウントはまとめません。既定で無効です。",
    sessionChooserNames:
      "AWS のセッション選択ページは、セッションをアカウント番号（4 桁区切り）とロールで並べます。読み手が覚えているのは Profile の名前なので、それを各カードの先頭に足します。AWS が置いたものは何も変えません。",
    signedOutDialogGuard:
      "セッションが期限切れになると AWS は画面を出し、その外側を押す・Esc を押すと、生きている別のセッションへ黙って移ります。有効にすると、それらの操作を無効にします。「もう一度サインインする」を押したときは同じページを読み直し、どのセッションに入るかは AWS のセッション選択に任せます。",
    resumePrompt:
      "期限切れになったページの上に「再開」ボタンを出します。オフにしても期限切れは記録されるので、拡張機能のポップアップから再開できます。",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "見えないからこそ知らせます。黙っていると「AWS Console は期限切れにならないもの」と覚えてしまい、この拡張機能が無いブラウザで初めて違うと気づくことになります。",
    japaneseMenuFit:
      "既定で無効なのは、直す対象が AWS 自身のマークアップだからです。ここの他の設定はどれもこの拡張機能が置いたものだけを触ります。見切れは拡張機能を入れていない状態で実測しました。寸法は与えず制限を緩めるだけなので、AWS が直せば、この設定は効かなくなるのではなく関係なくなります。",
    tabGrouping:
      "既定で無効なのは、触る先がページではなくブラウザだからです。タブの並びは読み手自身の持ち物で、他のすべてのタブと共有されています。頼まれてもいないのにそれを並べ替えるのは、ここの他のどれよりも大きな越権です。名前は必ずアカウント単位で決まります —— そうするとグループの数がアカウントの数を超えられなくなり、乱立が起こりようがないためです。同じアカウントの Profile が違う名前を書いていたら、どちらも選ばずまとめません。読み手が作ったグループに入れてあるタブは動かしません。自分が名付けたグループに居るタブは、セッションが別のアカウントへ移ったら入れ直します —— 半端に古いままだと、タブ帯がそのタブについて嘘を言い始めるためです。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "同じアカウント内なら、開いているセッションから直接切り替える",
  sameAccountSwitchingHelp:
    "宣言された source_profile が開いていないとき、同じアカウントのセッションが一つだけ開いていれば、そこから切り替えます。ReadOnly から Admin へ、といった同一アカウント内の移動がそのまま通ります。",
  sameAccountSwitchingDetail:
    "~/.aws/config は role_arn へ source_profile から辿ると書き、既定ではそのとおりに投げます。この設定で権限は増えません —— 送る要求は Console のロール切り替えページと同じもので、引き受けられるかどうかは AWS の信頼ポリシーが同じように判断します。変わるのは、あなた自身のどのセッションから投げるかだけです。",
  sameAccountEntryLegend: "同じアカウントの別ロールを選んだとき",
  sameAccountEntryHelp:
    "いま見ているタブのセッションと同じアカウントのロールを選んだときの動きです。別アカウントを選んだときは、いつもどおり新しいセッションが増えます。",
  sameAccountEntryNames: {
    ask: "毎回確認する",
    add: "セッションを追加する（従来どおり）",
    replace: "セッションを入れ替える",
  },
  sameAccountEntryHelps: {
    ask: "追加と入れ替えのどちらにするかを、その場で選びます。既定です。",
    add: "Prism 本来の動きです。ロールごとに別のスロットが与えられるので、ホスト名が変わり、セッションが一つ増えます。",
    replace:
      "いま見ているセッションを閉じてから切り替え、開いていたページを新しいセッションのホストへ移します。パスはそのまま、セッション数も増えません。",
  },
  sameAccountEntryDetail: {
    ask: "入れ替えはセッションを一つ閉じるので、知らないうちにそうなるべきではありません。かといって黙って無効にしておくと、この機能に誰も気づきません。",
    replace:
      "切り替えは base から行うので、ロール同士に信頼設定は要りません。アカウントが数十・数百ある環境では、base からの許可だけで制御できることに意味があります。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}分`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}時間${minutes}分`,
  spanDays: (days: number) => `${days}日`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
