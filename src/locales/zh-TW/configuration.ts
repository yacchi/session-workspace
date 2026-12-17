import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyZhTW: ConfigurationCopy = {
  renewBeforeMinutesLabel: "到期前幾分鐘自動續期",
  renewBeforeMinutesHelp:
    "工作階段何時到期由 AWS 決定。請選擇要在到期前幾分鐘續期。",
  renewalNoticeSecondsLabel: "顯示秒數",
  renewalNoticeSecondsHelp: "設為 0 則會一直顯示，直到您關閉為止。",
  autoRefreshLabel: "自動取得間隔",
  autoRefreshHelp: "再次取得前等待的時間。適用於所有 Provider。",
  autoRefreshDetail:
    "只會取得已超過間隔的 Provider，而且只在您開啟 AWS 管理主控台分頁、彈出式視窗或設定頁面時取得。這些都沒有開啟時，不會取得。",
  autoRefreshNames: {
    "0": "關閉",
    "15": "15 分鐘",
    "60": "1 小時",
    "360": "6 小時",
    "1440": "24 小時",
  },
  effectiveIntro:
    "目前使用中的設定檔：所有已啟用的 Provider 與組態檔案經指令碼處理後的結果。未列在此處的設定檔不會被使用。",
  effectiveRefresh: "重新整理",
  effectiveEmpty: "尚未有使用中的設定。請從 Provider 取得，或啟用組態檔案。",
  effectiveRevision: (revision: string) => `設定修訂版本 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `可切換的設定檔 ${usable} 個 / 共 ${total} 個`,
  effectiveNotSwitchable: "沒有可切換的設定檔，因此使用此設定無法切換角色。",
  effectiveFilter: "篩選設定檔",
  effectiveColumnsSummary: "顯示的欄位",
  effectiveFilterHelp:
    "依設定檔名稱、帳戶、角色、Provider 與標籤篩選。以空格分隔多個詞，只會顯示全部符合的設定檔。",
  effectiveFilterEmpty: "沒有符合篩選條件的設定檔。",
  effectiveNoProfiles:
    "指令碼沒有回傳任何設定檔。請檢查取得的內容，或指令碼篩選設定檔的方式。",
  columnProfile: "設定檔",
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
  effectiveOriginManual: "組態檔案",
  effectiveOriginDerived: "由指令碼產生",
  effectiveOriginMultiple: (names: string) => `多個 Provider：${names}`,
  effectiveOriginUnknown: (id: string) => `未知的 Provider (${id})`,
  effectiveRenewOn: "開啟",
  effectiveRenewOff: "關閉",
  effectiveUsable: "可用",
  effectiveUnusable: "不可用",
  effectiveBase: "基礎設定檔（非切換目標）",
  effectiveSortBy: (column: string) => `依 ${column} 排序`,
  effectiveResizeColumn: (column: string) => `調整欄位 ${column} 的寬度`,
  effectiveResetWidths: "重設欄位寬度",
  effectiveShowAll: (shown: string, total: string) =>
    `顯示 ${shown} 個。顯示全部 ${total} 個`,
  effectiveNoColor: "未設定 color",
  effectiveColorOwn: "在設定檔中設定",
  effectiveFromTag: (tag: string) => `來自標籤 ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（來自標籤 ${tag}）`,
  effectiveNoAccountName: "沒有帳戶名稱",
  effectiveNoDisplayName: "沒有顯示名稱",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "未關聯設定檔的診斷",
  effectiveFailed: "無法讀取實際使用的設定。",
  scriptSavedWithProvider:
    "這段 JavaScript 會根據取得的內容與組態檔案產生切換角色用的設定檔，並決定彈出式視窗顯示的內容。顏色、篩選與顯示名稱在這裡變更。所有 Provider 共用一個指令碼。一開始為預設指令碼。",
  manualHelp:
    "以 INI 寫成的設定（與預設不同的項目）、IAM Identity Center 的 Provider 與標籤規則。啟用後會反映到其他欄位，在其他欄位所做的變更會寫入此處。AESR 格式的 INI 可以直接使用。它會與所有已啟用的 Provider 一起經過指令碼處理。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "啟用設定",
  manualDiagnosticLine: (line: string) => `第 ${line} 行：`,
  manualValidating: "正在驗證設定…",
  manualActivated: "已啟用設定。",
  manualRejected: "設定有錯誤，未啟用。",
  manualNoUsableProfile:
    "沒有可啟用的設定檔。只有 [sso-session] 無法啟用，請加入一個使用它的 [profile …] 區段。",
  manualFailed: "啟用設定失敗。",
  fieldInvalid: (label: string) => `${label} 的值無效。`,
  originsRevoked: "已登入，但擴充功能未獲准存取 AWS。請點選「連線」重新允許。",
  notConnectedYet: "尚未連線。請點選「連線」，允許存取 AWS，然後登入。",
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
    "選擇將設定僅保留在此瀏覽器，或使用 Chrome 同步將其同步到您的其他裝置。此選擇本身不會同步。",
  storageSynced: "會同步的項目：Provider 定義、顯示設定、組態檔案與指令碼。",
  storageNotSynced:
    "不會同步的項目：憑證（存取權杖、OIDC 用戶端密碼、AWS 暫時憑證）、診斷、工作階段清單、進行中的切換、自動續期狀態、核准視窗的位置、設定頁面上次開啟的區段，以及從 S3 取得的設定（可依 Provider 定義重新取得）。",
  storageMode: "儲存位置",
  storageModeNames: {
    local: "僅限此瀏覽器",
    sync: "Chrome 同步",
  },
  storageModeHelp:
    "選擇「Chrome 同步」時，設定會同步到登入同一個 Chrome 設定檔的其他裝置。",
  storageApply: "變更儲存位置",
  storageSwitchedToSync: "已切換為 Chrome 同步，並已同步目前的設定。",
  storageSwitchedToLocal:
    "已切換為「僅限此瀏覽器」。同步的設定已複製到此瀏覽器，並保留在 Chrome 同步中供您的其他裝置使用。",
  storageSwitchFailed: "變更儲存位置失敗。",
  storageBudgetTitle: "同步使用量",
  storageBudgetItem: "項目",
  storageBudgetSize: "壓縮後大小",
  storageBudgetState: "狀態",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `已使用合計 ${used}，上限 ${budget}（Chrome 同步限制 ${quota}）`,
  storageItemNames: {
    "configuration.manualIni": "組態檔案",
    "configuration.script": "指令碼",
    "configuration.provider.settings": "Provider 定義",
    "settings.ui": "顯示設定",
  },
  storageStateNames: {
    synced: "已同步",
    "local-mode": "僅限此瀏覽器",
    pending: "尚未同步（同步空間未滿）",
    "too-large": "過大，無法同步；保留在本機",
    "quota-exceeded": "未同步：同步空間已滿",
    absent: "未設定",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同步空間已滿，因此未同步（合計 ${used} / ${budget}）。佔用空間的項目：${filled}。`,
  storageQuotaNothingStored: "此擴充功能以外的資料（由其他擴充功能或裝置寫入）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `部分項目無法同步，僅儲存在此瀏覽器：${detail}`,
  storageRemoteChanged: "設定已在其他裝置上變更，因此已重新整理此頁面。",
  storageLocalTitle: "僅保留在此裝置上的項目",
  storageLocalSource: "取得的來源資料",
  storageLocalCache: "指令碼產生的設定（快取）",
  storageLastRun: (when: string) => `指令碼上次執行時間：${when}`,
  storageNeverRun: "指令碼尚未執行。",
  storageCacheStale: (code: string, when: string) =>
    `自 ${when} 起指令碼持續失敗（${code}）。目前使用最後一次成功執行時的設定。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "儲存",
  scriptUnsaved: "有未儲存的變更。儲存後才會生效。",
  scriptSaveNeedsTrial:
    "請先點選「不儲存先試執行」。在此裝置的資料上執行成功後，即可儲存。",
  scriptRestoreDefault: "還原為預設",
  scriptRestoreDefaultHelp: "捨棄編輯內容，並還原為預設指令碼。",
  scriptRestoreConfirm: "要捨棄編輯內容並還原為預設指令碼嗎？",
  scriptIsDefault: "目前仍是預設指令碼。",
  scriptTypesTitle: "型別參考",
  scriptTypesHelp:
    "指令碼接收的資料來源與回傳的設定檔的型別。將此檔案複製到指令碼旁邊，編輯器就能提供自動完成。",
  scriptTypesFile: (path: string) => `隨附的檔案：${path}`,
  assistantEntry: "使用 AI 撰寫",
  assistantTarget: (name: string) => `請求對象：${name}`,
  aiMessageHelp:
    "點選「請 AI 代理程式協助」會複製一則請求，請將它貼到 AI 代理程式中；代理程式工作期間，由此頁面回應它。代理程式會讀取目前的設定，並舉例詢問您想變更什麼，請在代理程式那裡回答。它可以檢查並預覽組態檔案與指令碼、向您顯示提議，並重新取得 Provider。只有在「讓 AI 也能採用」開啟時，它才會自行採用提議；否則在您採用之前，不會儲存或啟用任何內容。「複製訊息」會複製一則附有型別、目前指令碼與輸入結構的訊息，可貼到 Claude Code 或 claude.ai 等 AI 中。",
  aiMessageIncludeValues: "包含實際的輸入值",
  aiMessageValuesOff:
    "訊息只包含資料來源的種類與數量，以及組態檔案與實際使用的設定的結構與數量。鍵名只包含常見的鍵（AWS 設定鍵與此擴充功能的鍵），其他鍵只計算數量。設定檔名稱、值、預覽失敗的詳細資料與診斷訊息都不會包含；代理程式收到的預覽結果與內容也是如此。目前的指令碼會照原樣包含。訊息與代理程式收到的內容，會傳送到您貼上的外部服務。",
  aiMessageValuesOn:
    "帳戶 ID、角色名稱、起始 URL、設定檔名稱等實際值，以及組態檔案的內容，會包含在訊息與代理程式收到的內容中。兩者都會傳送到您貼上的外部服務。",
  aiMessageCopy: "複製訊息",
  aiMessageCopied: "已複製訊息。",
  aiMessageCopyFailed: "無法複製訊息。",
  aiAgentButton: "請 AI 代理程式協助",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "等待中。請求已複製，請貼到 AI 代理程式中。在代理程式連線之前，瀏覽器主控台出現連線錯誤屬正常現象。",
  aiAgentConnected: (kind: string) => `已連線。最後的請求：${kind}。`,
  aiAgentIdle:
    "與代理程式的連線已中斷。請要求代理程式確認連線；若已停止，請重新啟動。",
  aiAgentKinds: {
    context: "讀取設定",
    inspect: "檢查輸入",
    preview: "執行預覽",
    refresh: "取得 Provider",
    apply: "採用提議",
  },
  aiAgentStopped: "已停止。",
  aiAgentExpired: (minutes: number) =>
    `${minutes} 分鐘內沒有活動，已停止。請點選「繼續等候」以繼續。`,
  aiAgentReplaced: "已由新的請求取代。",
  aiAgentResume: "繼續等候",
  aiAgentResumed: "已重新開始等候。",
  aiAgentReloaded:
    "此頁面已重新載入，因此已停止等候。請點選「繼續等候」，以同一則請求繼續；不需要再次貼上。",
  aiAgentRefused:
    "此連接埠上的程式拒絕了此頁面，或不是此請求對應的程式。它可能是先前請求留下的程式，也可能是其他程式。請將新的請求交給代理程式，或確認代理程式使用的是最新的請求。",
  aiAgentCopyFailed: "無法複製請求，因此沒有代理程式在等候。",
  aiAgentPendingTitle: "AI 的提議（尚未採用）",
  aiAgentPendingNote:
    "採用時會啟用組態檔案，並儲存設定、Provider 與指令碼，檢查方式與您自行儲存時相同。採用 Provider 時，可能會要求存取其資料來源的權限。「全部採用」會依序採用組態檔案、設定、Provider、指令碼。",
  aiProposalItems: {
    manualIni: "組態檔案",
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
    "重新取得 Provider 之後，實際使用的設定才會改變。採用時不會進行取得。",
  aiPlanFailed: (code: string) => `未通過檢查：${code}`,
  aiPlanUnavailable: "無法計算與目前值的差異。",
  aiProposalSame: "與編輯器相同。",
  aiEffectiveTitle: "實際使用的設定如何變化",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `設定檔 ${before.profileCount} → ${after.profileCount}（可用 ${before.usableCount} → ${after.usableCount}）`,
  aiEffectiveNone: "沒有設定檔被新增、刪除或變更。",
  aiEffectiveUnavailable: "無法計算此變化。",
  aiAdoptItem: {
    manualIni: "採用組態檔案",
    settings: "採用設定",
    providers: "採用 Provider",
    script: "採用指令碼",
  },
  aiAdoptAll: "全部採用",
  aiAdopting: "採用中…",
  aiAdopted: (item: string) => `已採用${item}。`,
  aiAdoptFailed: (item: string, reason: string) => `${item}未能採用：${reason}`,
  aiAdoptSkipped: (item: string) => `由於組態檔案未能採用，因此未採用${item}。`,
  aiAgentDiscard: "捨棄",
  aiSignInRequest: (name: string) =>
    `AI 正在等待您登入「${name}」，以便重新取得。`,
  aiSignInButton: "登入",
  aiDelegateLabel: "讓 AI 也能採用",
  aiDelegateNote:
    "開啟期間，AI 可以不經詢問就採用自己的提議。以下內容 AI 不會採用：需要您尚未授予之權限的 Provider、新增或刪除 Provider，以及變更 Provider 的讀取來源（種類、資料來源、S3 URL、IAM Identity Center 執行個體或端點）；這些會保持待處理，直到您採用。連線結束或中斷時會自動關閉，且不會儲存。",
  aiAgentActed: (message: string) => `AI 已執行：${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}需要您尚未授予的存取權限，因此已保留為待處理。請點選「採用 Provider」以繼續。`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}會新增或刪除 Provider，或變更其讀取來源，因此 AI 留給您處理。請點選「採用 Provider」進行採用。`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI 已重新取得 Provider（${total} 個中有 ${succeeded} 個成功）。`,
  previewRun: "不儲存先試執行",
  previewResultsTitle: "試執行結果",
  previewNoProfiles:
    "此次執行沒有產生任何設定檔。請檢查指令碼的篩選條件或取得的資料。",
  previewRunning: "正在執行預覽…",
  previewNotSaved: "這是預覽。指令碼未儲存，使用中的設定也未變更。",
  previewSucceeded: "預覽執行完成。未儲存任何內容。",
  previewFailed: "預覽失敗。未儲存任何內容。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `沙箱回報：${detail}`,
  previewNoDetail: "沙箱沒有回報更多詳細資料。",
  previewSources: (names: string) => `使用的資料來源：${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "需要您進行操作。",
    SCRIPT_SYNTAX_INVALID: "無法載入指令碼（語法錯誤）。",
    SCRIPT_IMPORT_UNSUPPORTED: "指令碼無法使用 import、eval 與 Function。",
    SCRIPT_INPUT_OVERSIZED: "輸入超過大小上限。",
    SCRIPT_OUTPUT_INVALID: "指令碼回傳的結果格式不正確。",
    SCRIPT_OUTPUT_OVERSIZED: "指令碼回傳的結果過大。",
    SCRIPT_NONDETERMINISTIC:
      "相同的輸入產生了不同的結果。指令碼每次都必須回傳相同的結果。",
    SCRIPT_TIMEOUT:
      "指令碼執行超過 2 秒，已停止。請檢查是否有無限迴圈或繁重的處理。",
    SCRIPT_SANDBOX_UNAVAILABLE: "無法準備沙箱，因此指令碼未執行。",
    SCRIPT_HOST_UNAVAILABLE: "無法準備執行指令碼的頁面，因此指令碼未執行。",
    SCRIPT_MESSAGE_INVALID: "從沙箱收到了無效的訊息。",
    SCRIPT_CONTRACT_MISMATCH:
      "第一個引數是資料來源的清單；請讀取 sources[i].text。",
    SCRIPT_SAMPLE_FAILED: "針對範例輸入的執行失敗。",
    SCRIPT_RESULT_INVALID: "指令碼發生錯誤，或其結果無法讀取為設定。",
    CONFIGURATION_CHANGED: "指令碼執行期間，使用中的設定已變更。",
    CONFIRMATION_REQUIRED: "需要確認。",
    SCRIPT_SOURCE_MISSING: "此裝置尚無已取得的資料。請先從 Provider 取得。",
  } as Record<string, string>,
  save: "儲存 Provider",
  connect: "連線",
  reconnect: "重新連線",
  fetch: "取得／重新整理",
  disconnect: "中斷連線",
  retryStatus: "重試",
  script: "指令碼",
  preview: "預覽已去識別化的範例",
  confirm: "確認並儲存",
  loading: "處理中…",
  success: "已完成。",
  empty: "沒有變更。",
  cancelled: "已取消。",
  failure: "操作失敗。",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "無法確認 AWS 存取入口網站的登入。請登入後再試一次。",
    PORTAL_WINDOW_REFUSED: "無法開啟 AWS 存取入口網站的視窗。",
    PORTAL_API_BROKEN:
      "AWS 存取入口網站回傳了非預期的回應，可能是 AWS 端有所變更。您可以暫時在設定頁面切換為 OIDC 方式。",
  },
};
