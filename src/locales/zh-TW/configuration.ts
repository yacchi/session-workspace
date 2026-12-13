import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyZhTW: ConfigurationCopy = {
  renewBeforeMinutesLabel: "到期前幾分鐘要更新",
  renewBeforeMinutesHelp:
    "工作階段的時長由 AWS 決定。這裡決定要在到期前多久更新。",
  renewalNoticeSecondsLabel: "顯示秒數",
  renewalNoticeSecondsHelp: "設為 0 則會一直顯示，直到您關閉為止。",
  autoRefreshLabel: "自動 Fetch 間隔",
  autoRefreshHelp: "所有 Provider 的設定最多可以過時多久。",
  autoRefreshDetail:
    "實際的 Fetch 會在即將使用擴充功能時進行：開啟 AWS Console 分頁、開啟彈出式視窗或開啟設定頁面時，而且只針對已逾期的 Provider。沒有人使用時，不會進行任何 Fetch。",
  autoRefreshNames: {
    "0": "關閉",
    "15": "15 分鐘",
    "60": "1 小時",
    "360": "6 小時",
    "1440": "24 小時",
  },
  effectiveIntro:
    "實際正在使用的 Profile：所有已啟用的 Provider 與手動設定，經過指令碼處理後的結果。未列在此處的 Profile 不會被使用。",
  effectiveRefresh: "重新整理",
  effectiveEmpty: "尚未有使用中的設定。請從 Provider Fetch，或啟用手動設定。",
  effectiveRevision: (revision: string) => `設定修訂版本 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `可切換的 Profile ${usable} 個 / 共 ${total} 個`,
  effectiveNotSwitchable:
    "沒有可用於切換的 Profile：使用此設定無法切換任何角色。",
  effectiveFilter: "篩選 Profile",
  effectiveColumnsSummary: "顯示的欄位",
  effectiveFilterHelp:
    "依 Profile 名稱、帳戶、角色、出處與標籤進行比對。以空格分隔多個詞時，必須全部符合。",
  effectiveFilterEmpty: "沒有符合篩選條件的 Profile。",
  effectiveNoProfiles:
    "指令碼處理後沒有留下任何 Profile。請檢查取得的內容，或指令碼的篩選邏輯。",
  columnProfile: "Profile",
  columnDisplay: "顯示名稱",
  columnAccountRole: "帳戶 / 角色",
  columnAccountName: "帳戶名稱",
  columnColor: "color",
  columnTags: "標籤",
  columnOrigin: "出處",
  columnRenew: "自動續期",
  columnUses: "使用次數",
  columnUsesHelp: "此裝置上從彈出式視窗切換的次數",
  columnUsable: "可用性",
  effectiveOriginManual: "手動設定",
  effectiveOriginDerived: "由指令碼產生",
  effectiveOriginMultiple: (names: string) => `多個 Provider：${names}`,
  effectiveOriginUnknown: (id: string) => `未知的 Provider (${id})`,
  effectiveRenewOn: "開啟",
  effectiveRenewOff: "關閉",
  effectiveUsable: "可用",
  effectiveUnusable: "不可用",
  effectiveBase: "基礎 Profile（非切換目標）",
  effectiveSortBy: (column: string) => `依 ${column} 排序`,
  effectiveResizeColumn: (column: string) => `調整欄位 ${column} 的寬度`,
  effectiveResetWidths: "重設欄位寬度",
  effectiveShowAll: (shown: string, total: string) =>
    `顯示 ${shown} 個。顯示全部 ${total} 個`,
  effectiveNoColor: "未設定 color",
  effectiveColorOwn: "自身",
  effectiveFromTag: (tag: string) => `來自標籤 ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（來自標籤 ${tag}）`,
  effectiveNoAccountName: "沒有帳戶名稱",
  effectiveNoDisplayName: "沒有顯示名稱",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "未關聯 Profile 的診斷",
  effectiveFailed: "無法讀取實際使用的設定。",
  scriptSavedWithProvider:
    "JavaScript 會把取得的內容與您自行輸入的內容轉換為切換角色用的 Profile，並決定彈出式視窗的外觀。轉換由 pipeline 負責：所有 Source 都會經過它，因此上色、篩選與顯示名稱都在這裡決定。選用的 controls 與 visibleProfiles 決定彈出式視窗的控制項與列出的 Profile。它屬於 Provider 定義，由所有 Provider 共用，不會各自持有。已為您安裝預設指令碼。",
  manualHelp:
    "貼上 INI 後啟用。可以原樣貼上 AESR 格式的 INI。這不是 Provider 之一，而是與 Provider 並列、隨時可用的設定。貼在這裡的內容會與所有已啟用的 Provider 一起經過指令碼處理，並納入實際使用的設定。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "啟用設定",
  manualDiagnosticLine: (line: string) => `第 ${line} 行：`,
  manualValidating: "正在驗證設定…",
  manualActivated: "已啟用設定。",
  manualRejected: "設定已被拒絕。",
  manualNoUsableProfile:
    "沒有可啟用的 Profile。只有 [sso-session] 無法啟用，請加入一個使用它的 [profile …] 區段。",
  manualFailed: "啟用設定失敗。",
  fieldInvalid: (label: string) => `${label} 的值無效。`,
  originsRevoked: "已登入，但此連線未獲准連線至 AWS。請按 Connect 重新允許。",
  notConnectedYet: "尚未連線。按下 Connect 時，會要求允許連線至 AWS 並登入。",
  diagnosticsTitle: "診斷",
  diagnosticsClear: "清除診斷",
  diagnosticsRefresh: "重新整理診斷",
  diagnosticsEmpty: "沒有診斷事件。",
  rejectionTitle: "被拒絕的設定詳細資料",
  rejectionEmpty: "沒有被拒絕的設定。",
  severityLabel: (severity: string) =>
    ({ error: "錯誤", warning: "警告", info: "資訊" })[
      severity.toLowerCase()
    ] ?? "診斷",
  sectionStorage: "設定同步",
  storageIntro:
    "選擇設定只保留在此瀏覽器，或透過 Chrome sync 同步到您的其他裝置。此選擇屬於此 Chrome 設定檔，本身不會被同步。",
  storageSynced:
    "會同步的項目：Provider 定義、顯示設定、手動設定（INI）與指令碼。",
  storageNotSynced:
    "不會同步的項目：授權執行狀態（存取權杖、OIDC 用戶端密碼、AWS 臨時憑證）、診斷、工作階段登錄、待處理的轉換、自動續期狀態、授權視窗的位置、此頁面上次開啟的設定區段，以及從 S3 取得的設定（會依其定義重新取得）。",
  storageMode: "儲存位置",
  storageModeNames: {
    local: "僅限此瀏覽器",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "使用 Chrome sync 時，上方的設定會套用到登入同一個 Chrome 設定檔的每一台裝置。",
  storageApply: "變更儲存位置",
  storageSwitchedToSync: "已切換為 Chrome sync。目前的設定已上傳。",
  storageSwitchedToLocal:
    "已切換為僅限此瀏覽器。同步的值已複製到此處，之後不再寫入同步。同步的副本仍保留，讓您的其他裝置可以繼續運作。",
  storageSwitchFailed: "變更儲存位置失敗。",
  storageBudgetTitle: "同步使用量",
  storageBudgetItem: "項目",
  storageBudgetSize: "壓縮後大小",
  storageBudgetState: "狀態",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `已使用合計 ${used}，上限 ${budget}（Chrome sync 限制 ${quota}）`,
  storageItemNames: {
    "configuration.manualIni": "手動設定（INI）",
    "configuration.script": "指令碼",
    "configuration.provider.settings": "Provider 定義",
    "settings.ui": "顯示設定",
  },
  storageStateNames: {
    synced: "已同步",
    "local-mode": "僅限此瀏覽器",
    pending: "尚未寫入同步（並非空間問題）",
    "too-large": "過大，無法同步；保留在本機",
    "quota-exceeded": "同步空間已滿；保留在本機",
    absent: "未設定",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同步區域已滿，因此保留在本機（合計 ${used} / ${budget}）。佔用空間的是 ${filled}。`,
  storageQuotaNothingStored:
    "沒有此擴充功能的任何項目（其他程式正在使用同步區域）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `部分項目無法同步，僅儲存在此瀏覽器：${detail}`,
  storageRemoteChanged:
    "設定已在其他裝置上變更，因此此頁面已重新整理為最新內容。",
  storageLocalTitle: "僅保留在此裝置上的項目",
  storageLocalSource: "取得的 Source 資料",
  storageLocalCache: "指令碼產生的設定（快取）",
  storageLastRun: (when: string) => `指令碼上次執行時間：${when}`,
  storageNeverRun: "指令碼尚未執行。",
  storageCacheStale: (code: string, when: string) =>
    `自 ${when} 起指令碼持續失敗（${code}）。目前使用的設定是最後一次成功時的結果。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "儲存",
  scriptUnsaved: "有未儲存的變更。儲存之前不會生效。",
  scriptSaveNeedsTrial:
    "請先執行「不儲存先試執行」。指令碼必須先在您的實際 Source 上證明可以運作，才會被安裝。",
  scriptRestoreDefault: "還原為預設",
  scriptRestoreDefaultHelp:
    "捨棄您的編輯內容，並還原為擴充功能隨附的預設指令碼。",
  scriptRestoreConfirm: "要捨棄編輯器中的指令碼並還原為預設值嗎？",
  scriptIsDefault: "目前仍是預設指令碼。",
  scriptTypesTitle: "型別參考",
  scriptTypesHelp:
    "指令碼接收的 Source 與回傳的 Profile 格式。這是擴充功能隨附的原始檔案，因此將它複製到指令碼旁邊，編輯器就能使用相同的型別。",
  scriptTypesFile: (path: string) => `隨附於 ${path}`,
  assistantEntry: "使用 AI 撰寫",
  assistantTarget: (name: string) => `請求對象：${name}`,
  aiMessageHelp:
    "按下「請 AI 代理程式協助」後，會複製一則請求訊息供代理程式貼上，而此頁面會回應代理程式的詢問。代理程式會讀取目前的設定，並以具體範例詢問您想要什麼，請在那裡回答。代理程式可以檢查並預覽提議的手動設定與指令碼（以您實際的輸入進行）、顯示其提議內容，並重新 Fetch Provider。只有在「讓 AI 也能採用」開啟時，它才能採用自己的提議；否則，提議在您自行採用之前，絕不會被儲存或啟用。按下「複製訊息」會建立一則附有型別、目前指令碼與輸入結構的訊息，供 Claude Code 或 claude.ai 等 AI 使用。",
  aiMessageIncludeValues: "包含實際的輸入值",
  aiMessageValuesOff:
    "僅包含 Source 的種類與數量，以及手動設定與實際使用設定的結構與數量。金鑰名稱只包含常見的金鑰（AWS 設定金鑰與此擴充功能自己的金鑰）；其他金鑰只計算數量，不列出名稱。Profile 名稱與值、預覽失敗的詳細資料，以及診斷的文字都不會包含。代理程式收到的預覽結果與內容也遵循相同規則。目前的指令碼會照原樣包含。複製的訊息以及代理程式收到的內容，會傳送到您貼上的外部服務。",
  aiMessageValuesOn:
    "帳戶 ID、角色名稱、start URL 與 Profile 名稱等實際值，以及手動設定的內容，會包含在訊息中，也會包含在代理程式收到的結果中。複製的訊息與那些結果會傳送到您貼上的外部服務。",
  aiMessageCopy: "複製訊息",
  aiMessageCopied: "已複製訊息。",
  aiMessageCopyFailed: "無法複製訊息。",
  aiAgentButton: "請 AI 代理程式協助",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "等待中：請求已複製。請貼到 AI 代理程式中。（在 AI 啟動橋接程式（serve）之前，主控台出現連線失敗屬正常現象。）",
  aiAgentConnected: (kind: string) => `已連線。最後的請求：${kind}。`,
  aiAgentIdle:
    "與橋接程式（serve）的連線已中斷。請要求 AI 確認 serve 是否正在執行；若已停止，請重新啟動。",
  aiAgentKinds: {
    context: "讀取內容",
    inspect: "輸入檢查",
    preview: "預覽執行",
    refresh: "Provider 重新整理",
    apply: "採用",
  },
  aiAgentStopped: "已停止。",
  aiAgentExpired: (minutes: number) =>
    `已在 ${minutes} 分鐘無活動後結束。請按「繼續等候」以繼續。`,
  aiAgentReplaced: "已由新的請求取代。",
  aiAgentResume: "繼續等候",
  aiAgentResumed: "已重新開始等候。",
  aiAgentReloaded:
    "此頁面已重新載入，因此目前沒有在等候。請按「繼續等候」以沿用同一則請求繼續；不需要貼上新的請求。",
  aiAgentRefused:
    "在此連接埠回應的程式拒絕了此頁面，或無法證明它是此請求的橋接程式。它可能是舊請求的橋接程式，也可能是其他程式。請將新的請求交給 AI，或確認 AI 使用的請求是最新的。",
  aiAgentCopyFailed: "無法複製請求，因此沒有代理程式在等候。",
  aiAgentPendingTitle: "AI 的提議（尚未採用）",
  aiAgentPendingNote:
    "採用時會啟用手動設定、儲存設定與 Provider，並儲存指令碼，套用與您自行儲存時相同的檢查。採用 Provider 時，可能會要求允許存取其 Source。全部採用時，會先處理手動設定，然後依序處理設定、Provider 與指令碼。",
  aiProposalItems: {
    manualIni: "手動設定",
    settings: "設定",
    providers: "Provider",
    script: "指令碼",
  },
  aiProposalDiff: (item: string) =>
    `${item}：與編輯器的差異（+ 為新增，- 為刪除）`,
  aiPlanDiff: (item: string) =>
    `${item}：與目前值的差異（+ 為新增，~ 為變更，- 為刪除）`,
  aiSettingsNone: "沒有任何設定會變更。",
  aiProvidersNone: "沒有 Provider 被新增、刪除或變更。",
  aiProvidersEffect:
    "採用後，在重新 Fetch Provider 之前，實際使用的設定不會改變。採用本身不會進行 Fetch。",
  aiPlanFailed: (code: string) => `未通過檢查：${code}`,
  aiPlanUnavailable: "無法計算與目前值的差異。",
  aiProposalSame: "與編輯器相同。",
  aiEffectiveTitle: "實際使用的設定如何變化",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount}（可用 ${before.usableCount} → ${after.usableCount}）`,
  aiEffectiveNone: "沒有 Profile 被新增、刪除或變更。",
  aiEffectiveUnavailable: "無法計算此變化。",
  aiAdoptItem: {
    manualIni: "採用手動設定",
    settings: "採用設定",
    providers: "採用 Provider",
    script: "採用指令碼",
  },
  aiAdoptAll: "全部採用",
  aiAdopting: "採用中…",
  aiAdopted: (item: string) => `已採用${item}。`,
  aiAdoptFailed: (item: string, reason: string) => `${item}未能採用：${reason}`,
  aiAdoptSkipped: (item: string) => `由於手動設定未能採用，因此未採用${item}。`,
  aiAgentDiscard: "捨棄",
  aiSignInRequest: (name: string) =>
    `AI 正在等待您登入「${name}」，以重新取得。`,
  aiSignInButton: "登入",
  aiDelegateLabel: "讓 AI 也能採用",
  aiDelegateNote:
    "開啟期間，AI 可以不經我的確認就採用提議。需要我尚未授予權限的 Provider 會被保留為待處理。新增或刪除 Provider，以及變更 Provider 的讀取來源（種類、Source、S3 位置、IAM Identity Center 執行個體或端點），AI 永遠不會採用；這些會保持待處理，直到我自行採用。連線結束或中斷時會自動關閉，且不會儲存。",
  aiAgentActed: (message: string) => `AI 已執行：${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}需要您尚未授予的存取權限，因此已保留為待處理。請按「採用 Provider」以繼續。`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}：新增、刪除或變更 Provider 的讀取來源需要您自行採用，因此已保留為待處理。請按「採用 Provider」以繼續。`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI 已重新 Fetch Provider（${total} 個中有 ${succeeded} 個成功）。`,
  previewRun: "不儲存先試執行",
  previewResultsTitle: "試執行結果",
  previewNoProfiles:
    "此次執行沒有產生任何 Profile。請檢查指令碼的篩選邏輯，或 Source 實際包含的內容。",
  previewRunning: "正在執行預覽…",
  previewNotSaved:
    "這是預覽。指令碼未被安裝，目前使用中的設定、快取與 Fetch 狀態均未變更。",
  previewSucceeded: "預覽執行完成。未儲存任何內容。",
  previewFailed: "預覽失敗。未儲存任何內容。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `沙箱回報：${detail}`,
  previewNoDetail: "沙箱除了代碼之外沒有回報任何內容。",
  previewSources: (names: string) => `使用的 Source：${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "需要使用者明確操作。",
    SCRIPT_SYNTAX_INVALID: "無法將指令碼編譯為函式（語法錯誤）。",
    SCRIPT_IMPORT_UNSUPPORTED: "指令碼無法使用 import、eval 與 Function。",
    SCRIPT_INPUT_OVERSIZED: "輸入超過大小上限。",
    SCRIPT_OUTPUT_INVALID: "回傳的結果格式無效。",
    SCRIPT_OUTPUT_OVERSIZED: "回傳的結果過大。",
    SCRIPT_NONDETERMINISTIC:
      "相同的輸入產生了不同的結果；指令碼必須具備可重現性。",
    SCRIPT_TIMEOUT:
      "執行超過 2 秒的時間上限，已停止。請檢查是否有無限迴圈或過重的處理。",
    SCRIPT_SANDBOX_UNAVAILABLE: "無法準備沙箱，因此未開始執行。",
    SCRIPT_HOST_UNAVAILABLE: "無法準備用來執行指令碼的頁面，因此未開始執行。",
    SCRIPT_MESSAGE_INVALID: "與沙箱的交換內容無效。",
    SCRIPT_CONTRACT_MISMATCH:
      "第一個引數是 Source 的集合；請讀取 sources[i].text。",
    SCRIPT_SAMPLE_FAILED: "針對範例輸入的執行失敗。",
    SCRIPT_RESULT_INVALID: "指令碼擲出例外，或其結果無法被讀取為設定。",
    CONFIGURATION_CHANGED: "執行期間，使用中的設定已變更。",
    CONFIRMATION_REQUIRED: "需要確認。",
    SCRIPT_SOURCE_MISSING: "此裝置尚無已取得的資料。請先從 Provider Fetch。",
  } as Record<string, string>,
  save: "儲存 Provider",
  connect: "Connect",
  reconnect: "重新連線",
  fetch: "Fetch",
  disconnect: "Disconnect",
  retryStatus: "重試",
  script: "指令碼",
  preview: "預覽範例",
  confirm: "確認並儲存",
  loading: "處理中…",
  success: "已完成。",
  empty: "沒有變更。",
  cancelled: "已取消。",
  failure: "操作失敗。",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "無法確認 AWS 存取入口網站的登入。請登入後再按一次。",
    PORTAL_WINDOW_REFUSED: "無法開啟 AWS 存取入口網站的視窗。",
    PORTAL_API_BROKEN:
      "AWS 存取入口網站的 API 回傳了非預期的回應（可能是 AWS 端的變更）。您可以在設定頁面暫時切換為 OIDC 方式。",
  },
};
