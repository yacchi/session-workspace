import type { PopupCopy } from "../en/popup";

export const popupCopyZhTW: PopupCopy = {
  openSettings: "開啟設定頁面",
  statusConnectedFor: (span: string) => `已連線（剩餘 ${span}）`,
  statusPortalBroken: "Portal API 無法使用（請在設定頁面切換）",
  statusConnecting: "連線中…",
  statusAuth: "授權已過期（按下角色即可重新授權）",
  statusAuthPortal: "需要登入（按下角色即可登入）",
  statusNotConnected: "未連線（請在設定頁面按下 Connect）",
  statusFetchFailed: "取得設定失敗",
  statusProjectSignedOut: "尚未登入專案",
  statusUnreadable: "無法取得狀態",
  searchProfiles: "搜尋可用的 Profile",
  searchPlaceholder: "Profile、角色或帳戶",
  profileOrderLabel: "排序",
  profileOrderNames: {
    name: "依名稱",
    usage: "最常使用",
    priority: "依 sws_priority 排序",
  } as Record<string, string>,
  tagFilterLabel: "依標籤篩選",
  initialSelection: "初始選取",
  sessionDetails: "工作階段詳細資料",
  sessionWorkspace: "工作階段工作區",
  refreshSessions: "重新整理工作階段觀測",
  nativeMultiSession: "開啟原生多重工作階段控制項",
  lifecycleTitle: "工作階段生命週期",
  noActiveConfiguration: "沒有有效的設定",
  pasteConfiguration:
    "沒有有效的設定。請在設定頁面貼上 INI 檔案，或從 Provider 取得。",
  noMatchingProfiles: "沒有符合的可用 Profile。",
  hiddenUntilSearch: (count: number) => `搜尋後會顯示 ${count} 個 Profile。`,
  currentAccountGroup: (account: string) => `此帳戶（${account}）`,
  otherAccountsGroup: "其他帳戶",
  switchProfile: (name: string) => `將角色切換為 ${name}`,
  enterSession: (name: string) => `前往 ${name} 的工作階段`,
  switchAlreadyStarting: (name: string) =>
    `正在開始切換到 ${name}。請等待完成。`,
  sessionRemaining: (span: string) => `剩餘 ${span}`,
  sessionParentClosed: "切換來源的工作階段未開啟",
  sessionInferredProfile: "推斷",
  sessionInferredProfileHelp:
    "此 Profile 是目前生效設定中唯一符合此身分的項目。並非由已記錄的切換所確認。",
  runningSessionsGroup: "開啟中的工作階段",
  nativeFallback: (code: string) => `需要原生或手動備援：${code}。`,
  manualSwitchRole:
    "請手動開啟 AWS Switch Role，並確認 Source、帳戶與 IAM 角色。",
  switchSubmitted: "已在 AWS Console 中送出角色切換。",
  switchSubmittedInNewTab:
    "沒有開啟中的 AWS Console 分頁，因此已開啟一個新分頁，並在其中送出角色切換。",
  noConsoleTab: "無法開啟 AWS Console 頁面。請開啟 Console 後再試一次。",
  noSourceSession:
    "進行此切換的工作階段未開啟。多重工作階段的 Console 只會接受來自該工作階段的切換，因此請開啟其分頁後再試一次。",
  identityCenterUnavailable:
    "Identity Center 無法發行此工作階段。請檢查 Identity Center 連線後再試一次。",
  noConnection:
    "此 Profile 的 sso-session 沒有連線（Provider）。請在設定頁面的 Provider 下新增。",
  projectListUnreadable: "無法讀取您的 AWS 專案清單。請登入 AWS 後再按一次。",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center 需要您登入，因此已開啟授權視窗。請在該視窗中授權，之後 ${name} 會開啟。`,
  sessionLimitReached:
    "AWS 已達同時工作階段數上限（五個，包含您登入時使用的那個）。請登出其中一個後再切換。",
  switchUnauthorized:
    "AWS 回覆：進行此切換的工作階段可能無權擔任該角色。請檢查 Profile 的 source_profile，或開啟可以擔任該角色的工作階段。",
  endpointUnanswered:
    "AWS 未回應此切換。這不是拒絕，拒絕會迅速且以文字回覆，因此請檢查連線後再試一次。",
  multiSessionRequiredNotice:
    "此 AWS Console 已停用多重工作階段。本擴充功能需要此功能，因此在啟用前無法切換任何角色。",
  multiSessionRequired:
    "此 AWS Console 已停用多重工作階段。本擴充功能需要此功能，因此未進行切換。請從設定頁面的「工作階段詳細資料」開啟 AWS 控制項並啟用。",
  nativeFormFailure: "無法送出角色切換。請使用原生 AWS 流程。",
  observationsLoaded: "已載入工作階段觀測。",
  noObservedSessions: "未觀測到任何工作階段。",
  unknown: "未知",
  unmatchedIdentity: "未符合或不明確的 AWS 身分",
  sessionHere: "您目前所在的分頁",
  shareConsoleUrl: "複製分享網址",
  shareConsoleUrlCopied:
    "已複製不含槽位的網址。AWS 會將開啟此網址的人導向其各自的工作階段。",
  shareConsoleUrlFailure: (url: string) =>
    `無法寫入剪貼簿。請手動複製此網址：${url}`,
  deadEndChooseRole: "請從右側選擇角色，以開啟此連結",
  returnToBasis: "返回基點",
  returnToBasisHelp: "離開此角色，並返回擔任此角色前的身分。",
  returnToBasisFailure: "無法返回基點。請使用 Console 本身的切換返回功能。",
  sessionMatchConfidence: {
    confirmed: "已確認",
    "unique-inferred": "唯一推斷",
  },
  sessionLoading: "正在載入工作階段觀測…",
  sessionFailure: "工作階段觀測失敗；請使用原生 AWS 選單。",
  sessionFallback: "在支援的 AWS Console 分頁中可使用手動備援。",
  nativeEnableGuidance: "請使用原生 AWS 控制項啟用多重工作階段，然後重新整理。",
  nativeEnableFallback: "請開啟原生 AWS 帳戶選單，手動啟用多重工作階段。",
  verifyingNative: "正在驗證原生 AWS 介面…",
  configurationLoading: "正在載入設定…",
  configurationLoaded: "已載入設定。",
  configurationUnreadable:
    "無法讀取已儲存的設定。請稍候再重新開啟此視窗，未刪除任何內容。",
  configurationUnable: "無法載入設定。",
  activeRevision: (revision: number, mode: string) =>
    `有效的修訂版本 ${revision} · ${mode} 模式`,
  noActiveRevision: "沒有有效的修訂版本",
  sameAccountDialogTitle: "您所在帳戶的另一個角色",
  sameAccountDialogMessage:
    "要關閉您正在看的工作階段並前往該處嗎？您開啟的頁面會帶到新的工作階段，工作階段數不會增加。選擇並排開啟則會和以前一樣另外開啟。",
  sameAccountDialogRemember: "記住此選擇",
  sameAccountDialogRememberHelp: "之後可在設定頁面變更。",
  sameAccountDialogAdd: "並排開啟",
  sameAccountDialogMove: "關閉並前往",
};
