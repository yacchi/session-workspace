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
      "この Provider が接続する IAM Identity Center で割り当てられたアカウントとロールを読み込みます。設定項目はありません。",
    s3: "S3 にある設定ファイルを 1 つ読み込みます。S3 の URL は下で指定します。",
  },
  authStateNames: {
    connected: "接続済み",
    unreachable: "接続できません",
    expired: "期限切れ",
    "not-connected": "未接続",
  },
  providersIntro:
    "設定を取得する Provider の一覧です。有効な Provider はそれぞれ 1 件の Source としてスクリプトに渡されます。設定ファイルはメニューの別の項目にあります。",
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
  refreshAllHelp:
    "有効な Provider すべてから取得し直し、スクリプトを再実行します。結果は Provider ごとの行に表示されます。",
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
  providerTooLarge:
    "Provider の一覧が同期できるサイズを超えます。名前・S3 のキー・start URL を短くするか、使わない Provider を削除してください。",
  columnName: "名前",
  columnKind: "種別",
  columnTarget: "取得先",
  portal: "ポータル",
  columnAuth: "認証",
  columnSources: "データソース",
  providerSources: "データソース",
  providerSourcesHelp:
    "この Provider から読み込むものを選びます。両方を選ぶと、スクリプトには 2 件の Source が渡されます。",
  providerSourcesRequired: "データソースを 1 つ以上選んでください。",
  providerSourcesNone: "なし",
  providerTags: "タグ",
  editorAddTitle: "Provider の追加",
  detailsTitle: "Provider の詳細",
  detailsSettingsTitle: "設定",
  providerName: "名前",
  providerNameHelp:
    "一覧に表示する名前です。変更しても認証状態や取得したデータはそのまま残ります。",
  providerNameFromSession:
    "設定ファイルの sso-session の名前です。名前を変えるときは設定ファイルを編集してください。",
  saveAndConnect: "保存して接続",
  s3ListAfterConnect: "接続すると、アカウントと許可セットを一覧から選べます。",
  providerKind: "種別",
  providerKindHelp:
    "S3 は IAM Identity Center でサインインして読み込みます。ローカルサービスは 127.0.0.1 で動く HTTP サービスから読み込みます。",
  projectKindHelp:
    "このブラウザでサインインしている AWS のプロジェクト（Builder ID）の一覧を読み込みます。トークンは保存しません。追加できるのは 1 つだけで、名前は「AWS のプロジェクト」です。保存するとすぐに 1 回取得します。",
  providerEnabled: "有効にする",
  providerEnabledHelp:
    "無効にすると、設定は残したまま Fetch もスクリプトへの受け渡しもしません。",
  cancel: "キャンセル",
  stateDisabled: "無効",
  stateSignedOut: "サインインしていません",
  stateNotFetched: "まだ取得していません",
  uri: "S3 の URL",
  uriHelp:
    "設定ファイルの S3 の URL を s3://<バケット>/<キー> か https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形で入力します。保存すると、そのバケットのホストへのアクセス許可だけを求めます。",
  s3Region: "バケットのリージョン",
  s3RegionHelp:
    "バケットがあるリージョンです。初期値は sso-session の sso_region です。https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形の URL を入力したときは、その URL のリージョンを使います。",
  s3RegionDefaultChoice: (region: string) => `既定（${region}）`,
  s3RegionOther: "リージョンを入力",
  s3RegionTyped: "入力するリージョン",
  bucketRegionElsewhere: (region: string) =>
    `バケットは ${region} にあります。リージョンを直して保存してください。`,
  bucketRegionUnverified:
    "バケットのリージョンを確認できませんでした。バケット名とリージョンを確認して、もう一度保存してください。",
  startUrl: "IAM Identity Center start URL",
  startUrlHelp: "例: https://example.awsapps.com/start",
  oidcRegion: "OIDC リージョン",
  oidcRegionHelp:
    "IAM Identity Center インスタンスのリージョンです。例: ap-northeast-1",
  accountId: "AWS アカウント ID (12 桁)",
  accountIdHelp: "設定ファイルを読み込むロールがあるアカウントです。",
  roleName: "許可セット",
  accountChoice: "AWS アカウント",
  accountChoicePlaceholder: "アカウントを選択",
  accountChoiceOther: "アカウント ID を入力",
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
    "設定ファイルの [sso-session …] から選びます。追加済みの IAM Identity Center の sso-session は表示されません。",
  identityCenterMethod: "接続の方式",
  identityCenterMethodHelp:
    "ポータルのセッションは、ブラウザでサインインしている AWS アクセスポータルのセッションを使います。拡張機能はトークンを保存しません。OIDC もブラウザの IAM Identity Center のサインインを使い、保存するのはクライアントの登録と 1 時間有効なアクセストークンだけです。トークンが期限切れになると、次の操作で承認のウィンドウが開き、サインインが続いていれば自動で閉じます。ポータルの API が使えないときは、一時的に OIDC に切り替えられます。",
  identityCenterMethodPortal: "ポータルのセッション（既定）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "この start URL は awsapps.com の形なので、OIDC しか使えません。ポータルのセッションを使うには、設定ファイルの sso_start_url を app.aws の形（https://ssoins-….portal.<リージョン>.app.aws）にしてください。この URL は ~/.aws/config の sso_start_url か、IAM Identity Center コンソールの設定で確認できます。",
  identityCenterPortalUnavailable:
    "ポータルのセッションを使えるのは、start URL が app.aws の形（https://ssoins-….portal.<リージョン>.app.aws）のときだけです。",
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
    "まだ設定していない IAM Identity Center のポータルをタブで開いているとき、ここ・ツールバーのアイコン・ポップアップで追加を案内します。",
  providerCacheMaxAgeLabel: "一覧を取り直すまでの時間（分）",
  providerCacheManual: "手動のみ",
  providerCacheMaxAgeHelp:
    "ポップアップか設定画面を開いたとき、取得からこの時間を過ぎていれば取り直します。サインインや接続の直後と手動の Fetch はいつでも取り直します。",
  portalTabDialogTitle: "ポータルの追加",
  portalTabDialogMessage: (startUrl: string) =>
    `設定ファイルに [sso-session …] を追加し、sso_start_url に ${startUrl} を書きます。そのあと Provider の追加に進みます。`,
  portalTabSessionName: "sso-session の名前",
  portalTabAddFailed: (name: string) =>
    `設定ファイルに [sso-session ${name}] を追加できませんでした。`,
  providersRefreshed: (updated: string) =>
    `設定ファイルに合わせて Provider を ${updated} 件更新しました。`,
  providersOrphaned: (orphaned: string) =>
    `Provider ${orphaned} 件の sso-session が設定ファイルにありません。設定は削除していないので、sso-session を書き戻すか、Provider を削除してください。`,
  providersUnlinked: (unlinked: string) =>
    `Provider ${unlinked} 件の [sso-session] が設定ファイルからなくなりました。Provider は残してあり、保存すると設定ファイルにもう一度追加します。`,
  roleNameHelp:
    "S3 の読み取りに使う IAM Identity Center の許可セット名です。* を含められ、カンマで複数並べられます。左から順に、割り当てられた許可セットのうちちょうど 1 件に合った最初のパターンを使います。",
  signedInAs: "サインイン中",
  keyVariables: "キーに使える変数",
  keyVariablesHelp:
    "S3 の URL のキーに書けます（例: users/{sso_user_name}/roles.ini）。取得のたびに、サインインしているユーザーの値に置き換えます。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} 直すまで、この Provider は S3 を読み込みません。`,
  iniS3ProblemNames: {
    "key-unknown": "対応していない sws_s3_ のキーがあります。",
    "url-invalid":
      "sws_s3_url が S3 の URL（s3://bucket/key）になっていません。",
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
  pendingHelp:
    "Connect を押すと、IAM Identity Center と S3 バケットへのアクセス許可を求めてからサインインします。許可するまでは何も保存・取得しません。",
  pendingHelpIdentityCenter:
    "Connect を押すと、IAM Identity Center へのアクセス許可を求めてからサインインします。許可するまでは何も保存・取得しません。",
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
  lastFetchLocal: "Fetch の記録はこのブラウザにだけ保存され、同期されません。",
  loopback: "ローカルサービスの URL",
  loopbackHelp: "例: http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace の設定",
  optionsIntro:
    "Provider、設定ファイル、診断ログをここで管理します。ポップアップには接続状態と操作だけを表示します。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "設定ファイル",
  manualFieldLabel: "INI",
  sectionScript: "スクリプト",
  sectionAssistant: "AI と設定する",
  sectionEffective: "実際に使われる設定",
  sectionTags: "タグ",
  tagsIntro:
    "タグごとに、Profile の色と並び順の重み（sws_priority）を決めます。Profile の複数のタグに規則があるときは、一覧で上にある規則が使われます。Profile 自身の color と sws_priority は、どの規則よりも優先されます。色だけは、下の設定で規則を優先させることもできます。",
  tagPreferColorLabel: "タグの色を Profile の color より優先する",
  tagPreferColorHelp:
    "オンにすると、色のある規則に当たる Profile は、自身の color があっても規則の色になります。AESR から移した設定のように、すべての Profile に color が書いてあるときに使います。並び順の重みは変わりません。",
  tagsDetail:
    "「検索したときだけ出す」のタグが付いた Profile は、検索するか、ポップアップでそのタグを選ぶまで一覧に出ません。色は、ポップアップの一覧と AWS Console のヘッダーに使われます。並び順の重みが効くのは、ポップアップの並び順が「sws_priority 順」のときだけです。",
  tagRulesTitle: "規則",
  tagRulesEmpty:
    "規則はまだありません。下の一覧からタグを選ぶか、タグ名を入力して追加してください。",
  tagRuleListed: "一覧での表示",
  tagListingNames: {
    always: "いつも一覧に出す",
    search: "検索したときだけ出す",
  },
  tagRuleListedSearchHint:
    "このタグが付いた Profile は、検索するか、ポップアップでこのタグを選ぶまで一覧に出ません。",
  tagRuleColor: "色",
  tagRuleNoColor: "色を付けない",
  tagRuleColorCode: "カラーコード",
  tagRuleColorInvalid: "#1a73e8 のような形のカラーコードを入力してください。",
  tagRulePriority: "並び順の重み（sws_priority）",
  tagRulePriorityHelp: "空欄なら重みを付けません。",
  tagRulePriorityInvalid: (limit: number) =>
    `-${limit} から ${limit} までの整数を入力してください。`,
  tagRuleMoveUp: "上へ",
  tagRuleMoveUpFor: (tag: string) => `${tag} の規則を上へ移動`,
  tagRuleMoveDown: "下へ",
  tagRuleMoveDownFor: (tag: string) => `${tag} の規則を下へ移動`,
  tagRuleDelete: "削除",
  tagRuleDeleteFor: (tag: string) => `${tag} の規則を削除`,
  tagAddLabel: "タグ名",
  tagAddHelp:
    "小文字の英数字と . _ - が使えます（32 文字まで）。追加した規則は、最初は「いつも一覧に出す」になります。",
  tagAddButton: "規則を追加",
  tagAddInvalid:
    "タグ名には小文字の英数字と . _ - だけを使い、32 文字以内にしてください。",
  tagAddDuplicate: (tag: string) => `${tag} の規則はすでにあります。`,
  tagAddFull: (limit: number) => `規則は ${limit} 件までです。`,
  tagsInConfigTitle: "設定にあるタグ",
  tagsInConfigHelp:
    "「実際に使われる設定」の Profile に付いているタグと、そのタグが付いた Profile の数です。規則のないタグにも規則を追加できます。",
  tagsInConfigEmpty:
    "タグはまだありません。Profile の sws_tags に書くと、ここに表示されます。",
  tagCount: (count: number) => `Profile ${count} 件`,
  tagHasRule: "規則あり",
  tagAddRuleFor: (tag: string) => `${tag} に規則を追加`,
  optionsMenu: "設定の項目",
  optionsVersion: (version: string) => `バージョン ${version}`,
  optionsProposalMark: "提案があります",
  sectionAppearance: "一般",
  appearanceTitle: "表示設定",
  appearanceIntro: "この設定ページとポップアップの表示を設定します。",
  sectionSession: "セッション",
  sessionIntro:
    "ロールを切り替えたときに、セッションをどう作り、どう維持するかを設定します。",
  sectionConsole: "AWS Console",
  stateReportTitle: "状態の共有",
  stateReportIntro:
    "不具合を報告するときは、この内容を貼り付けてください。Profile 名、アカウント番号、ロール名はそのまま含まれます。認証情報とトークンは含まれません。",
  stateReportCopy: "コピー",
  stateReportRefresh: "再読み込み",
  stateReportSave: "ファイルに保存",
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
    "切り替えたロールのセッションを自動で引き継ぎ、期限が切れる前に更新します。オフにすると、どちらも自分で操作したときだけ行います。",
  detailsSummary: "詳しく",
  helpButtonLabel: (name: string) => `「${name}」の説明`,
  featureHelp: {
    sameAccountRole:
      "ポップアップで同じアカウントの別ロールを選ぶと、今のセッションに追加して開くか、今のセッションを閉じて移るかを確認します。追加して開くと、二つのセッションが並んで開いたままになります。",
    resume:
      "セッションが期限切れになると、ページにロールを再開するボタンが出ます。押すまでは何もしません。押すとロールを再開し、同じページを開き直します。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `別のアカウントのロールに切り替えると新しいセッションとして開くので、本番と開発を同時に開いておけます。AWS Console のヘッダーには Profile の色が付きます。「${tabGroupingName}」がオンの間は、アカウントごとのタブグループに分かれます。`,
    tagFilter:
      "規則のあるタグは、ポップアップの左の欄の下に並びます。押したタグをすべて持つ Profile だけを表示し、もう一度押すとそのタグが外れます。選んだタグはこの端末に残ります。",
  },
  consoleEnhancementsLabel: "AWS Console に加える変更",
  consoleEnhancementsHelp:
    "この拡張機能が AWS Console のページに加える変更です。それぞれ個別にオフにできます。",
  consoleEnhancementNames: {
    headerTint: "ヘッダーに Profile の色を付ける",
    quietSignOut: "サインアウトしても、見ているタブをそのままにする",
    renewalNotice: "セッションを自動で更新したら知らせる",
    japaneseMenuFit: "日本語表示でアカウントメニューが見切れないようにする",
    tabGrouping: "AWS Console のタブをアカウントごとにまとめる",
    sessionChooserNames: "AWS のセッション選択ページに Profile 名を表示する",
    signedOutDialogGuard:
      "期限切れのダイアログを閉じても、別のセッションに移らないようにする",
    resumePrompt: "期限切れのページに再開ボタンを表示する",
  },
  consoleEnhancementHelp: {
    headerTint:
      "切り替え先の Profile に色があれば、AWS Console のヘッダーをその色にします。",
    quietSignOut:
      "AWS はサインアウトするとセッション選択ページに移動します。オンにすると、この移動をバックグラウンドのタブで行い、見ていたページはそのまま残ります。",
    renewalNotice:
      "セッションを自動で更新しても、画面は何も変わりません。オンにすると、更新したことをページ上で知らせます。",
    japaneseMenuFit:
      "日本語表示では AWS のアカウントメニューが幅に収まらず、端のボタンはスクロールしないと押せません。オンにすると、メニューを内容の幅まで広げます。",
    tabGrouping:
      "AWS Console のタブを、アカウントごとにタブグループにまとめます。グループ名は aws_account_name、なければアカウントエイリアスです。名前が決まらないアカウントはまとめません。",
    sessionChooserNames:
      "AWS のセッション選択ページは、セッションをアカウント番号とロール名で表示します。各カードの先頭に Profile 名を追加します。AWS の表示は変えません。",
    signedOutDialogGuard:
      "セッションが期限切れになると AWS はダイアログを表示し、その外側をクリックするか Esc キーを押すと、確認なしで別のセッションに移ります。オンにすると、これらの操作を無効にします。「もう一度サインインする」を押したときは、同じページを読み込み直します。",
    resumePrompt:
      "セッションが期限切れになったページに「このロールで再開」ボタンを表示します。オフにしても、ポップアップから再開できます。",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "更新を知らせるのは、セッションに期限があることを忘れないようにするためです。",
    tabGrouping: "自分で作ったタブグループのタブは動かしません。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "同じアカウントなら、開いているセッションから切り替える",
  sameAccountSwitchingHelp:
    "source_profile のセッションが開いていないとき、同じアカウントのセッションが 1 つだけ開いていれば、そこから切り替えます。",
  sameAccountSwitchingDetail:
    "初期設定では、~/.aws/config のとおり source_profile のセッションから切り替えます。この設定で権限は増えません。送る要求は AWS のロールの切り替えページと同じで、切り替えられるかどうかはロールの信頼ポリシーで決まります。",
  sameAccountEntryLegend: "同じアカウントの別ロールを選んだとき",
  sameAccountEntryHelp:
    "見ているタブと同じアカウントのロールを選んだときの動作です。別のアカウントのロールを選んだときは、これまでどおりセッションが 1 つ増えます。",
  sameAccountEntryNames: {
    ask: "毎回確認する",
    add: "セッションを追加する（従来どおり）",
    replace: "セッションを入れ替える",
  },
  sameAccountEntryHelps: {
    ask: "追加するか入れ替えるかを、そのつど選びます。初期設定です。",
    add: "AWS の通常の動作です。ロールごとに別のセッションとして開くので、セッションが 1 つ増えます。",
    replace:
      "見ているセッションを閉じてから切り替え、開いていたページを新しいセッションで開き直します。セッションの数は増えません。",
  },
  sameAccountEntryDetail: {
    ask: "入れ替えるとセッションが 1 つ閉じるので、初期設定では毎回確認します。",
    replace:
      "入れ替えるときも切り替え元のセッションから切り替えるので、ロール同士の信頼設定は要りません。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}分`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours}時間${minutes}分`,
  spanDays: (days: number) => `${days}日`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
