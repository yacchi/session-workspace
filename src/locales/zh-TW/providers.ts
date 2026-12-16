import type { ProvidersCopy } from "../en/providers";

export const providersCopyZhTW: ProvidersCopy = {
  select: "選擇要操作的 Provider",
  selectHelp: "「連線」、「取得」與「中斷連線」會套用到此 Provider。",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "原生本機服務",
    project: "AWS 專案（Builder ID）",
  },
  projectProviderName: "AWS 專案",
  sourceKindNames: {
    "identity-center": "Identity Center API（帳戶與角色）",
    s3: "S3 物件",
    loopback: "本機服務",
    project: "專案清單",
  },
  sourceKindHelp: {
    "identity-center":
      "讀取此連線透過 IAM Identity Center 授權的帳戶與角色。此資料來源本身沒有設定。",
    s3: "從 S3 讀取一個設定物件。讀取的位址在下方設定。",
  },
  authStateNames: {
    connected: "已連線",
    unreachable: "無法連線至 AWS",
    expired: "已過期",
    "not-connected": "未連線",
  },
  providersIntro:
    "已設定的 Provider。每個已啟用的 Provider 都會為指令碼提供一個資料來源。手動設定在選單中有自己的項目。",
  providersEmpty: "尚未設定任何 Provider。",
  providersUnreadable: "無法讀取 Provider 清單。未刪除任何項目。",
  providersNone: "未設定任何 Provider。",
  providerAdd: "新增 Provider",
  providerRemove: "移除",
  providerRemoveTitle: "移除 Provider",
  providerRemoveConfirm: (name: string) =>
    `要移除 Provider「${name}」嗎？其授權與已取得的資料會一併移除。`,
  rowDetails: "詳細資料",
  rowEnable: "啟用",
  rowRunning: "處理中",
  rowSignIn: "登入",
  listStatusScope: "Provider 清單：",
  refreshAll: "全部重新整理",
  refreshAllHelp:
    "從每個已啟用的 Provider 取得資料，並重新執行指令碼。每個 Provider 的結果會顯示在其所在的列。",
  refreshRunning: "重新整理中…",
  refreshSkipped: "已略過：已停用。",
  refreshNone: "沒有可重新整理的已啟用 Provider。請先啟用一個。",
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
      parts.push(`${result.failed} 個失敗，各自的結果顯示在其所在的列。`);
    if (result.skipped > 0)
      parts.push(`已略過 ${result.skipped} 個已停用的 Provider。`);
    return parts.join("");
  },
  detailsEdit: "編輯設定",
  detailsClose: "關閉",
  discardTitle: "捨棄變更",
  discardMessage: "此編輯有尚未儲存的變更。要捨棄並返回詳細資料嗎？",
  discardKeep: "繼續編輯",
  discardConfirm: "捨棄變更",
  providerTooLarge:
    "Provider 清單將超過可同步的大小上限。請縮短名稱、S3 金鑰或起始 URL，或移除一個 Provider。",
  columnName: "名稱",
  columnKind: "種類",
  columnTarget: "目標",
  portal: "入口網站",
  columnAuth: "授權",
  columnSources: "資料來源",
  providerSources: "資料來源",
  providerSourcesHelp:
    "此連線讀取的內容。每個您啟用的資料來源會為指令碼提供一個項目，因此同時啟用兩者的連線會提供兩個項目。",
  providerSourcesRequired:
    "請至少選擇一個資料來源。不讀取任何內容的連線不會取得任何資料。",
  providerSourcesNone: "無",
  editorAddTitle: "新增 Provider",
  detailsTitle: "Provider 詳細資料",
  detailsSettingsTitle: "設定",
  providerName: "名稱",
  providerNameHelp:
    "清單中顯示的名稱。重新命名 Provider 不會使其失去授權或已取得的資料。",
  providerKind: "種類",
  providerKindHelp:
    "S3 透過 IAM Identity Center 授權。原生本機服務是 127.0.0.1 上的 HTTP 端點。",
  projectKindHelp:
    "讀取此瀏覽器目前登入的 AWS 專案（Builder ID）。它不保存任何權杖。一個瀏覽器最多只有一個，且一律命名為「AWS 專案」。儲存時會立即取得一次。",
  providerEnabled: "已啟用",
  providerEnabledHelp:
    "已停用的 Provider 會保留其定義，但不會再取得資料，也不會傳入指令碼。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登入",
  stateNotFetched: "尚未取得",
  uri: "S3 URI（s3://bucket/key）",
  uriHelp:
    "設定物件的完整位置，格式為 s3://<儲存貯體>/<金鑰> 或 https://<儲存貯體>.s3.<區域>.amazonaws.com/<金鑰>。儲存時只會要求儲存貯體所在區域主機的權限。",
  s3Region: "儲存貯體區域",
  s3RegionHelp:
    "儲存貯體所在的區域。預設與 sso-session 的 sso_region 相同。當 S3 位置以 https://<儲存貯體>.s3.<區域>.amazonaws.com/<金鑰> 的形式給出時，會使用該 URL 中的區域。",
  bucketRegionElsewhere: (region: string) =>
    `儲存貯體位於 ${region}。請更正區域後再次儲存。`,
  bucketRegionUnverified:
    "無法確認儲存貯體的區域。請檢查儲存貯體名稱與區域後再次儲存。",
  startUrl: "IAM Identity Center 起始 URL",
  startUrlHelp: "例如 https://example.awsapps.com/start",
  oidcRegion: "OIDC 區域",
  oidcRegionHelp: "IAM Identity Center 執行個體的區域，例如 ap-northeast-1。",
  accountId: "AWS 帳戶 ID（12 位數）",
  accountIdHelp: "擁有讀取該物件之角色的帳戶。",
  roleName: "角色名稱",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `連線至 ${startUrl}（${region}）。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `手動設定中的 [sso-session ${sessionName}]。連線至 ${startUrl}（${region}）。請在該處變更。`,
  identityCenterSessionHelp:
    "從手動設定中的 [sso-session …] 區段選擇。IAM Identity Center 已新增的 sso-session 不會出現。",
  identityCenterMethod: "連線方式",
  identityCenterMethodHelp:
    "入口網站工作階段會借用瀏覽器已有的 AWS 存取入口網站工作階段；擴充功能不保存任何權杖。OIDC 也會借用瀏覽器的 IAM Identity Center 登入。它只保留用戶端註冊與一小時的存取權杖，不保存重新整理權杖。權杖失效後，您的下一個操作會再次開啟核准視窗，該視窗會在此次登入仍有效期間自動關閉。當入口網站的 API 停止運作時，可以暫時切換為 OIDC。",
  identityCenterMethodPortal: "入口網站工作階段（預設）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此起始 URL 為 awsapps.com 格式，因此只能使用 OIDC。若要使用入口網站工作階段，請將手動設定的 sso_start_url 改為 app.aws 格式（https://ssoins-….portal.<區域>.app.aws）。您可以在 ~/.aws/config 的 sso_start_url，或 IAM Identity Center 主控台設定中確認該 URL。",
  identityCenterPortalUnavailable:
    "入口網站工作階段需要 app.aws 格式的起始 URL（https://ssoins-….portal.<區域>.app.aws）。",
  portalAwaitingSignIn:
    "已在另一個視窗開啟 AWS 存取入口網站。登入後視窗會自動關閉，操作隨即繼續。",
  portalSessionRemaining: "入口網站工作階段剩餘時間",
  portalBroken:
    "AWS 存取入口網站的 API 回傳了非預期的回應。可能是 AWS 端變更後停止運作。您可以暫時切換為 OIDC 方式。",
  portalSwitchToOidc: "暫時切換為 OIDC",
  portalSwitchedToOidc:
    "已切換為 OIDC 方式。請使用「連線」登入。若要返回入口網站工作階段，請在詳細資料編輯中重新選擇「連線方式」。",
  identityCenterNoSession:
    "沒有可新增的 sso-session。請先在手動設定中寫入一個並啟用。",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `較舊的設定直接指定了帳戶 ${accountId} 與角色 ${roleName}。選擇設定檔後會取代該設定。`,
  providersRefreshed: (updated: string) =>
    `已依手動設定更新 ${updated} 個 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 個 Provider 指定的 sso-session 已不在手動設定中。未刪除任何項目。請將該 sso-session 放回，或移除此 Provider。`,
  fetchProfile: "讀取時使用的設定檔",
  fetchProfileHelp:
    "手動設定中 [profile …] 的名稱。不是權限集的角色，會透過該設定檔已描述的角色鏈連線。讀取 S3 時必填。由舊版設定指定帳戶與角色的 Provider，在此欄位為空時會繼續使用它們。",
  roleNameHelp: "IAM Identity Center 權限集名稱；需要有讀取該物件的權限。",
  signedInAs: "登入身分",
  keyVariables: "S3 金鑰的變數",
  keyVariablesHelp:
    "請寫在 S3 位址的金鑰中，例如 users/{sso_user_name}/roles.ini。每次取得時，都會填入此連線的值。",
  resolvedKey: "讀取的 S3 鍵",
  resolvedKeyUnavailable: "尚無法填入。請先連線，或檢查鍵中的變數。",
  copyAsIni: "以 INI 複製",
  copyAllAsIni: "全部以 INI 複製",
  iniCopied:
    "已以 INI 複製。請貼到手動設定並套用。在該處按下「連線」或「匯入」之前，不會生效。",
  iniCopyFailed: "無法寫入剪貼簿。",
  iniNothingToCopy: "此處沒有可以寫成 INI 的內容。",
  iniPasteCaution:
    "此文字供本擴充功能的手動設定使用。在 ~/.aws/config 中，部分工具與 SDK（例如 AWS Extend Switch Roles 與 AWS SDK for Java）會將其 [sws-…] 區段當成設定檔，或對其發出警告或失敗。",
  iniOmissions: {
    "not-identity-center": ({ provider }: { provider: string }) =>
      `${provider}：只有 IAM Identity Center 的 Provider 可以寫成 INI，因此已略過。`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}：其 S3 物件會被讀為帳戶與角色，而非設定檔，因此未寫入 sws_s3_profile。請在貼上之前將它加入 [sso-session ${session}]。`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}：未寫入連線方式；從 [sso-session ${session}] 新增的 Provider 會以預設方式開始。`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}：從 [sso-session ${session}] 新增的 Provider 也會讀取 Identity Center API。`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}：將寫成 [sso-session ${session}]，因此從它新增的 Provider 會命名為 ${session}。`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 修正之前，其 Provider 不會讀取 S3。`,
  iniS3ProblemNames: {
    "key-unknown": "含有擴充功能無法識別的 sws_s3_ 金鑰。",
    "url-invalid": "sws_s3_url 不是 S3 位址（s3://bucket/key）。",
    "region-invalid": "S3 區域不是擴充功能可以讀取的 Region。",
    "profile-missing": "缺少 sws_s3_profile。",
    "profile-unresolved": "sws_s3_profile 指定的設定檔無法連到任何權限集。",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url 中的 ${token} 不是可用的變數（{sso_user_name}、{sso_email}、{sso_attr:<鍵>}）。`,
  iniS3Declared: (session: string) =>
    `由手動設定中的 [sso-session ${session}] 設定。請在該處變更。`,
  pendingState: "等待連線",
  pendingFromManual: (session: string) =>
    `來自手動設定中的 [sso-session ${session}]。`,
  pendingHelp:
    "按下「連線」會要求存取其 IAM Identity Center 與 S3 儲存貯體，然後登入。在您允許之前，不會儲存或取得任何內容。",
  settingsImportTitle: "手動設定中的標籤規則與設定",
  settingsImportIntro:
    "手動設定中的標籤規則或設定與您的不同。在您匯入之前，不會有任何變更。",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}：${before} → ${after}`,
  settingsImportNone: "未設定",
  settingsImportAction: "匯入",
  settingsImportProblem: (where: string) =>
    `${where} 未匯入：擴充功能無法識別此名稱或值。`,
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
      "存取被拒絕；請確認該角色可以讀取物件（s3:GetObject）。沒有 s3:ListBucket 時，物件不存在 S3 也會這樣回答",
    CONTENT_TYPE_REJECTED:
      "Content-Type 不是可作為文字讀取的類型（例如 text/plain）",
    CONTENT_LENGTH_REJECTED: "本文過大、已被壓縮，或與宣告的長度不符",
    UTF8_REJECTED: "本文不是 UTF-8 文字",
  },
  lastFetchLastSuccess: (when: string) => `上次成功於 ${when}。`,
  lastFetchLocal: "僅記錄於此瀏覽器，不會同步。",
  loopback: "本機服務 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 設定",
  optionsIntro:
    "在此管理設定 Provider、手動設定與診斷記錄。彈出式視窗只顯示連線狀態與操作。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "手動設定",
  manualFieldLabel: "INI",
  sectionScript: "指令碼",
  sectionAssistant: "使用 AI 設定",
  sectionEffective: "實際使用的設定",
  sectionTags: "標籤",
  tagsIntro:
    "標籤的相關設定。規則由上往下讀取：在符合設定檔標籤的規則中，清單中位置較上的規則會決定其顏色與排序權重。設定檔自身的 color 與 sws_priority 優先於所有規則。",
  tagRulesTitle: "規則",
  tagRulesEmpty: "尚無規則。請從下方清單選擇標籤，或輸入標籤名稱來新增。",
  tagRuleListed: "列出方式",
  tagListingNames: {
    always: "一律列出",
    search: "僅在搜尋時列出",
  },
  tagRuleListedSearchHint:
    "帶有此標籤的設定檔不會出現在彈出式視窗清單中，直到您搜尋或在彈出式視窗中選擇此標籤。",
  tagRuleColor: "顏色",
  tagRuleNoColor: "無顏色",
  tagRulePriority: "排序權重（sws_priority）",
  tagRulePriorityHelp: "留空表示無權重。",
  tagRulePriorityInvalid: (limit: number) =>
    `請輸入 -${limit} 到 ${limit} 之間的整數。`,
  tagRuleMoveUp: "上移",
  tagRuleMoveUpFor: (tag: string) => `將 ${tag} 規則上移`,
  tagRuleMoveDown: "下移",
  tagRuleMoveDownFor: (tag: string) => `將 ${tag} 規則下移`,
  tagRuleDelete: "刪除",
  tagRuleDeleteFor: (tag: string) => `刪除 ${tag} 規則`,
  tagAddLabel: "標籤名稱",
  tagAddHelp:
    "小寫英文字母、數字，以及「.」「_」「-」，最多 32 個字元。新規則預設為「一律列出」。",
  tagAddButton: "新增規則",
  tagAddInvalid:
    "標籤名稱只能包含小寫英文字母、數字，以及「.」「_」「-」，最多 32 個字元。",
  tagAddDuplicate: (tag: string) => `${tag} 已有規則。`,
  tagAddFull: (limit: number) => `規則最多只能有 ${limit} 條。`,
  tagsInConfigTitle: "設定中的標籤",
  tagsInConfigHelp:
    "實際使用的設定中，各設定檔帶有的標籤，以及帶有各標籤的設定檔數量。沒有規則的標籤仍可新增規則。",
  tagsInConfigEmpty:
    "設定中尚無標籤。在設定檔的 sws_tags 中寫入後，會顯示於此。",
  tagCount: (count: number) => `${count} 個設定檔`,
  tagHasRule: "已有規則",
  tagAddRuleFor: (tag: string) => `為 ${tag} 新增規則`,
  optionsMenu: "設定區段",
  optionsProposalMark: "提案待處理",
  sectionAppearance: "一般",
  appearanceTitle: "畫面顯示",
  appearanceIntro: "此設定頁面與彈出式視窗的外觀。",
  sectionSession: "工作階段",
  sessionIntro: "切換角色時，工作階段如何建立，以及如何保持。",
  sectionConsole: "AWS 管理主控台",
  stateReportTitle: "分享此擴充功能的狀態",
  stateReportIntro:
    "回報問題時請貼上此內容。內容包含您的設定檔名稱、帳戶編號與角色名稱（原樣顯示）。不含任何憑證或權杖。",
  stateReportCopy: "複製",
  stateReportRefresh: "重新讀取",
  stateReportSave: "儲存為檔案",
  stateReportSaved: (name: string) => `已儲存至下載項目，檔名為 ${name}。`,
  stateReportSavedNameCopied: (name: string) =>
    `已儲存至下載項目，檔名為 ${name}。檔名已複製到剪貼簿。`,
  stateReportCopied: "已複製。",
  stateReportCopyFailed: "無法寫入剪貼簿。請從下方的文字框手動複製。",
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
    "切換後的角色工作階段會自動延續，並在到期前自動續期。關閉時，續期與延續工作階段只會在您要求時進行。",
  detailsSummary: "詳細資料",
  consoleEnhancementsLabel: "對 AWS 管理主控台所做的變更",
  consoleEnhancementsHelp:
    "此擴充功能對 AWS 管理主控台自身頁面所做的變更。每一項都可以個別關閉。",
  consoleEnhancementNames: {
    headerTint: "以設定檔的顏色為標頭上色",
    quietSignOut: "登出時不取代您正在閱讀的分頁",
    renewalNotice: "工作階段在背景續期時予以告知",
    japaneseMenuFit: "讓帳戶選單在日文介面中依內容調整寬度（因應 AWS 的問題）",
    tabGrouping: "將主控台分頁收進 Chrome 的分頁群組",
    sessionChooserNames: "在 AWS 的工作階段選擇器上顯示設定檔名稱",
    signedOutDialogGuard:
      "工作階段過期對話方塊被關閉時，不將分頁切換到其他工作階段",
    resumePrompt: "在已過期的頁面上顯示恢復按鈕",
  },
  consoleEnhancementHelp: {
    headerTint: "若設定檔有設定顏色，則以該顏色為主控台標頭上色。",
    quietSignOut:
      "AWS 會在其工作階段選擇器上完成每次登出。開啟後，這會在背景分頁中進行，您正在閱讀的頁面保持不變。",
    renewalNotice:
      "續期本身不可見：頁面上沒有任何變化，分頁已在新的工作階段上。",
    japaneseMenuFit:
      "AWS 主控台為日文時，AWS 的帳戶選單會超出自身寬度，邊緣的按鈕需要捲動才能點選到。開啟此項後，該元素會放大至內容的寬度。",
    tabGrouping:
      "開啟多個工作階段時，分頁列無法分辨哪個分頁屬於哪個帳戶。此功能會依帳戶將它們分組，名稱取自 `aws_account_name`，若無則取自 AWS 本身的帳戶別名。沒有這兩者的帳戶不會被分組。預設關閉。",
    sessionChooserNames:
      "AWS 的選擇器以帳戶編號（每四位一組）與角色列出工作階段。您用來辨識的名稱是設定檔的名稱，因此會加在每張卡片的頂端。AWS 原有的內容都不會被變更。",
    signedOutDialogGuard:
      "工作階段過期時，AWS 會顯示對話方塊；點選對話方塊外或按 Esc 鍵關閉它時，分頁會未經詢問就切換到另一個有效的工作階段。開啟後，這些關閉操作不會有任何作用。對話方塊的登入按鈕則會改為重新載入頁面，由 AWS 自己的工作階段選擇器決定。",
    resumePrompt:
      "在工作階段已過期的頁面上顯示恢復按鈕。關閉時，過期仍會被記錄，因此擴充功能的彈出式視窗仍可恢復工作階段。",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "正因為不可見，才需要說明：若沒有說明，您會以為 AWS 管理主控台不會過期，直到在沒有此擴充功能的瀏覽器上才發現並非如此。",
    japaneseMenuFit:
      "預設關閉，因為它修正的是 AWS 本身的頁面標記——此清單上的其他項目只會觸及此擴充功能加到頁面上的內容。超出寬度的問題是在未安裝任何擴充功能時測得的。它不指定任何尺寸，只是放寬一個限制，因此 AWS 修正版面的那天，此功能便不再有作用，而不是開始與之衝突。",
    tabGrouping:
      "預設關閉，因為它觸及的是瀏覽器而非頁面。分頁列是您自己的工作空間，由他們自行排列，並與他們開啟的其他所有分頁共用；替沒有要求的人重新排列分頁，比此處其他任何功能都更具侵入性。名稱一律依帳戶決定，這正是分頁群組數量永遠不會超過開啟帳戶數量的原因。若同一帳戶的兩個設定檔對名稱意見不一，則兩者都不採用，該帳戶也不會分組。位於您自己建立的分頁群組中的分頁會留在原處。由此功能命名的分組中的分頁，若其工作階段移到另一個帳戶，會被重新歸檔——若只做了一半，分頁列就會顯示與該分頁不符的資訊。被拖到另一個視窗的分頁會重新放回分頁群組中，因為 Chrome 在過程中已將它移出原本的分頁群組。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "從同一帳戶中已開啟的工作階段切換",
  sameAccountSwitchingHelp:
    "當宣告的 source_profile 未開啟，且恰好有一個已開啟的工作階段位於目標的帳戶中時，切換會改由該工作階段發出。因此在同一帳戶內從 ReadOnly 切換到 Admin 能如預期運作。",
  sameAccountSwitchingDetail:
    "~/.aws/config 指出 role_arn 是透過其 source_profile 到達的，而預設情況下切換即由該處發出。這不會授予任何權限：請求與主控台自身的切換角色頁面所發出的請求相同，並由相同的信任政策決定。只有由您自己的哪一個工作階段發出此請求會改變。",
  sameAccountEntryLegend: "選擇目前畫面上已有帳戶的角色",
  sameAccountEntryHelp:
    "當您選擇的角色與目前最前面的分頁屬於同一帳戶時會發生什麼。選擇其他帳戶時，一律如先前般新增工作階段。",
  sameAccountEntryNames: {
    ask: "每次詢問",
    add: "新增工作階段（與先前相同）",
    replace: "取代工作階段",
  },
  sameAccountEntryHelps: {
    ask: "在真正需要時，於新增與取代之間選擇。此為預設值。",
    add: "prism 本身的行為。每個角色都會取得各自的位置，因此主機名稱會改變，且您會多持有一個工作階段。",
    replace:
      "關閉您正在查看的工作階段，進行切換，並將開啟中的頁面帶到新工作階段的主機。路徑會保留，工作階段數量不會增加。",
  },
  sameAccountEntryDetail: {
    ask: "取代會關閉一個工作階段，這不應在未經通知的情況下發生；而若關閉此選項，使用者便永遠不會發現它。",
    replace:
      "切換仍是從基礎工作階段發出，因此沒有任何角色需要信任另一個角色——這使得在有數百個帳戶的環境中仍可管理。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} 分鐘`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小時 ${minutes} 分鐘`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
