import type { PopupCopy } from "../en/popup";

export const popupCopyZhTW: PopupCopy = {
  openSettings: "開啟設定頁面",
  statusConnectedFor: (span: string) => `已連線（剩餘 ${span}）`,
  statusPortalBroken: "AWS 存取入口網站無法使用（請在設定中變更連線方式）",
  statusConnecting: "連線中…",
  statusAuth: "登入已過期（選擇角色即可重新登入）",
  statusAuthPortal: "需要登入（選擇角色即可登入）",
  statusNotConnected: "未連線（請在設定頁面點選「連線」）",
  statusFetchFailed: "取得設定失敗",
  statusProjectSignedOut: "尚未登入專案",
  statusUnreadable: "無法取得狀態",
  statusUpdateRequired: "同步資料來自較新的版本。請更新擴充功能",
  portalOfferAdd: "可以將此入口網站新增為 Provider",
  searchProfiles: "搜尋可用的設定檔",
  searchPlaceholder: "設定檔、角色或帳戶",
  profileOrderLabel: "排序",
  profileOrderNames: {
    name: "依名稱",
    usage: "最常使用",
    priority: "依 sws_priority 排序",
  } as Record<string, string>,
  tagFilterLabel: "依標籤篩選",
  initialSelection: "初始選取",
  sessionDetails: "工作階段詳細資料",
  sessionWorkspace: "AWS 管理主控台工作階段",
  refreshSessions: "重新整理工作階段",
  nativeMultiSession: "開啟 AWS 多工作階段設定",
  lifecycleTitle: "工作階段生命週期",
  noActiveConfiguration: "沒有有效的設定",
  pasteConfiguration:
    "沒有有效的設定。請在設定頁面貼上 INI 檔案，或從 Provider 取得。",
  noMatchingProfiles: "沒有符合的可用設定檔。",
  hiddenUntilSearch: (count: number) => `搜尋後會顯示 ${count} 個設定檔。`,
  noProfileWithAllTags: "沒有同時具有所選全部標籤的設定檔。",
  matchesOutsideTags: (count: number) =>
    `所選標籤之外有 ${count} 個設定檔符合。`,
  currentAccountGroup: (account: string) => `此帳戶（${account}）`,
  otherAccountsGroup: "其他帳戶",
  switchProfile: (name: string) => `將角色切換為 ${name}`,
  enterSession: (name: string) => `前往 ${name} 的工作階段`,
  openingProfile: (name: string) => `正在開啟 ${name}…`,
  switchAlreadyStarting: (name: string) =>
    `正在開始切換到 ${name}。請等待完成。`,
  sessionRemaining: (span: string) => `剩餘 ${span}`,
  sessionParentClosed: "切換前的工作階段未開啟",
  sessionInferredProfile: "推斷",
  sessionInferredProfileHelp:
    "目前設定中唯一符合此工作階段的設定檔。未經已記錄的切換確認。",
  runningSessionsGroup: "開啟中的工作階段",
  nativeFallback: (code: string) =>
    `無法在此切換。請使用 AWS 管理主控台的「切換角色」（${code}）。`,
  manualSwitchRole:
    "請在 AWS 管理主控台開啟「切換角色」，並確認 Source、帳戶與 IAM 角色。",
  switchSubmitted: "已在 AWS 管理主控台中送出角色切換。",
  switchSubmittedInNewTab:
    "沒有開啟中的 AWS 管理主控台分頁，因此已開啟新分頁進行切換。",
  noConsoleTab: "無法開啟 AWS 管理主控台。請開啟主控台後再試一次。",
  noSourceSession: "切換來源的工作階段未開啟。請開啟其分頁後再試一次。",
  identityCenterUnavailable:
    "無法從 IAM Identity Center 取得憑證。請在設定頁面檢查其連線後再試一次。",
  noConnection:
    "此設定檔的 sso-session 沒有 Provider。請在設定頁面的 Provider 區段新增。",
  projectListUnreadable: "無法讀取您的 AWS 專案。請登入 AWS 後再試一次。",
  identityCenterAuthorizationStarted: (name: string) =>
    `已開啟 IAM Identity Center 的登入視窗。在該視窗中核准後，就會開啟 ${name}。`,
  sessionLimitReached:
    "AWS 最多允許同時開啟五個工作階段，包含您登入時使用的那個。請登出其中一個後再切換。",
  switchUnauthorized:
    "AWS 回覆：進行切換的工作階段無法擔任此角色。請檢查設定檔的 source_profile，或開啟可以擔任該角色的工作階段。",
  endpointUnanswered: "AWS 未回應此切換。請檢查網路後再試一次。",
  multiSessionRequiredNotice:
    "此 AWS 管理主控台已停用多工作階段。請啟用後再切換角色。",
  multiSessionRequired:
    "此 AWS 管理主控台已停用多工作階段，因此未切換角色。請在設定頁面開啟「工作階段詳細資料」，並啟用多工作階段。",
  nativeFormFailure: "無法送出角色切換。請使用 AWS 管理主控台的「切換角色」。",
  observationsLoaded: "已載入工作階段。",
  noObservedSessions: "沒有開啟中的工作階段。",
  unknown: "未知",
  unmatchedIdentity: "沒有符合的設定檔",
  sessionHere: "您目前所在的分頁",
  shareConsoleUrl: "複製分享網址",
  shareConsoleUrlCopied: "已複製網址。開啟此網址的人會進入各自的工作階段。",
  shareConsoleUrlFailure: (url: string) =>
    `無法複製到剪貼簿。請手動複製此網址：${url}`,
  deadEndChooseRole: "請從右側選擇角色，以開啟此連結",
  returnToBasis: "切換回",
  returnToBasisHelp: "離開此角色，回到您登入時使用的使用者或角色。",
  returnToBasisFailure: "無法切換回。請使用 AWS 管理主控台的「切換回」。",
  sessionMatchConfidence: {
    confirmed: "已確認",
    "unique-inferred": "推斷",
  },
  sessionLoading: "正在載入工作階段…",
  sessionFailure: "無法載入工作階段。請使用 AWS 管理主控台的帳戶選單。",
  sessionFallback: "可以在 AWS 管理主控台分頁中手動切換角色。",
  nativeEnableGuidance: "請在 AWS 管理主控台啟用多工作階段，然後重新整理。",
  nativeEnableFallback:
    "請開啟 AWS 管理主控台的帳戶選單，在其中啟用多工作階段。",
  verifyingNative: "正在檢查 AWS 管理主控台…",
  configurationLoading: "正在載入設定…",
  configurationLoaded: "已載入設定。",
  configurationUnreadable:
    "無法讀取已儲存的設定。請稍候再重新開啟此視窗。未刪除任何內容。",
  configurationUnable: "無法載入設定。",
  activeRevision: (revision: number, mode: string) =>
    `有效的修訂版本 ${revision} · ${mode} 模式`,
  noActiveRevision: "沒有有效的修訂版本",
  sameAccountDialogTitle: "此帳戶中的另一個角色",
  sameAccountDialogMessage: "要關閉此工作階段並在其位置開啟該角色嗎？",
  sameAccountDialogRemember: "記住此選擇",
  sameAccountDialogRememberHelp: "之後可在設定頁面變更。",
  sameAccountDialogAdd: "並排開啟",
  sameAccountDialogMove: "關閉並前往",
};
