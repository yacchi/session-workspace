import type { PopupCopy } from "../en/popup";

export const popupCopyJa: PopupCopy = {
  openSettings: "設定ページを開く",
  statusConnectedFor: (span: string) => `接続済み（あと ${span}）`,
  statusPortalBroken: "ポータルの API が使えません（設定ページで切替）",
  statusConnecting: "接続中…",
  statusAuth: "認可切れ（ロールを押すと承認します）",
  statusAuthPortal: "サインインが必要（ロールを押すとサインインします）",
  statusNotConnected: "未接続（設定ページで Connect を押してください）",
  statusFetchFailed: "設定の取得に失敗",
  statusProjectSignedOut: "プロジェクトにサインインしていません",
  statusUnreadable: "状態を取得できません",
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
  sessionWorkspace: "セッションワークスペース",
  refreshSessions: "セッションの観測を更新",
  nativeMultiSession: "AWS のマルチセッション設定を開く",
  lifecycleTitle: "セッションのライフサイクル",
  noActiveConfiguration: "有効な設定はありません",
  pasteConfiguration:
    "有効な設定はありません。設定ページで INI を貼り付けるか、Provider から Fetch してください。",
  noMatchingProfiles: "一致する利用可能な Profile はありません。",
  hiddenUntilSearch: (count: number) =>
    `検索すると ${count} 件の Profile が出ます。`,
  currentAccountGroup: (account: string) => `このアカウント (${account})`,
  otherAccountsGroup: "他のアカウント",
  switchProfile: (name: string) => `${name} にロールを切り替える`,
  enterSession: (name: string) => `${name} のセッションを開く`,
  switchAlreadyStarting: (name: string) =>
    `${name} への切り替えを開始中です。完了するまでお待ちください。`,
  sessionRemaining: (span: string) => `残り ${span}`,
  sessionParentClosed: "切り替え元のセッションは開いていません",
  sessionInferredProfile: "推定",
  sessionInferredProfileHelp:
    "この Profile は現在の設定から一意に定まりました。切り替えの記録から確認できたものではありません。",
  runningSessionsGroup: "開いているセッション",
  nativeFallback: (code: string) =>
    `AWS の標準画面または手動操作が必要です: ${code}。`,
  manualSwitchRole:
    "AWS の Switch Role を手動で開き、Source、アカウント、IAM ロールを確認してください。",
  switchSubmitted: "AWS Console でロールの切り替えを送信しました。",
  switchSubmittedInNewTab:
    "対象の AWS Console タブがなかったため、新しい Console タブを開いてそこで切り替えを送信しました。",
  noConsoleTab:
    "AWS Console のページを開けませんでした。Console を開いてからもう一度お試しください。",
  noSourceSession:
    "切り替え元のセッションが開いていません。マルチセッションでは切り替えはそのセッションからしか行えないため、切り替え元のタブを開いてからもう一度お試しください。",
  identityCenterUnavailable:
    "Identity Center から発行できませんでした。Identity Center への接続を確認してから、もう一度お試しください。",
  noConnection:
    "この Profile の sso-session に接続（Provider）がありません。設定ページの Provider で追加してください。",
  projectListUnreadable:
    "AWS のプロジェクトの一覧を読めませんでした。AWS にサインインしてから押してください。",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center へのサインインが必要なため、承認用のウィンドウを開きました。そこで承認すると ${name} が開きます。`,
  sessionLimitReached:
    "AWS の同時セッション数が上限に達しています(サインイン中のものを含めて 5 件)。どれか 1 つをサインアウトしてから切り替えてください。",
  switchUnauthorized:
    "この切り替え元のセッションでは、そのロールを引き受けられないと AWS が回答しました。Profile の source_profile を確認するか、引き受けられるセッションを開いてからお試しください。",
  endpointUnanswered:
    "AWS に切り替えを要求しましたが応答がありませんでした。ネットワークを確認して、もう一度お試しください。",
  multiSessionRequiredNotice:
    "この AWS Console はマルチセッションが無効です。この拡張機能はマルチセッションを前提としているため、有効にするまでロールの切り替えはできません。",
  multiSessionRequired:
    "この AWS Console はマルチセッションが無効です。この拡張機能はマルチセッションを前提としているため、切り替えを行いません。設定ページの「セッションの詳細」から AWS の設定を開き、有効にしてください。",
  nativeFormFailure:
    "ロールの切り替えを送信できません。AWS の標準画面を使用してください。",
  observationsLoaded: "セッションの観測を読み込みました。",
  noObservedSessions: "観測されたセッションはありません。",
  unknown: "不明",
  unmatchedIdentity: "未一致またはあいまいな AWS アイデンティティ",
  sessionHere: "表示中のタブ",
  shareConsoleUrl: "共有 URL をコピー",
  shareConsoleUrlCopied:
    "スロットを除いた URL をコピーしました。相手のセッションに合わせて AWS が振り分けます。",
  shareConsoleUrlFailure: (url: string) =>
    `クリップボードに書き込めませんでした。この URL を手でコピーしてください: ${url}`,
  deadEndChooseRole: "このリンクを開くロールを右から選んでください",
  returnToBasis: "基点へ戻る",
  returnToBasisHelp:
    "ロールを抜けて、そのロールを引き受けた元の身元へ戻ります。",
  returnToBasisFailure:
    "基点へ戻れませんでした。AWS Console のスイッチバックを使用してください。",
  sessionMatchConfidence: {
    confirmed: "確認済み",
    "unique-inferred": "一意に推定",
  },
  sessionLoading: "セッションの観測を読み込んでいます…",
  sessionFailure:
    "セッションを観測できません。AWS の標準メニューを使用してください。",
  sessionFallback: "対応する AWS Console タブで手動操作できます。",
  nativeEnableGuidance:
    "AWS の標準操作でマルチセッションを有効にしてから更新してください。",
  nativeEnableFallback:
    "AWS の標準アカウントメニューを開き、マルチセッションを手動で有効にしてください。",
  verifyingNative: "AWS の標準画面を確認しています…",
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
    "いま見ているセッションを閉じて移りますか。移ると、開いているページはそのまま新しいセッションへ運ばれ、セッション数は増えません。追加を選ぶと、これまでどおり別のセッションとして開きます。",
  sameAccountDialogRemember: "この選択を記憶する",
  sameAccountDialogRememberHelp: "あとで設定ページから変えられます。",
  sameAccountDialogAdd: "追加して開く",
  sameAccountDialogMove: "閉じて移る",
};
