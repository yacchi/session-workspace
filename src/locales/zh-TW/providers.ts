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
  sourceKindHelp: {
    "identity-center":
      "讀取此 IAM Identity Center 中指派給您的帳戶與角色。此資料來源沒有設定項目。",
    s3: "從 S3 讀取一個設定物件。請在下方輸入其 S3 URL。",
  },
  authStateNames: {
    connected: "已連線",
    unreachable: "無法連線至 AWS",
    expired: "已過期",
    "not-connected": "未連線",
  },
  providersIntro:
    "Provider 會為指令碼取得設定。每個已啟用的 Provider 都會作為一個資料來源傳給指令碼。組態檔案不是 Provider，在選單中有自己的項目。",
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
  refreshAllHelp:
    "從每個已啟用的 Provider 取得資料，並重新執行指令碼。每一列會顯示各自的結果。",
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
  providerTooLarge:
    "Provider 清單太大，無法同步。請縮短名稱、S3 金鑰或起始 URL，或移除一個 Provider。",
  columnName: "名稱",
  columnKind: "種類",
  columnTarget: "目標",
  portal: "入口網站",
  columnAuth: "授權",
  columnSources: "資料來源",
  providerSources: "資料來源",
  providerSourcesHelp:
    "要從此連線取得的內容。兩者都選擇時，指令碼會從此 Provider 收到兩個資料來源。",
  providerSourcesRequired: "請至少選擇一個資料來源。",
  providerSourcesNone: "無",
  providerTags: "標籤",
  editorAddTitle: "新增 Provider",
  detailsTitle: "Provider 詳細資料",
  detailsSettingsTitle: "設定",
  providerName: "名稱",
  providerNameHelp:
    "清單中顯示的名稱。重新命名後，登入資訊與已取得的資料都會保留。",
  providerNameFromSession:
    "設定檔中 sso-session 的名稱。若要重新命名，請編輯設定檔。",
  saveAndConnect: "儲存並連線",
  s3ListAfterConnect: "連線後，即可從清單中選擇帳戶和許可集。",
  providerKind: "種類",
  providerKindHelp:
    "S3 透過 IAM Identity Center 登入。本機服務是 127.0.0.1 上的 HTTP 端點。",
  projectKindHelp:
    "讀取此瀏覽器已登入的 AWS 專案（Builder ID）。不保存權杖。一個瀏覽器只能有一個，名稱固定為「AWS 專案」。儲存時會取得一次。",
  providerEnabled: "已啟用",
  providerEnabledHelp:
    "已停用的 Provider 會保留設定，但不會取得資料，也不會傳給指令碼。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登入",
  stateNotFetched: "尚未取得",
  uri: "S3 URL（s3://bucket/key）",
  uriHelp:
    "設定物件，格式為 s3://<儲存貯體>/<金鑰> 或 https://<儲存貯體>.s3.<區域>.amazonaws.com/<金鑰>。儲存時只會要求存取該儲存貯體所在區域的主機。",
  s3Region: "儲存貯體區域",
  s3RegionHelp:
    "儲存貯體所在的區域。預設為 sso-session 的 sso_region。使用 https://<儲存貯體>.s3.<區域>.amazonaws.com/<金鑰> 形式的 URL 時，會使用 URL 中的區域。",
  s3RegionDefaultChoice: (region: string) => `預設（${region}）`,
  s3RegionOther: "輸入區域",
  s3RegionTyped: "要輸入的區域",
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
  roleName: "許可集",
  accountChoice: "AWS 帳戶",
  accountChoicePlaceholder: "選擇帳戶",
  accountChoiceOther: "輸入帳戶 ID",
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
    "從組態檔案中的 [sso-session …] 區段選擇。已新增其 IAM Identity Center 的 sso-session 不會列出。",
  identityCenterMethod: "連線方式",
  identityCenterMethodHelp:
    "入口網站工作階段使用瀏覽器中 AWS 存取入口網站的登入狀態，擴充功能不保存權杖。OIDC 同樣使用瀏覽器中 IAM Identity Center 的登入狀態，只保存用戶端註冊資訊與一小時有效的存取權杖，不保存重新整理權杖。權杖過期後，下一次操作會再次開啟核准視窗；只要您仍在登入狀態，該視窗會自動關閉。入口網站 API 無法使用時，可以暫時切換為 OIDC。",
  identityCenterMethodPortal: "入口網站工作階段（預設）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此起始 URL 為 awsapps.com 格式，因此只能使用 OIDC。若要使用入口網站工作階段，請將組態檔案中的 sso_start_url 改為 app.aws 格式（https://ssoins-….portal.<區域>.app.aws）。您可以在 ~/.aws/config 的 sso_start_url 或 IAM Identity Center 主控台的設定中找到該 URL。",
  identityCenterPortalUnavailable:
    "入口網站工作階段需要 app.aws 格式的起始 URL（https://ssoins-….portal.<區域>.app.aws）。",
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
    "分頁中開啟了尚未設定的 IAM Identity Center 入口網站時，在此處、工具列圖示和彈出視窗中提示新增。",
  providerCacheMaxAgeLabel: "重新取得清單前的時間（分鐘）",
  providerCacheManual: "僅手動",
  providerCacheMaxAgeHelp:
    "開啟彈出式視窗或設定頁面時，如果距上次取得已超過此時間，就會重新取得。登入或連線之後以及手動重新整理時一律會取得。",
  portalTabDialogTitle: "新增入口網站",
  portalTabDialogMessage: (startUrl: string) =>
    `將在設定檔中新增一個 sso_start_url 為 ${startUrl} 的 [sso-session …] 區段，然後繼續新增 Provider。`,
  portalTabSessionName: "sso-session 名稱",
  portalTabAddFailed: (name: string) =>
    `無法將 [sso-session ${name}] 新增到設定檔。`,
  providersRefreshed: (updated: string) =>
    `已依組態檔案更新 ${updated} 個 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 個 Provider 使用的 sso-session 已不在組態檔案中。未刪除任何項目。請重新加入該 sso-session，或移除該 Provider。`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} 個 Provider 的 [sso-session] 已不在組態檔案中。這些 Provider 會保留，儲存時會再將其新增至組態檔案。`,
  roleNameHelp:
    "讀取該物件的 IAM Identity Center 許可集名稱。可包含 *，也可用逗號分隔列出多個。使用第一個恰好符合一個已指派許可集的模式。",
  signedInAs: "登入身分",
  keyVariables: "S3 金鑰的變數",
  keyVariablesHelp:
    "用於 S3 URL 的金鑰部分，例如 users/{sso_user_name}/roles.ini。每次取得時會替換為目前登入使用者的值。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 修正之前，其 Provider 不會讀取 S3。`,
  iniS3ProblemNames: {
    "key-unknown": "含有擴充功能無法識別的 sws_s3_ 金鑰。",
    "url-invalid": "sws_s3_url 不是 S3 URL（s3://bucket/key）格式。",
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
  pendingHelp:
    "按下「連線」會要求存取其 IAM Identity Center 與 S3 儲存貯體，然後登入。在您允許之前，不會儲存或取得任何內容。",
  pendingHelpIdentityCenter:
    "按下「連線」會要求存取其 IAM Identity Center，然後登入。在您允許之前，不會儲存或取得任何內容。",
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
  lastFetchLocal: "僅記錄於此瀏覽器，不會同步。",
  loopback: "本機服務 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 設定",
  optionsIntro:
    "在此管理 Provider、組態檔案與診斷記錄。彈出式視窗只顯示連線狀態與操作。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "組態檔案",
  manualFieldLabel: "INI",
  sectionScript: "指令碼",
  sectionAssistant: "使用 AI 設定",
  sectionEffective: "實際使用的設定",
  sectionTags: "標籤",
  tagsIntro:
    "規則由上往下套用。在符合設定檔標籤的規則中，最上面的規則決定顏色與排序權重。設定檔自身的 color 與 sws_priority 優先於所有規則；顏色則可透過下方的設定改為由規則優先。",
  tagPreferColorLabel: "讓標籤顏色優先於設定檔自身的 color",
  tagPreferColorHelp:
    "開啟後，符合帶有顏色之規則的設定檔，即使有自身的 color，也會使用規則的顏色。適用於所有設定檔都寫有 color 的情況，例如從 AESR 移轉過來的設定。排序權重不受影響。",
  tagsDetail:
    "標籤設為「僅在搜尋時列出」的設定檔，不會出現在彈出式視窗清單中，直到您搜尋或在彈出式視窗中選擇該標籤。顏色會顯示在彈出式視窗清單與 AWS 管理主控台的標頭。只有當彈出式視窗的排序方式為「依 sws_priority 排序」時，排序權重才會生效。",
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
  tagRuleColorCode: "色碼",
  tagRuleColorInvalid: "請輸入色碼，例如 #1a73e8。",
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
    "實際使用的設定中設定檔帶有的標籤，以及各標籤的設定檔數量。任何標籤都可以新增規則。",
  tagsInConfigEmpty:
    "設定中尚無標籤。在設定檔的 sws_tags 中寫入後，會顯示於此。",
  tagCount: (count: number) => `${count} 個設定檔`,
  tagHasRule: "已有規則",
  tagAddRuleFor: (tag: string) => `為 ${tag} 新增規則`,
  optionsMenu: "設定區段",
  optionsVersion: (version: string) => `版本 ${version}`,
  optionsProposalMark: "提案待處理",
  sectionAppearance: "一般",
  appearanceTitle: "畫面顯示",
  appearanceIntro: "此設定頁面與彈出式視窗的外觀。",
  sectionSession: "工作階段",
  sessionIntro: "切換角色時，工作階段的建立與保持方式。",
  sectionConsole: "AWS 管理主控台",
  stateReportTitle: "分享此擴充功能的狀態",
  stateReportIntro:
    "回報問題時請貼上此內容。內容原樣包含設定檔名稱、帳戶 ID 與角色名稱。不含憑證或權杖。",
  stateReportCopy: "複製",
  stateReportRefresh: "重新整理",
  stateReportSave: "儲存為檔案",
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
    "切換後的角色工作階段會自動延續，並在到期前自動續期。關閉時，只有在您要求時才會續期與延續工作階段。",
  detailsSummary: "詳細資料",
  helpButtonLabel: (name: string) => `關於「${name}」`,
  featureHelp: {
    sameAccountRole:
      "在彈出式視窗中選擇同一帳戶的另一個角色時，會詢問要與目前的工作階段並排開啟，還是關閉目前的工作階段後切換過去。並排開啟後，兩個工作階段會同時保持開啟。",
    resume:
      "工作階段過期後，頁面會顯示恢復角色的按鈕。按下之前不會發生任何事。按下後會恢復角色，並重新開啟同一個頁面。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `切換到其他帳戶的角色會開啟新的工作階段，因此正式環境與開發環境可以同時保持開啟。AWS 管理主控台的標頭會顯示每個設定檔的顏色。「${tabGroupingName}」開啟時，每個帳戶的分頁會歸入各自的分組。`,
    tagFilter:
      "設有規則的標籤會顯示在彈出式視窗左欄的底部。按下標籤，只列出帶有所有已按下標籤的設定檔；再按一次則取消該標籤。選擇會保留在這台裝置上。",
  },
  consoleEnhancementsLabel: "對 AWS 管理主控台所做的變更",
  consoleEnhancementsHelp:
    "此擴充功能對 AWS 管理主控台頁面所做的變更。每一項都可以關閉。",
  consoleEnhancementNames: {
    headerTint: "以設定檔的顏色為標頭上色",
    quietSignOut: "登出時保留目前的分頁",
    renewalNotice: "工作階段在背景續期時顯示通知",
    japaneseMenuFit: "在日文介面中調整帳戶選單的寬度",
    tabGrouping: "依帳戶將主控台分頁分組",
    sessionChooserNames: "在 AWS 的工作階段選擇器上顯示設定檔名稱",
    signedOutDialogGuard: "關閉工作階段過期對話方塊時，留在目前的工作階段",
    resumePrompt: "在已過期的頁面上顯示恢復按鈕",
  },
  consoleEnhancementHelp: {
    headerTint: "若設定檔有顏色，主控台標頭會使用該顏色。",
    quietSignOut:
      "AWS 每次登出後都會開啟其工作階段選擇器。開啟此項後，這會在背景分頁中進行，目前的頁面保持開啟。",
    renewalNotice:
      "續期工作階段不會改變頁面上的任何內容。開啟後，頁面會顯示工作階段已續期的通知。",
    japaneseMenuFit:
      "日文介面中，AWS 的帳戶選單比其外框寬，邊緣的按鈕需捲動才能點選。開啟後，選單會加寬以符合內容。",
    tabGrouping:
      "依帳戶將主控台分頁分組，名稱取自 aws_account_name，若沒有，則取自 AWS 帳戶別名。兩者都沒有的帳戶不會分組。",
    sessionChooserNames:
      "AWS 的工作階段選擇器會依帳戶 ID 與角色列出工作階段。此功能會在每張卡片頂端加上設定檔名稱，其他內容都不會變更。",
    signedOutDialogGuard:
      "工作階段過期時，AWS 會顯示對話方塊。點選對話方塊外或按 Esc 鍵，會未經詢問就將分頁移到另一個已開啟的工作階段。開啟後，這些操作都不會生效。對話方塊的登入按鈕會重新載入同一個頁面。",
    resumePrompt:
      "在工作階段已過期的頁面上顯示「恢復此角色」按鈕。關閉時，仍可從彈出式視窗恢復。",
  },
  consoleEnhancementDetail: {
    renewalNotice: "顯示通知是為了讓您記得工作階段會過期。",
    tabGrouping: "您自己建立的分頁群組中的分頁不會被移動。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "從同一帳戶中已開啟的工作階段切換",
  sameAccountSwitchingHelp:
    "若 source_profile 的工作階段未開啟，但同一帳戶中恰好有一個工作階段已開啟，則從該工作階段切換。",
  sameAccountSwitchingDetail:
    "在 ~/.aws/config 中，role_arn 是透過其 source_profile 指定的，預設會從該處切換。此設定不會授予額外權限：送出的請求與主控台切換角色頁面所送出的相同，仍由角色的信任政策決定。改變的只是由您的哪一個工作階段送出請求。",
  sameAccountEntryLegend: "在同一帳戶中選擇其他角色時",
  sameAccountEntryHelp:
    "選擇與目前分頁同一帳戶的角色時會如何處理。選擇其他帳戶的角色時，仍會如先前般新增工作階段。",
  sameAccountEntryNames: {
    ask: "每次詢問",
    add: "新增工作階段（與先前相同）",
    replace: "取代工作階段",
  },
  sameAccountEntryHelps: {
    ask: "每次在新增與取代之間選擇。此為預設值。",
    add: "AWS 的預設行為。每個角色都會以各自的工作階段開啟，因此會多一個工作階段。",
    replace:
      "關閉目前的工作階段、切換，並在新的工作階段中開啟同一頁面。工作階段數量維持不變。",
  },
  sameAccountEntryDetail: {
    ask: "取代會關閉工作階段，因此不應在未經詢問的情況下發生。",
    replace: "切換仍從來源工作階段開始，因此角色之間不需要互相信任。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} 分鐘`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小時 ${minutes} 分鐘`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
