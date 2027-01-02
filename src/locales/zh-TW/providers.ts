import type { ProvidersCopy } from "../en/providers";

export const providersCopyZhTW: ProvidersCopy = {
  select: "選擇要操作的 Provider",
  selectHelp: "「連線」、「取得」與「中斷連線」會套用到此 Provider。",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "本機服務",
    project: "AWS 專案（Builder ID）",
  },
  projectProviderName: "AWS 專案",
  sourceKindNames: {
    "identity-center": "Identity Center API（帳戶與角色）",
    s3: "S3 物件",
    loopback: "本機服務",
    project: "專案清單",
  },
  authStateNames: {
    connected: "已連線",
    unreachable: "無法連線至 AWS",
    expired: "已過期",
    "not-connected": "未連線",
  },
  providersIntro: "取得設定的 Provider 清單。",
  providersHelp: "每個已啟用的 Provider 都會作為一個資料來源傳給指令碼。",
  providersEmpty: "尚未設定任何 Provider。",
  providersUnreadable: "無法讀取 Provider 清單。未刪除任何項目。",
  providersNone: "未設定任何 Provider。",
  providerAdd: "新增 Provider",
  providerRemove: "移除",
  providerRemoveTitle: "移除 Provider",
  providerRemoveConfirm: (name: string) =>
    `要移除 Provider「${name}」嗎？其登入資訊與已取得的資料也會一併移除。`,
  providerRemoveSession: (session: string) =>
    `組態檔案中的 [sso-session ${session}] 也會一併刪除。`,
  rowDetails: "詳細資料",
  rowEnable: "啟用",
  rowRunning: "處理中",
  rowSignIn: "登入",
  listStatusScope: "Provider 清單：",
  refreshAll: "全部重新整理",
  refreshRunning: "重新整理中…",
  refreshSkipped: "已略過：已停用。",
  refreshNone: "沒有已啟用的 Provider。請先啟用一個。",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `已從 ${attempted} 個已啟用的 Provider 中重新取得 ${result.ok} 個。`,
    ];
    if (result.failed > 0)
      parts.push(`${result.failed} 個失敗，原因顯示在各自的列中。`);
    if (result.skipped > 0)
      parts.push(`已略過 ${result.skipped} 個已停用的 Provider。`);
    return parts.join("");
  },
  detailsEdit: "編輯設定",
  detailsClose: "關閉",
  discardTitle: "捨棄變更",
  discardMessage: "有尚未儲存的變更。要捨棄變更並返回詳細資料嗎？",
  discardKeep: "繼續編輯",
  discardConfirm: "捨棄變更",
  providerListFull: (limit: number) =>
    `最多只能有 ${limit} 個 Provider。請先移除一個 Provider。`,
  columnName: "名稱",
  columnKind: "種類",
  columnTarget: "目標",
  portal: "入口網站",
  columnAuth: "授權",
  columnSources: "資料來源",
  providerSources: "資料來源",
  providerSourcesHelp:
    "選擇要讀取的內容；每選一項，就有一個資料來源傳給指令碼。",
  providerSourcesRequired: "請至少選擇一個資料來源。",
  providerSourcesNone: "無",
  providerTags: "標籤",
  editorAddTitle: "新增 Provider",
  detailsTitle: "Provider 詳細資料",
  detailsSettingsTitle: "設定",
  providerName: "名稱",
  providerNameHelp: "清單中顯示的名稱。",
  providerNameFromSession: "[sso-session] 的名稱。請在設定檔中修改。",
  saveAndConnect: "儲存並連線",
  s3ListAfterConnect: "連線後，即可從清單中選擇帳戶和許可集。",
  providerKind: "種類",
  projectKindHelp: "讀取此瀏覽器已登入的 AWS 專案（Builder ID）清單。",
  providerEnabled: "已啟用",
  providerEnabledHelp: "關閉期間，不會取得，也不會傳給指令碼。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登入",
  stateNotFetched: "尚未取得",
  uri: "S3 URL（s3://bucket/key）",
  uriHelp:
    "以 s3://<儲存貯體>/<金鑰> 的格式輸入（也可使用 https://<儲存貯體>.s3.<區域>.amazonaws.com/<金鑰>）。",
  s3Region: "儲存貯體區域",
  s3RegionHelp: "儲存貯體所在的區域。預設為 sso_region。",
  s3RegionDefaultChoice: (region: string) => `預設（${region}）`,
  s3RegionOther: "輸入區域",
  s3RegionTyped: "要輸入的區域",
  bucketRegionElsewhere: (region: string) =>
    `儲存貯體位於 ${region}。請更正區域後再次儲存。`,
  bucketRegionUnverified:
    "無法確認儲存貯體的區域。請檢查儲存貯體名稱與區域後再次儲存。",
  startUrl: "IAM Identity Center 起始 URL",
  oidcRegion: "OIDC 區域",
  accountId: "AWS 帳戶 ID（12 位數）",
  accountIdHelp: "擁有讀取該物件之角色的帳戶。",
  roleNameNote: "讀取該物件的許可集。",
  roleName: "許可集",
  accountChoice: "AWS 帳戶",
  accountChoicePlaceholder: "選擇帳戶",
  accountChoiceOther: "輸入帳戶 ID",
  s3UrlPerRole: "為每個許可集分別設定 S3 URL",
  s3UrlPerRoleNote: "使用第一個與已指派的許可集相符的列。",
  s3UrlRowAdd: "新增許可集",
  s3UrlsDiffer: "所有 S3 URL 必須使用相同的儲存貯體和區域。",
  roleChoice: "已指派的許可集",
  roleChoicePlaceholder: "選擇後填入下方欄位",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `連線至 ${startUrl}（${region}）。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `組態檔案中的 [sso-session ${sessionName}]。連線至 ${startUrl}（${region}）。請在該處變更。`,
  identityCenterSessionHelp:
    "從組態檔案中選擇尚未新增的 IAM Identity Center 的 [sso-session]。",
  identityCenterMethod: "連線方式",
  identityCenterMethodHelp:
    "預設使用入口網站工作階段；入口網站 API 無法使用時改用 OIDC。",
  identityCenterMethodPortal: "入口網站工作階段（預設）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此起始 URL 只能使用 OIDC。若要使用入口網站工作階段，請將 sso_start_url 改為 app.aws 格式。",
  portalAwaitingSignIn:
    "已在新視窗中開啟 AWS 存取入口網站。登入後視窗會關閉，操作隨即繼續。",
  portalSessionRemaining: "入口網站工作階段剩餘時間",
  portalBroken:
    "AWS 存取入口網站的 API 回傳了非預期的回應。您可以暫時切換為 OIDC。",
  portalSwitchToOidc: "暫時切換為 OIDC",
  portalSwitchedToOidc:
    "已切換為 OIDC。請按「連線」登入。若要返回入口網站工作階段，請在「編輯設定」中變更「連線方式」。",
  identityCenterNoSession:
    "沒有可新增的 sso-session。請先在組態檔案中新增一個 [sso-session …] 區段並啟用。",
  portalTabNotice: (startUrl: string) =>
    `可以新增已開啟的 IAM Identity Center 入口網站（${startUrl}）。`,
  portalTabAdd: "新增",
  portalTabDismiss: "不新增",
  portalTabStop: "不再顯示",
  detectOpenPortalsLabel: "偵測已開啟的 IAM Identity Center 入口網站",
  detectOpenPortalsHelp:
    "當分頁中開啟了尚未設定的 IAM Identity Center 入口網站時，提示新增它。",
  providerCacheMaxAgeLabel: "重新取得清單前的時間（分鐘）",
  providerCacheManual: "僅手動",
  providerCacheMaxAgeHelp:
    "開啟彈出式視窗或此頁面時，距上次取得超過此時間的 Provider 會重新取得。",
  portalTabDialogTitle: "新增入口網站",
  portalTabDialogMessage: (startUrl: string) =>
    `要將此 IAM Identity Center 入口網站新增為 Provider 並連線嗎？${startUrl}`,
  providersRefreshed: (updated: string) =>
    `已依組態檔案更新 ${updated} 個 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 個 Provider 使用的 sso-session 已不在組態檔案中。未刪除任何項目。請重新加入該 sso-session，或移除該 Provider。`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} 個 Provider 的 [sso-session] 已不在組態檔案中。這些 Provider 會保留，儲存時會再將其新增至組態檔案。`,
  roleNameHelp: "可使用 *，也可用逗號分隔指定多個。",
  signedInAs: "登入身分",
  keyVariables: "S3 金鑰的變數",
  keyVariablesHelp: "可用於 S3 的金鑰，例如 users/{sso_user_name}/roles.ini。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 修正之前，其 Provider 不會讀取 S3。`,
  iniS3ProblemNames: {
    "key-unknown": "含有擴充功能無法識別的 sws_s3_ 金鑰。",
    "url-invalid": "sws_s3_url 不是 S3 URL（s3://bucket/key）格式。",
    "url-count-differs":
      "sws_s3_url 必須只有一個 URL，或與 sws_s3_role_name 中的許可集數量相同。",
    "urls-differ": "sws_s3_url 中的 URL 必須使用相同的儲存貯體和區域。",
    "region-invalid": "擴充功能無法從此 S3 區域讀取。",
    "profile-retired":
      "不再讀取 sws_s3_profile。請改用 sws_s3_account_id 和 sws_s3_role_name。",
    "pattern-incomplete":
      "sws_s3_account_id 和 sws_s3_role_name 必須同時設定。",
    "pattern-invalid":
      "sws_s3_account_id 不是 12 位帳戶 ID，或 sws_s3_role_name 不是最多 8 個以逗號分隔、可含 * 的許可集名稱。",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName}（符合 ${pattern}）`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `已指派的許可集中沒有符合 ${patterns} 的項目。已指派：${candidates}。不會取得 S3 物件。`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} 符合多個許可集：${candidates}。不會取得 S3 物件。`,
  fetchNoneAssigned: "無",
  fetchNotSet:
    "未設定。請編輯提供者並設定帳戶和許可集。在此之前不會擷取 S3 物件。",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url 中的 ${token} 不是可用的變數（{sso_user_name}、{sso_email}、{sso_attr:<鍵>}）。`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 修正之前，不會使用 sws_sources。`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources 是空的。",
    "sources-s3-without-url": "sws_sources 含有 s3，但缺少 sws_s3_url。",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources 中的 ${token} 不是 identity-center 或 s3。`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]：sws_tags 中的 ${token} 不是有效的標籤（只能包含小寫英文字母、數字，以及「.」「_」「-」，最多 32 個字元），已忽略。`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]：sws_tags 中的標籤超過 ${max} 個，其餘已忽略。`,
  iniS3Declared: (session: string) =>
    `由組態檔案中的 [sso-session ${session}] 設定。請在該處變更。`,
  iniWriteBack: (session: string) =>
    `已與組態檔案中的 [sso-session ${session}] 同步。儲存時也會更新組態檔案。`,
  iniWriteBackRefused: (session: string) =>
    `此變更無法寫入組態檔案中的 [sso-session ${session}]，因此未儲存任何項目。`,
  iniWriteBackFailed: (session: string) =>
    `變更已儲存，但無法更新組態檔案中的 [sso-session ${session}]。`,
  iniSessionNameTaken: (name: string) =>
    `組態檔案中已有 [sso-session ${name}]。請使用其他名稱。`,
  iniSessionNameUnusable:
    "此名稱不能用於組態檔案中的 [sso-session]。請勿使用 ]、# 或 ;。",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `組態檔案中的 [sso-session ${session}] 指向另一個 IAM Identity Center，因此不會與此 Provider 同步。`,
  iniNoticeNameDiffers: (session: string) =>
    `組態檔案中的 [sso-session ${session}] 指向此 IAM Identity Center，但名稱不同，因此未使用。`,
  pendingState: "等待連線",
  pendingFromManual: (session: string) =>
    `來自組態檔案中的 [sso-session ${session}]。`,
  pendingHelp: "按下「連線」會先要求存取權限，然後登入。",
  iniSettingsWriteBackRefused: (section: string) =>
    `此變更無法寫入組態檔案中的 [${section}]，因此未儲存任何項目。`,
  iniSettingsWriteBackFailed: (section: string) =>
    `變更已儲存，但無法更新組態檔案中的 [${section}]。`,
  iniSettingsUpdated: (count: number) =>
    `已依組態檔案更新 ${count} 項標籤規則或設定。`,
  iniTagRulesFull: (count: number, max: number) =>
    `已有 ${max} 條規則，因此未新增組態檔案中的 ${count} 條標籤規則。`,
  iniSettingsProblem: (where: string) =>
    `組態檔案中的 ${where} 未使用，因為無法辨識此名稱或值。`,
  configFileFilled: (count: number) =>
    `已將 ${count} 個 Provider、標籤規則或設定新增至組態檔案。`,
  configFileSyncedMark: "同步",
  configFilePasteKept: (count: number) =>
    `已在結尾保留 ${count} 個已同步的區段。`,
  configFilePasteUndo: "復原",
  sessionRemaining: "工作階段剩餘時間",
  lastFetch: "上次取得",
  lastFetchNever: "從未取得。",
  lastFetchOk: (when: string) => `${when} 成功。`,
  lastFetchFailed: (when: string, code: string) => `${when} 失敗（${code}）。`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `${when} 失敗：${reason}（${code}）。`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "伺服器回傳了錯誤狀態；如果是 S3，請確認該儲存貯體與金鑰下存在物件",
    ACCESS_DENIED:
      "存取被拒絕；請確認該角色具有 s3:GetObject 權限。未授予 s3:ListBucket 時，S3 對不存在的物件也會以此回應",
    CONTENT_TYPE_REJECTED:
      "Content-Type 不是可作為文字讀取的類型（例如 text/plain）",
    CONTENT_LENGTH_REJECTED: "本文過大、已壓縮，或大小與 Content-Length 不符",
    UTF8_REJECTED: "本文不是 UTF-8 文字",
  },
  lastFetchLastSuccess: (when: string) => `上次成功於 ${when}。`,
  loopback: "本機服務 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 設定",
  sectionProvider: "Provider",
  providerSettingsTitle: "Provider 設定",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "組態檔案",
  manualFieldLabel: "INI",
  sectionScript: "指令碼",
  sectionAssistant: "使用 AI 設定",
  sectionEffective: "實際使用的設定",
  sectionTags: "標籤",
  tagsIntro: "為每個標籤決定設定檔的顏色、排序權重與列出方式。",
  tagPreferColorLabel: "讓標籤顏色優先於設定檔自身的 color",
  tagPreferColorHelp: "開啟後，規則的顏色優先於設定檔自身的 color。",
  tagsDetail:
    "符合的規則中最上面的一條決定設定檔的顏色與排序權重。帶有「僅在搜尋時列出」標籤的設定檔，只有在搜尋或選擇該標籤時才會列出。",
  tagRulesTitle: "規則",
  tagRulesEmpty: "還沒有規則。",
  tagRuleTag: "標籤",
  tagRuleActions: "操作",
  tagRuleListed: "列出方式",
  tagListingNames: {
    always: "一律列出",
    search: "僅在搜尋時列出",
  },
  tagRuleColor: "顏色",
  tagRuleNoColor: "無顏色",
  tagRuleColorCode: "色碼",
  tagRuleColorInvalid: "請輸入色碼，例如 #1a73e8。",
  tagRulePriority: "排序權重",
  tagRulePriorityHelp: "以 sws_priority 寫入組態檔案。留空表示無權重。",
  tagRulePriorityNone: "無",
  tagMatch: "附加條件",
  tagMatchNone: "不自動附加",
  tagMatchProvider: "依 Provider 名稱附加",
  tagFromProvider: (names: string) => `依 Provider「${names}」的名稱附加。`,
  tagMatchHint:
    "符合條件的角色會自動獲得該標籤。例如：Account(`*prod*`) && Role(`*Admin*`)。* 代表任意文字，&& 表示且，|| 表示或，! 表示非。",
  tagMatchCount: (count: number) => `符合的角色：${count} 個`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `請檢查第 ${position} 個字元附近。寫法範例：Account(\`*prod*\`)`,
    function: (position: number) =>
      `第 ${position} 個字元處的名稱無法使用。可以使用 Account 和 Role。`,
    limit: () => "條件過長，或括號巢狀過深。",
  },
  tagRuleControlFor: (control: string, tag: string) => `${tag} 的${control}`,
  tagRulePriorityInvalid: (limit: number) =>
    `請輸入 -${limit} 到 ${limit} 之間的整數。`,
  tagRuleMoveUpFor: (tag: string) => `將 ${tag} 規則上移`,
  tagRuleMoveDownFor: (tag: string) => `將 ${tag} 規則下移`,
  tagRuleDelete: "刪除",
  tagRuleDeleteFor: (tag: string) => `刪除 ${tag} 規則`,
  tagRuleReorderFor: (tag: string) => `調整 ${tag} 規則的順序`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `已將 ${tag} 規則移到第 ${position} 位。`,
  tagAddLabel: "標籤名稱",
  tagAddHelp: "可使用小寫字母、數字以及 . _ -（最多 32 個字元）。",
  tagAddButton: "新增規則",
  tagAddInvalid:
    "標籤名稱只能包含小寫英文字母、數字，以及「.」「_」「-」，最多 32 個字元。",
  tagAddDuplicate: (tag: string) => `${tag} 已有規則。`,
  tagAddFull: (limit: number) => `規則最多只能有 ${limit} 條。`,
  tagProfileCount: "設定檔",
  tagProfileCountHelp: "實際使用的設定中帶有此標籤的設定檔數。",
  tagAddRuleFor: (tag: string) => `為 ${tag} 新增規則`,
  optionsMenu: "設定區段",
  optionsVersion: (version: string) => `版本 ${version}`,
  optionsProposalMark: "提案待處理",
  sectionAppearance: "一般",
  appearanceTitle: "畫面顯示",
  sectionSession: "工作階段",
  sectionDiagnostics: "診斷",
  sessionDetailsIntro: "在另一個視窗中開啟目前工作階段的清單。",
  sessionDetailsOpen: "開啟",
  sectionConsole: "AWS 管理主控台",
  stateReportTitle: "分享此擴充功能的狀態",
  stateReportIntro:
    "回報問題時，請分享這段內容。設定檔、帳戶、角色和使用者的名稱已換成 profile-1 這類暫時名稱，相同的內容一律使用相同的暫時名稱。不包含憑證與權杖。",
  stateReportNames: "包含真實名稱",
  stateReportNamesHint:
    "包含設定檔名稱、帳戶 ID、角色名稱，以及使用者的名稱或電子郵件地址。請勿貼到公開場所。",
  stateReportCopy: "複製",
  stateReportRefresh: "重新整理",
  stateReportSave: "儲存為檔案",
  stateReportProblem: "回報問題",
  stateReportSaved: (name: string) => `已儲存至下載項目，檔名為 ${name}。`,
  stateReportSavedNameCopied: (name: string) =>
    `已儲存至下載項目，檔名為 ${name}。檔名已複製到剪貼簿。`,
  stateReportCopied: "已複製。",
  stateReportCopyFailed: "無法寫入剪貼簿。請從下方的文字框複製文字。",
  stateReportFailed: "無法讀取狀態。",
  themeLabel: "外觀",
  themeNames: {
    system: "跟隨瀏覽器",
    light: "淺色",
    dark: "深色",
  },
  localeLabel: "語言",
  localeSystem: "跟隨瀏覽器",
  lifecycleAutomationLabel: "工作階段自動化",
  lifecycleAutomationHelp:
    "允許擴充功能登出、繼續已過期的工作階段，以及在工作階段清單中操作。",
  helpButtonLabel: (name: string) => `關於「${name}」`,
  featureHelp: {
    sameAccountRole:
      "選擇同一帳戶中的另一個角色時，會詢問是與目前工作階段並排開啟，還是取代目前工作階段。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `其他帳戶的角色會作為獨立的工作階段開啟，因此可以同時開啟多個。「${tabGroupingName}」開啟期間，每個帳戶各有一個分頁群組。`,
    tagFilter:
      "按下彈出式視窗左欄底部的標籤，只列出帶有所有已按下標籤的設定檔。",
  },
  consoleEnhancementNames: {
    headerTint: "以設定檔的顏色為標頭上色",
    quietSignOut: "登出時保留目前的分頁",
    japaneseMenuFit: "在日文介面中調整帳戶選單的寬度",
    tabGrouping: "依帳戶將主控台分頁分組",
    sessionChooserNames: "在 AWS 的工作階段選擇器上顯示設定檔名稱",
    askBeforeSoleSession:
      "即使只有一個工作階段，開啟沒有帳戶的連結時也顯示工作階段選擇頁面",
    signedOutDialogGuard: "關閉工作階段過期對話方塊時，留在目前的工作階段",
    resumePrompt: "在已過期的頁面上顯示恢復按鈕",
  },
  consoleEnhancementHelp: {
    headerTint: "以目標設定檔的顏色為主控台頁首著色。",
    quietSignOut:
      "登出後在背景分頁中開啟 AWS 的工作階段選擇頁面，目前頁面保持開啟。",
    japaneseMenuFit: "在日文介面中將 AWS 的帳戶選單加寬到適合內容的寬度。",
    tabGrouping: "依帳戶將主控台分頁歸入群組；不會移動您自己建立的群組。",
    sessionChooserNames: "在 AWS 工作階段選擇頁面的每張卡片上加上設定檔名稱。",
    askBeforeSoleSession:
      "開啟沒有帳戶的 Console 連結時，即使只有一個工作階段，也會顯示 AWS 的工作階段選擇頁面，而不是直接進入該工作階段。",
    signedOutDialogGuard:
      "點擊工作階段過期對話方塊外部或按 Esc 時，不再移到其他工作階段。",
    resumePrompt:
      "過期的頁面會顯示恢復角色的按鈕；在您按下之前不會執行任何動作。",
  },
  sameAccountSwitchingLabel: "從同一帳戶中已開啟的工作階段切換",
  sameAccountSwitchingHelp:
    "source_profile 的工作階段未開啟時，從同一帳戶中已開啟的工作階段切換。",
  sameAccountEntryLegend: "在同一帳戶中選擇其他角色時",
  sameAccountEntryNames: {
    ask: "每次詢問",
    add: "新增工作階段（與先前相同）",
    replace: "取代工作階段",
  },
  sameAccountEntryHelps: {
    add: "每個角色作為獨立的工作階段開啟。",
    replace: "關閉目前工作階段後切換，並重新開啟您所在的頁面。",
  },
  spanMinutes: (minutes: number) => `${minutes} 分鐘`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小時 ${minutes} 分鐘`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
