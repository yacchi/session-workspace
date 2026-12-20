import type { PopupCopy } from "../en/popup";

export const popupCopyJa: PopupCopy = {
  openSettings: "設定ページを開く",
  statusConnectedFor: (span: string) => `接続済み（あと ${span}）`,
  statusPortalBroken:
    "AWS アクセスポータルの API が使えません（設定ページで OIDC に切り替え）",
  statusConnecting: "接続中…",
  statusAuth: "承認が期限切れ（ロールを押すと承認し直します）",
  statusAuthPortal: "サインインが必要（ロールを押すとサインインします）",
  statusNotConnected: "未接続（設定ページで Connect を押してください）",
  statusFetchFailed: "設定の取得に失敗",
  statusProjectSignedOut: "プロジェクトにサインインしていません",
  statusUnreadable: "状態を取得できません",
  statusUpdateRequired:
    "同期データが新しい版のものです。拡張機能を更新してください",
  portalOfferAdd: "このポータルを Provider として追加できます",
  searchProfiles: "利用可能な Profile を検索",
  searchPlaceholder: "Profile、ロール、アカウント",
  profileOrderLabel: "並び順",
  profileOrderNames: {
    name: "名前順",
    usage: "利用頻度順",
    priority: "sws_priority 順",
  } as Record<string, string>,
  tagFilterLabel: "タグで絞る",
  initialSelection: "初期選択",
  sessionDetails: "セッションの詳細",
  sessionWorkspace: "AWS Console のセッション",
  refreshSessions: "セッションの一覧を更新",
  nativeMultiSession: "AWS のマルチセッション設定を開く",
  lifecycleTitle: "セッションのライフサイクル",
  noActiveConfiguration: "有効な設定はありません",
  pasteConfiguration:
    "有効な設定はありません。設定ページで INI を貼り付けるか、Provider から Fetch してください。",
  noMatchingProfiles: "一致する利用可能な Profile はありません。",
  hiddenUntilSearch: (count: number) =>
    `検索すると ${count} 件の Profile が表示されます。`,
  noProfileWithAllTags: "選んだタグをすべて持つ Profile はありません。",
  matchesOutsideTags: (count: number) =>
    `選んだタグの外に ${count} 件あります。`,
  currentAccountGroup: (account: string) => `このアカウント（${account}）`,
  otherAccountsGroup: "他のアカウント",
  switchProfile: (name: string) => `${name} にロールを切り替える`,
  enterSession: (name: string) => `${name} のセッションを開く`,
  switchAlreadyStarting: (name: string) =>
    `${name} に切り替えています。完了までお待ちください。`,
  sessionRemaining: (span: string) => `残り ${span}`,
  sessionParentClosed: "切り替え元のセッションは開いていません",
  sessionInferredProfile: "推定",
  sessionInferredProfileHelp:
    "このセッションに合う Profile は、設定の中でこれだけです。切り替えの記録では確かめていません。",
  runningSessionsGroup: "開いているセッション",
  nativeFallback: (code: string) =>
    `AWS の画面で切り替えてください（${code}）。`,
  manualSwitchRole:
    "AWS の Switch Role の画面を開き、Source、アカウント、IAM ロールを確かめてから切り替えてください。",
  switchSubmitted: "AWS Console でロールの切り替えを送信しました。",
  switchSubmittedInNewTab:
    "AWS Console のタブがなかったため、新しいタブを開いて切り替えを送信しました。",
  noConsoleTab:
    "AWS Console のページを開けませんでした。Console を開いてからもう一度お試しください。",
  noSourceSession:
    "切り替え元のセッションが開いていません。そのセッションのタブを開いてから、もう一度お試しください。",
  identityCenterUnavailable:
    "IAM Identity Center でこのセッションを開けませんでした。設定ページで接続を確認してから、もう一度お試しください。",
  noConnection:
    "この Profile の sso-session に対応する Provider がありません。設定ページで Provider を追加してください。",
  projectListUnreadable:
    "AWS のプロジェクトの一覧を読み込めませんでした。AWS にサインインしてから、もう一度押してください。",
  identityCenterAuthorizationStarted: (name: string) =>
    `IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると ${name} が開きます。`,
  sessionLimitReached:
    "AWS Console のセッション数が上限の 5 つに達しています（サインインしたセッションを含む）。どれかをサインアウトしてから切り替えてください。",
  switchUnauthorized:
    "切り替え元のセッションからはこのロールを引き受けられない、と AWS が応答しました。Profile の source_profile を確認するか、このロールを引き受けられるセッションを開いてください。",
  endpointUnanswered:
    "AWS から切り替えの応答がありませんでした。ネットワークを確認して、もう一度お試しください。",
  multiSessionRequiredNotice:
    "AWS Console のマルチセッションが無効です。有効にするまでロールを切り替えられません。",
  multiSessionRequired:
    "AWS Console のマルチセッションが無効なため、切り替えませんでした。設定ページの「セッションの詳細」から有効にしてください。",
  nativeFormFailure:
    "ロールを切り替えられませんでした。AWS の画面で切り替えてください。",
  observationsLoaded: "セッションの一覧を読み込みました。",
  noObservedSessions: "開いているセッションはありません。",
  unknown: "不明",
  unmatchedIdentity: "Profile を特定できないセッション",
  sessionHere: "表示中のタブ",
  shareConsoleUrl: "共有 URL をコピー",
  shareConsoleUrlCopied:
    "共有用の URL をコピーしました。受け取った人は、自分のセッションでこのページを開けます。",
  shareConsoleUrlFailure: (url: string) =>
    `クリップボードに書き込めませんでした。この URL を手でコピーしてください: ${url}`,
  deadEndChooseRole: "このリンクを開くロールを右から選んでください",
  returnToBasis: "スイッチバック",
  returnToBasisHelp: "ロールを抜けて、切り替える前の状態に戻ります。",
  returnToBasisFailure:
    "スイッチバックできませんでした。AWS Console のメニューからスイッチバックしてください。",
  sessionMatchConfidence: {
    confirmed: "確認済み",
    "unique-inferred": "推定",
  },
  sessionLoading: "セッションの一覧を読み込んでいます…",
  sessionFailure:
    "セッションの一覧を読み込めません。AWS Console のアカウントメニューを使ってください。",
  sessionFallback: "AWS Console のタブから直接操作できます。",
  nativeEnableGuidance:
    "AWS の画面でマルチセッションを有効にしてから、一覧を更新してください。",
  nativeEnableFallback:
    "AWS Console のアカウントメニューを開き、マルチセッションを有効にしてください。",
  verifyingNative: "AWS の画面を確認しています…",
  configurationLoading: "設定を読み込んでいます…",
  configurationLoaded: "設定を読み込みました。",
  configurationUnreadable:
    "保存済みの設定を読み込めませんでした。少し待ってから開き直してください。Profile は消えていません。",
  configurationUnable: "設定を読み込めません。",
  activeRevision: (revision: number, mode: string) =>
    `有効なリビジョン ${revision} · ${mode} モード`,
  noActiveRevision: "有効なリビジョンはありません",
  sameAccountDialogTitle: "同じアカウントの別ロールです",
  sameAccountDialogMessage:
    "いま見ているセッションを閉じて移りますか。移ると、開いているページは新しいセッションに引き継がれ、セッションの数は増えません。「追加して開く」を選ぶと、別のセッションとして開きます。",
  sameAccountDialogRemember: "この選択を記憶する",
  sameAccountDialogRememberHelp: "あとで設定ページから変えられます。",
  sameAccountDialogAdd: "追加して開く",
  sameAccountDialogMove: "閉じて移る",
};
