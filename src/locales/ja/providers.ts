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
  authStateNames: {
    connected: "接続済み",
    unreachable: "接続できません",
    expired: "期限切れ",
    "not-connected": "未接続",
  },
  providersIntro: "設定を取得する Provider の一覧です。",
  providersHelp: "有効な Provider が Source としてスクリプトに渡されます。",
  providersEmpty: "Provider はまだありません。",
  providersUnreadable:
    "Provider の一覧を読み込めませんでした。設定は削除されていません。",
  providersNone: "Provider が設定されていません。",
  providerAdd: "Provider を追加",
  providerRemove: "削除",
  providerRemoveTitle: "Provider の削除",
  providerRemoveConfirm: (name: string) =>
    `Provider「${name}」を削除しますか？この Provider の認証状態と取得したデータも削除されます。`,
  providerRemoveSession: (session: string) =>
    `設定ファイルの [sso-session ${session}] も削除されます。`,
  rowDetails: "詳細",
  rowEnable: "有効にする",
  rowRunning: "実行中",
  rowSignIn: "サインイン",
  listStatusScope: "Provider 一覧:",
  refreshAll: "すべて Fetch",
  refreshRunning: "Fetch しています…",
  refreshSkipped: "無効なのでスキップしました。",
  refreshNone: "有効な Provider がありません。先に 1 つ有効にしてください。",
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
      parts.push(
        `${result.failed} 件は失敗しました。詳しくは各行を見てください。`,
      );
    if (result.skipped > 0)
      parts.push(`無効な Provider ${result.skipped} 件はスキップしました。`);
    return parts.join("");
  },
  detailsEdit: "設定を編集",
  detailsClose: "閉じる",
  discardTitle: "変更の破棄",
  discardMessage: "保存していない変更があります。破棄して詳細に戻りますか？",
  discardKeep: "編集を続ける",
  discardConfirm: "変更を破棄",
  providerListFull: (limit: number) =>
    `Provider は ${limit} 件までです。先に使わない Provider を削除してください。`,
  columnName: "名前",
  columnKind: "種別",
  columnTarget: "取得先",
  portal: "ポータル",
  columnAuth: "認証",
  columnSources: "データソース",
  providerSources: "データソース",
  providerSourcesHelp:
    "読み込むものを選びます。選んだ数だけ Source がスクリプトに渡されます。",
  providerSourcesRequired: "データソースを 1 つ以上選んでください。",
  providerSourcesNone: "なし",
  providerTags: "タグ",
  editorAddTitle: "Provider の追加",
  detailsTitle: "Provider の詳細",
  detailsSettingsTitle: "設定",
  providerName: "名前",
  providerNameHelp: "一覧に表示する名前です。",
  providerNameFromSession:
    "[sso-session] の名前です。変更は設定ファイルで行います。",
  saveAndConnect: "保存して接続",
  s3ListAfterConnect: "接続すると、アカウントと許可セットを一覧から選べます。",
  providerKind: "種別",
  projectKindHelp:
    "このブラウザでサインイン中の AWS のプロジェクト（Builder ID）の一覧を読み込みます。",
  providerEnabled: "有効にする",
  providerEnabledHelp: "オフの間は取得もスクリプトへの受け渡しもしません。",
  cancel: "キャンセル",
  stateDisabled: "無効",
  stateSignedOut: "サインインしていません",
  stateNotFetched: "まだ取得していません",
  uri: "S3 の URL",
  uriHelp:
    "s3://<バケット>/<キー> の形式で入力します（https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> も可）。",
  s3Region: "バケットのリージョン",
  s3RegionHelp: "バケットのリージョンです。初期値は sso_region です。",
  s3RegionDefaultChoice: (region: string) => `既定（${region}）`,
  s3RegionOther: "リージョンを入力",
  s3RegionTyped: "入力するリージョン",
  bucketRegionElsewhere: (region: string) =>
    `バケットは ${region} にあります。リージョンを直して保存してください。`,
  bucketRegionUnverified:
    "バケットのリージョンを確認できませんでした。バケット名とリージョンを確認して、もう一度保存してください。",
  startUrl: "IAM Identity Center start URL",
  oidcRegion: "OIDC リージョン",
  accountId: "AWS アカウント ID (12 桁)",
  accountIdHelp: "設定ファイルを読み込むロールがあるアカウントです。",
  roleNameNote: "設定ファイルを読み込む許可セットです。",
  roleName: "許可セット",
  accountChoice: "AWS アカウント",
  accountChoicePlaceholder: "アカウントを選択",
  accountChoiceOther: "アカウント ID を入力",
  s3UrlPerRole: "許可セットごとに S3 の URL を分ける",
  s3UrlPerRoleNote:
    "上から順に調べ、割り当てられた許可セットに最初に一致した行を使います。",
  s3UrlRowAdd: "許可セットを追加",
  s3UrlsDiffer: "S3 の URL は、すべて同じバケットとリージョンにしてください。",
  roleChoice: "割り当てられた許可セット",
  roleChoicePlaceholder: "選ぶと下の欄に入ります",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `${startUrl}（${region}）に接続します。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `設定ファイルの [sso-session ${sessionName}] です。${startUrl}（${region}）に接続します。変更は設定ファイルで行ってください。`,
  identityCenterSessionHelp:
    "まだ追加していない IAM Identity Center の [sso-session] を設定ファイルから選びます。",
  identityCenterMethod: "接続の方式",
  identityCenterMethodHelp:
    "既定はポータルのセッションです。OIDC はポータルの API が使えないときに使います。",
  identityCenterMethodPortal: "ポータルのセッション（既定）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "この start URL では OIDC しか使えません。ポータルのセッションを使うには、sso_start_url を app.aws の形にしてください。",
  portalAwaitingSignIn:
    "AWS アクセスポータルを別のウィンドウで開きました。サインインするとウィンドウは自動で閉じ、操作が続きます。",
  portalSessionRemaining: "ポータルのセッションの残り時間",
  portalBroken:
    "AWS アクセスポータルの API が想定外の応答を返しました。一時的に OIDC に切り替えて使えます。",
  portalSwitchToOidc: "一時的に OIDC に切り替える",
  portalSwitchedToOidc:
    "OIDC に切り替えました。Connect でサインインしてください。ポータルのセッションに戻すには、「設定を編集」で「接続の方式」を選び直してください。",
  identityCenterNoSession:
    "追加できる sso-session がありません。先に設定ファイルに [sso-session …] を書いて有効にしてください。",
  portalTabNotice: (startUrl: string) =>
    `開いている IAM Identity Center のポータル（${startUrl}）を追加できます。`,
  portalTabAdd: "追加",
  portalTabDismiss: "追加しない",
  portalTabStop: "今後は表示しない",
  detectOpenPortalsLabel: "開いている IAM Identity Center のポータルを検出する",
  detectOpenPortalsHelp:
    "まだ設定していない IAM Identity Center のポータルをタブで開いているとき、追加を案内します。",
  providerCacheMaxAgeLabel: "一覧を取り直すまでの時間（分）",
  providerCacheManual: "手動のみ",
  providerCacheMaxAgeHelp:
    "取得からこの時間を過ぎていると、ポップアップか設定画面を開いたときに取り直します。",
  portalTabDialogTitle: "ポータルの追加",
  portalTabDialogMessage: (startUrl: string) =>
    `この IAM Identity Center のポータルを Provider として追加し、接続しますか？ ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `設定ファイルに合わせて Provider を ${updated} 件更新しました。`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned} 件の sso-session が設定ファイルにありません。設定は削除していないので、sso-session を書き戻すか、Provider を削除してください。`,
  providersUnlinked: (unlinked: string) =>
    `Provider ${unlinked} 件の [sso-session] が設定ファイルからなくなりました。Provider は残してあり、保存すると設定ファイルにもう一度追加します。`,
  roleNameHelp: "* を含められ、カンマで区切って複数書けます。",
  signedInAs: "サインイン中",
  keyVariables: "キーに使える変数",
  keyVariablesHelp:
    "S3 の URL のキーに書けます（例: users/{sso_user_name}/roles.ini）。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 直すまで、この Provider は S3 を読み込みません。`,
  iniS3ProblemNames: {
    "key-unknown": "対応していない sws_s3_ のキーがあります。",
    "url-invalid":
      "sws_s3_url が S3 の URL（s3://bucket/key）になっていません。",
    "url-count-differs":
      "sws_s3_url の URL は 1 個にするか、sws_s3_role_name の許可セットと同じ数にしてください。",
    "urls-differ":
      "sws_s3_url の URL は、すべて同じバケットとリージョンにしてください。",
    "region-invalid":
      "S3 のリージョンに、対応していないリージョンが指定されています。",
    "profile-retired":
      "sws_s3_profile は読まれなくなりました。代わりに sws_s3_account_id と sws_s3_role_name を書いてください。",
    "pattern-incomplete":
      "sws_s3_account_id と sws_s3_role_name は両方そろえて書いてください。",
    "pattern-invalid":
      "sws_s3_account_id が 12 桁のアカウント ID でないか、sws_s3_role_name が許可セット名（* を含められる）を 8 個までカンマで並べた形ではありません。",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName}（${pattern} に一致）`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `割り当てられた許可セットに ${patterns} に合うものがありません。割り当て: ${candidates}。S3 のオブジェクトは取得しません。`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} に合う許可セットが複数あります: ${candidates}。S3 のオブジェクトは取得しません。`,
  fetchNoneAssigned: "なし",
  fetchNotSet:
    "未設定です。Provider を編集してアカウントと許可セットを設定してください。それまで S3 のオブジェクトは取得しません。",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url の ${token} は使える変数ではありません。使えるのは {sso_user_name}・{sso_email}・{sso_attr:<キー>} です。`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 直すまで、sws_sources は使われません。`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources が空です。",
    "sources-s3-without-url":
      "sws_sources に s3 がありますが、sws_s3_url がありません。",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources の ${token} は identity-center でも s3 でもありません。`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags の ${token} はタグ名になっていません。タグ名には小文字の英数字と . _ - だけを使い、32 文字以内にします。この値は無視されます。`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags のタグが ${max} 件を超えています。超えた分は無視されます。`,
  iniS3Declared: (session: string) =>
    `設定ファイルの [sso-session ${session}] で設定されています。変更は設定ファイルで行ってください。`,
  iniWriteBack: (session: string) =>
    `設定ファイルの [sso-session ${session}] と同期しています。保存すると設定ファイルも書き換えます。`,
  iniWriteBackRefused: (session: string) =>
    `この変更は設定ファイルの [sso-session ${session}] に書き込めないため、保存していません。`,
  iniWriteBackFailed: (session: string) =>
    `変更は保存しましたが、設定ファイルの [sso-session ${session}] を更新できませんでした。`,
  iniSessionNameTaken: (name: string) =>
    `設定ファイルにはすでに [sso-session ${name}] があります。別の名前にしてください。`,
  iniSessionNameUnusable:
    "この名前は設定ファイルの [sso-session] には使えません。] # ; を含めないでください。",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `設定ファイルの [sso-session ${session}] は別の IAM Identity Center を指しているため、この Provider とは同期しません。`,
  iniNoticeNameDiffers: (session: string) =>
    `設定ファイルの [sso-session ${session}] は同じ IAM Identity Center を指していますが、名前が違うため使っていません。`,
  pendingState: "接続待ち",
  pendingFromManual: (session: string) =>
    `設定ファイルの [sso-session ${session}] から追加。`,
  pendingHelp: "Connect を押すと、アクセス許可を求めてからサインインします。",
  iniSettingsWriteBackRefused: (section: string) =>
    `この変更は設定ファイルの [${section}] に書き込めないため、保存していません。`,
  iniSettingsWriteBackFailed: (section: string) =>
    `変更は保存しましたが、設定ファイルの [${section}] を更新できませんでした。`,
  iniSettingsUpdated: (count: number) =>
    `設定ファイルに合わせてタグ規則と設定を ${count} 件更新しました。`,
  iniTagRulesFull: (count: number, max: number) =>
    `タグ規則がすでに ${max} 件あるため、設定ファイルのタグ規則 ${count} 件を追加していません。`,
  iniSettingsProblem: (where: string) =>
    `設定ファイルの ${where} は対応していない名前か値なので、使っていません。`,
  configFileFilled: (count: number) =>
    `Provider・タグ規則・設定を ${count} 件、設定ファイルに追加しました。`,
  configFileSyncedMark: "同期",
  configFilePasteKept: (count: number) =>
    `同期しているセクションを ${count} 件、末尾に残しました。`,
  configFilePasteUndo: "元に戻す",
  sessionRemaining: "セッションの残り時間",
  lastFetch: "前回の Fetch",
  lastFetchNever: "まだ Fetch していません。",
  lastFetchOk: (when: string) => `${when} に成功しました。`,
  lastFetchFailed: (when: string, code: string) =>
    `${when} に失敗しました (${code})。`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `${when} に失敗しました。${reason} (${code})。`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "サーバーがエラーを返しました。S3 の場合は、そのバケットとキーにオブジェクトがあるか確認してください",
    ACCESS_DENIED:
      "アクセスが拒否されました。ロールに s3:GetObject の権限があるか確認してください。s3:ListBucket の権限がないと、オブジェクトがない場合も S3 はこのエラーを返します",
    CONTENT_TYPE_REJECTED:
      "Content-Type がテキスト（text/plain など）ではありません",
    CONTENT_LENGTH_REJECTED:
      "データが大きすぎるか、圧縮されているか、Content-Length と実際のサイズが違います",
    UTF8_REJECTED: "データが UTF-8 のテキストではありません",
  },
  lastFetchLastSuccess: (when: string) => `最後に成功したのは ${when} です。`,
  loopback: "ローカルサービスの URL",
  loopbackHelp: "例: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace の設定",
  sectionProvider: "Provider",
  providerSettingsTitle: "Provider の設定",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "設定ファイル",
  manualFieldLabel: "INI",
  sectionScript: "スクリプト",
  sectionAssistant: "AI と設定する",
  sectionEffective: "実際に使われる設定",
  sectionTags: "タグ",
  tagsIntro: "タグごとに、Profile の色・並び順の重み・一覧での表示を決めます。",
  tagPreferColorLabel: "タグの色を Profile の color より優先する",
  tagPreferColorHelp:
    "オンにすると、規則の色を Profile 自身の color より優先します。",
  tagsDetail:
    "当てはまる規則のうち一番上のものが、Profile の色と並び順の重みを決めます。「検索したときだけ出す」タグの Profile は、検索するかタグを選ぶまで一覧に出ません。",
  tagRulesTitle: "規則",
  tagRulesEmpty: "規則はまだありません。",
  tagRuleTag: "タグ",
  tagRuleActions: "操作",
  tagRuleListed: "一覧での表示",
  tagListingNames: {
    always: "いつも一覧に出す",
    search: "検索したときだけ出す",
  },
  tagRuleColor: "色",
  tagRuleNoColor: "色なし",
  tagRuleColorCode: "カラーコード",
  tagRuleColorInvalid: "#1a73e8 のような形のカラーコードを入力してください。",
  tagRulePriority: "並び順の重み",
  tagRulePriorityHelp:
    "設定ファイルには sws_priority として書き込みます。空欄なら重みを付けません。",
  tagRulePriorityNone: "なし",
  tagMatch: "付ける条件",
  tagMatchNone: "自動で付けない",
  tagMatchProvider: "Provider の名前から付く",
  tagFromProvider: (names: string) =>
    `Provider「${names}」の名前から付きます。`,
  tagMatchHint:
    "付ける条件に合うロールには、タグを自動で付けます。例: Account(`*prod*`) && Role(`*Admin*`)。* は任意の文字列、&& は両方、|| はどちらか、! は否定です。",
  tagMatchCount: (count: number) => `当てはまるロール: ${count} 件`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `${position} 文字目の付近を確かめてください。書き方の例: Account(\`*prod*\`)`,
    function: (position: number) =>
      `${position} 文字目の名前は使えません。使えるのは Account と Role です。`,
    limit: () => "式が長すぎるか、かっこが深すぎます。",
  },
  tagRuleControlFor: (control: string, tag: string) => `${tag} の${control}`,
  tagRulePriorityInvalid: (limit: number) =>
    `-${limit} から ${limit} までの整数を入力してください。`,
  tagRuleMoveUpFor: (tag: string) => `${tag} の規則を上へ移動`,
  tagRuleMoveDownFor: (tag: string) => `${tag} の規則を下へ移動`,
  tagRuleDelete: "削除",
  tagRuleDeleteFor: (tag: string) => `${tag} の規則を削除`,
  tagRuleReorderFor: (tag: string) => `${tag} の規則を並べ替え`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `${tag} を ${position} 番目に移しました`,
  tagAddLabel: "タグ名",
  tagAddHelp: "小文字の英数字と . _ - が使えます（32 文字まで）。",
  tagAddButton: "規則を追加",
  tagAddInvalid:
    "タグ名には小文字の英数字と . _ - だけを使い、32 文字以内にしてください。",
  tagAddDuplicate: (tag: string) => `${tag} の規則はすでにあります。`,
  tagAddFull: (limit: number) => `規則は ${limit} 件までです。`,
  tagProfileCount: "Profile",
  tagProfileCountHelp:
    "「実際に使われる設定」で、このタグを持つ Profile の数です。",
  tagAddRuleFor: (tag: string) => `${tag} に規則を追加`,
  optionsMenu: "設定の項目",
  optionsVersion: (version: string) => `バージョン ${version}`,
  optionsProposalMark: "提案があります",
  sectionAppearance: "一般",
  appearanceTitle: "表示設定",
  sectionSession: "セッション",
  sectionDiagnostics: "診断",
  sessionDetailsIntro: "開いているセッションの一覧を別の窓で開きます。",
  sessionDetailsOpen: "開く",
  sectionConsole: "AWS Console",
  stateReportTitle: "状態の共有",
  stateReportIntro:
    "問題を報告するときに、この内容を共有してください。Profile、アカウント、ロール、利用者などの名前は、profile-1 のような仮の名前に置き換えてあります。同じものには同じ仮の名前が付きます。認証情報とトークンは含みません。",
  stateReportNames: "実際の名前を含める",
  stateReportNamesHint:
    "Profile 名、アカウント ID、ロール名、利用者の名前やメールアドレスが含まれます。公開の場所には貼らないでください。",
  stateReportCopy: "コピー",
  stateReportRefresh: "再読み込み",
  stateReportSave: "ファイルに保存",
  stateReportProblem: "問題を報告",
  stateReportSaved: (name: string) => `${name} としてダウンロードしました。`,
  stateReportSavedNameCopied: (name: string) =>
    `${name} としてダウンロードしました。ファイル名はクリップボードにコピーしてあります。`,
  stateReportCopied: "コピーしました。",
  stateReportCopyFailed:
    "クリップボードにコピーできませんでした。下の欄から手動でコピーしてください。",
  stateReportFailed: "状態を読み込めませんでした。",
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
    "サインアウト、期限切れのセッションの再開、セッションの一覧からの操作を拡張機能で行えるようにします。",
  helpButtonLabel: (name: string) => `「${name}」の説明`,
  featureHelp: {
    sameAccountRole:
      "同じアカウントの別のロールを選ぶと、今のセッションと並べて開くか、入れ替えるかを訊きます。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `別のアカウントのロールは別のセッションとして開くので、いくつも並べて開いておけます。「${tabGroupingName}」がオンの間は、アカウントごとにタブグループにまとまります。`,
    tagFilter:
      "ポップアップの左の欄の下にあるタグを押すと、押したタグをすべて持つ Profile だけを一覧に出します。",
  },
  consoleEnhancementNames: {
    headerTint: "ヘッダーに Profile の色を付ける",
    quietSignOut: "サインアウトしても、見ているタブをそのままにする",
    japaneseMenuFit: "日本語表示でアカウントメニューが見切れないようにする",
    tabGrouping: "AWS Console のタブをアカウントごとにまとめる",
    sessionChooserNames: "AWS のセッション選択ページに Profile 名を表示する",
    askBeforeSoleSession:
      "アカウントの付いていないリンクを開くとき、セッションが1つでも選択画面を出す",
    signedOutDialogGuard:
      "期限切れのダイアログを閉じても、別のセッションに移らないようにする",
    resumePrompt: "期限切れのページに再開ボタンを表示する",
  },
  consoleEnhancementHelp: {
    headerTint: "切り替え先の Profile の色を Console のヘッダーに付けます。",
    quietSignOut:
      "サインアウト後の移動をバックグラウンドのタブで行い、見ているページを残します。",
    japaneseMenuFit: "日本語表示でアカウントメニューを内容の幅に広げます。",
    tabGrouping:
      "アカウントごとにタブグループにまとめます。自分で作ったグループは動かしません。",
    sessionChooserNames:
      "セッション選択ページの各カードに Profile 名を足します。",
    askBeforeSoleSession:
      "アカウントの付いていない Console の URL を開くとき、セッションが1つだけでも AWS の選択画面を出します。",
    signedOutDialogGuard:
      "期限切れのダイアログの外側をクリックしたり Esc を押したりしても、別のセッションに移らないようにします。",
    resumePrompt:
      "期限切れのページにロールを再開するボタンを出します。押すまで何もしません。",
  },
  sameAccountSwitchingLabel:
    "同じアカウントなら、開いているセッションから切り替える",
  sameAccountSwitchingHelp:
    "source_profile のセッションが無いとき、同じアカウントで開いているセッションから切り替えます。",
  sameAccountEntryLegend: "同じアカウントの別ロールを選んだとき",
  sameAccountEntryNames: {
    ask: "毎回確認する",
    add: "セッションを追加する（従来どおり）",
    replace: "セッションを入れ替える",
  },
  sameAccountEntryHelps: {
    add: "ロールごとに別のセッションとして開きます。",
    replace: "今のセッションを閉じて切り替え、開いていたページを開き直します。",
  },
  spanMinutes: (minutes: number) => `${minutes}分`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}時間${minutes}分`,
  spanDays: (days: number) => `${days}日`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
