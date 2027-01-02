import type { ProvidersCopy } from "../en/providers";

export const providersCopyZhCN: ProvidersCopy = {
  select: "要操作的 Provider",
  selectHelp: "“连接”“获取”和“断开连接”作用于所选的 Provider。",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "本地服务",
    project: "AWS 项目（Builder ID）",
  },
  projectProviderName: "AWS 项目",
  sourceKindNames: {
    "identity-center": "Identity Center API（账号和角色列表）",
    s3: "S3 对象",
    loopback: "本地服务",
    project: "项目列表",
  },
  authStateNames: {
    connected: "已连接",
    unreachable: "无法连接 AWS",
    expired: "已过期",
    "not-connected": "未连接",
  },
  providersIntro: "获取配置的 Provider 列表。",
  providersHelp: "每个已启用的 Provider 作为一个数据源传给脚本。",
  providersEmpty: "尚未配置 Provider。",
  providersUnreadable: "无法读取 Provider 列表。未删除任何内容。",
  providersNone: "未配置 Provider。",
  providerAdd: "添加 Provider",
  providerRemove: "删除",
  providerRemoveTitle: "删除 Provider",
  providerRemoveConfirm: (name: string) =>
    `要删除 Provider“${name}”吗？其登录信息和已获取的数据也会一并删除。`,
  providerRemoveSession: (session: string) =>
    `配置文件中的 [sso-session ${session}] 节也会一并删除。`,
  rowDetails: "详情",
  rowEnable: "启用",
  rowRunning: "进行中",
  rowSignIn: "登录",
  listStatusScope: "Provider 列表：",
  refreshAll: "全部刷新",
  refreshRunning: "正在刷新…",
  refreshSkipped: "已停用，已跳过。",
  refreshNone: "没有已启用的 Provider。请先启用一个。",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `已启用的 ${attempted} 个 Provider 中，已刷新 ${result.ok} 个。`,
    ];
    if (result.failed > 0)
      parts.push(`${result.failed} 个失败，原因显示在各自的行中。`);
    if (result.skipped > 0)
      parts.push(`已跳过 ${result.skipped} 个已停用的 Provider。`);
    return parts.join("");
  },
  detailsEdit: "编辑设置",
  detailsClose: "关闭",
  discardTitle: "放弃编辑",
  discardMessage: "有未保存的更改。要放弃这些更改并返回详情吗？",
  discardKeep: "继续编辑",
  discardConfirm: "放弃更改",
  providerListFull: (limit: number) =>
    `最多只能有 ${limit} 个 Provider。请先删除一个 Provider。`,
  columnName: "名称",
  columnKind: "类型",
  columnTarget: "目标",
  portal: "门户",
  columnAuth: "认证",
  columnSources: "数据源",
  providerSources: "数据源",
  providerSourcesHelp: "选择要读取的内容；每选一项，就有一个数据源传给脚本。",
  providerSourcesRequired:
    "请至少选择一个数据源。一个都不选时，此 Provider 不会获取任何内容。",
  providerSourcesNone: "无",
  providerTags: "标签",
  editorAddTitle: "添加 Provider",
  detailsTitle: "Provider 详情",
  detailsSettingsTitle: "设置",
  providerName: "名称",
  providerNameHelp: "列表中显示的名称。",
  providerNameFromSession: "[sso-session] 的名称。请在配置文件中修改。",
  saveAndConnect: "保存并连接",
  s3ListAfterConnect: "连接后，即可从列表中选择账号和权限集。",
  providerKind: "类型",
  projectKindHelp: "读取此浏览器已登录的 AWS 项目（Builder ID）列表。",
  providerEnabled: "启用",
  providerEnabledHelp: "关闭期间，不会获取，也不会传给脚本。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登录",
  stateNotFetched: "尚未获取",
  uri: "S3 URL（s3://bucket/key）",
  uriHelp:
    "以 s3://<存储桶>/<键> 的形式输入（也可使用 https://<存储桶>.s3.<区域>.amazonaws.com/<键>）。",
  s3Region: "存储桶区域",
  s3RegionHelp: "存储桶所在的区域。默认为 sso_region。",
  s3RegionDefaultChoice: (region: string) => `默认（${region}）`,
  s3RegionOther: "输入区域",
  s3RegionTyped: "要输入的区域",
  bucketRegionElsewhere: (region: string) =>
    `存储桶位于 ${region}。请更正区域后再保存。`,
  bucketRegionUnverified:
    "无法确认存储桶的区域。请检查存储桶名称和区域后再次保存。",
  startUrl: "IAM Identity Center start URL",
  oidcRegion: "OIDC 区域",
  accountId: "AWS 账号 ID（12 位）",
  accountIdHelp: "拥有读取该对象的角色的账号。",
  roleNameNote: "读取该对象的权限集。",
  roleName: "权限集",
  accountChoice: "AWS 账号",
  accountChoicePlaceholder: "选择账号",
  accountChoiceOther: "输入账号 ID",
  s3UrlPerRole: "为每个权限集分别设置 S3 URL",
  s3UrlPerRoleNote: "使用第一个与已分配的权限集匹配的行。",
  s3UrlRowAdd: "添加权限集",
  s3UrlsDiffer: "所有 S3 URL 必须使用相同的存储桶和区域。",
  roleChoice: "已分配的权限集",
  roleChoicePlaceholder: "选择后填入下方字段",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `连接到 ${startUrl}（${region}）。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `配置文件中的 [sso-session ${sessionName}]。连接到 ${startUrl}（${region}）。请在配置文件中修改。`,
  identityCenterSessionHelp:
    "从配置文件中选择尚未添加的 IAM Identity Center 的 [sso-session]。",
  identityCenterMethod: "连接方式",
  identityCenterMethodHelp: "默认使用门户会话；门户 API 无法使用时改用 OIDC。",
  identityCenterMethodPortal: "门户会话（默认）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此 start URL 只能使用 OIDC。要使用门户会话，请将 sso_start_url 改为 app.aws 形式。",
  portalAwaitingSignIn:
    "已在新窗口中打开 AWS access portal。登录后窗口会关闭，操作随即继续。",
  portalSessionRemaining: "门户会话剩余时间",
  portalBroken:
    "AWS access portal 的 API 返回了意外的响应，可能是 AWS 更改了该 API。可以临时切换为 OIDC。",
  portalSwitchToOidc: "临时切换为 OIDC",
  portalSwitchedToOidc:
    "已切换为 OIDC。请点击“连接”登录。要恢复为门户会话，请在“编辑设置”中更改“连接方式”。",
  identityCenterNoSession:
    "没有可添加的 sso-session。请先在配置文件中添加一个 [sso-session …] 节并启用。",
  portalTabNotice: (startUrl: string) =>
    `可以添加已打开的 IAM Identity Center 门户（${startUrl}）。`,
  portalTabAdd: "添加",
  portalTabDismiss: "不添加",
  portalTabStop: "不再显示",
  detectOpenPortalsLabel: "检测已打开的 IAM Identity Center 门户",
  detectOpenPortalsHelp:
    "当标签页中打开了尚未配置的 IAM Identity Center 门户时，提示添加它。",
  providerCacheMaxAgeLabel: "重新获取列表前的时间（分钟）",
  providerCacheManual: "仅手动",
  providerCacheMaxAgeHelp:
    "打开弹出窗口或此页面时，距上次获取超过此时间的 Provider 会重新获取。",
  portalTabDialogTitle: "添加门户",
  portalTabDialogMessage: (startUrl: string) =>
    `要将此 IAM Identity Center 门户添加为 Provider 并连接吗？${startUrl}`,
  providersRefreshed: (updated: string) =>
    `已按配置文件更新 ${updated} 个 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 个 Provider 使用的 sso-session 已不在配置文件中。未删除任何内容。请重新添加该会话，或删除该 Provider。`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} 个 Provider 的 [sso-session] 已不在配置文件中。这些 Provider 会保留，保存时会将其重新添加到配置文件。`,
  roleNameHelp: "可使用 *，也可用逗号分隔指定多个。",
  signedInAs: "当前登录为",
  keyVariables: "S3 键可用的变量",
  keyVariablesHelp: "可用于 S3 的键，例如 users/{sso_user_name}/roles.ini。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 在修复之前，其 Provider 不会读取 S3。`,
  iniS3ProblemNames: {
    "key-unknown": "含有扩展不认识的 sws_s3_ 键。",
    "url-invalid": "sws_s3_url 不是 S3 URL（s3://bucket/key）格式。",
    "url-count-differs":
      "sws_s3_url 必须只有一个 URL，或与 sws_s3_role_name 中的权限集数量相同。",
    "urls-differ": "sws_s3_url 中的 URL 必须使用相同的存储桶和区域。",
    "region-invalid": "该 S3 区域不是扩展可以读取的区域。",
    "profile-retired":
      "不再读取 sws_s3_profile。请改用 sws_s3_account_id 和 sws_s3_role_name。",
    "pattern-incomplete":
      "sws_s3_account_id 和 sws_s3_role_name 必须同时设置。",
    "pattern-invalid":
      "sws_s3_account_id 不是 12 位账户 ID，或 sws_s3_role_name 不是最多 8 个以逗号分隔、可含 * 的权限集名称。",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName}（匹配 ${pattern}）`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `已分配的权限集中没有与 ${patterns} 匹配的项。已分配：${candidates}。不会获取 S3 对象。`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} 匹配多个权限集：${candidates}。不会获取 S3 对象。`,
  fetchNoneAssigned: "无",
  fetchNotSet:
    "未设置。请编辑提供程序并设置账户和权限集。在此之前不会获取 S3 对象。",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url 中的 ${token} 不是可用的变量（{sso_user_name}、{sso_email}、{sso_attr:<键>}）。`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 在修复之前，不会使用 sws_sources。`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources 为空。",
    "sources-s3-without-url": "sws_sources 含有 s3，但缺少 sws_s3_url。",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources 中的 ${token} 不是 identity-center 或 s3。`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]：sws_tags 中的 ${token} 不是有效的标签（只能包含小写字母、数字以及 '.'、'_'、'-'，最多 32 个字符），已忽略。`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]：sws_tags 中的标签超过 ${max} 个，其余的已忽略。`,
  iniS3Declared: (session: string) =>
    `由配置文件中的 [sso-session ${session}] 设定。请在那里修改。`,
  iniWriteBack: (session: string) =>
    `已与配置文件中的 [sso-session ${session}] 同步。保存时也会更新配置文件。`,
  iniWriteBackRefused: (session: string) =>
    `此更改无法写入配置文件中的 [sso-session ${session}]，因此未保存任何内容。`,
  iniWriteBackFailed: (session: string) =>
    `更改已保存，但无法更新配置文件中的 [sso-session ${session}]。`,
  iniSessionNameTaken: (name: string) =>
    `配置文件中已有 [sso-session ${name}]。请使用其他名称。`,
  iniSessionNameUnusable:
    "此名称不能用于配置文件中的 [sso-session]。请勿使用 ]、# 或 ;。",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `配置文件中的 [sso-session ${session}] 指向另一个 IAM Identity Center，因此不会与此 Provider 同步。`,
  iniNoticeNameDiffers: (session: string) =>
    `配置文件中的 [sso-session ${session}] 指向此 IAM Identity Center，但名称不同，因此未使用。`,
  pendingState: "等待连接",
  pendingFromManual: (session: string) =>
    `来自配置文件中的 [sso-session ${session}]。`,
  pendingHelp: "连接时会先请求访问权限，然后登录。",
  iniSettingsWriteBackRefused: (section: string) =>
    `此更改无法写入配置文件中的 [${section}]，因此未保存任何内容。`,
  iniSettingsWriteBackFailed: (section: string) =>
    `更改已保存，但无法更新配置文件中的 [${section}]。`,
  iniSettingsUpdated: (count: number) =>
    `已按配置文件更新 ${count} 项标签规则或设置。`,
  iniTagRulesFull: (count: number, max: number) =>
    `已有 ${max} 条规则，因此未添加配置文件中的 ${count} 条标签规则。`,
  iniSettingsProblem: (where: string) =>
    `配置文件中的 ${where} 未使用，因为无法识别此名称或值。`,
  configFileFilled: (count: number) =>
    `已向配置文件添加 ${count} 项 Provider、标签规则或设置。`,
  configFileSyncedMark: "同步",
  configFilePasteKept: (count: number) =>
    `已在末尾保留 ${count} 个已同步的部分。`,
  configFilePasteUndo: "撤销",
  sessionRemaining: "会话剩余时间",
  lastFetch: "上次获取",
  lastFetchNever: "尚未获取。",
  lastFetchOk: (when: string) => `${when} 成功。`,
  lastFetchFailed: (when: string, code: string) => `${when} 失败（${code}）。`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `${when} 失败：${reason}（${code}）。`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "服务器返回了错误状态；如果是 S3，请确认该存储桶和键下存在对象",
    ACCESS_DENIED:
      "访问被拒绝；请确认该角色具有 s3:GetObject 权限。没有 s3:ListBucket 时，S3 对不存在的对象也会返回此错误",
    CONTENT_TYPE_REJECTED:
      "Content-Type 不是可作为文本读取的类型（例如 text/plain）",
    CONTENT_LENGTH_REJECTED: "正文过大、已被压缩，或与 Content-Length 不符",
    UTF8_REJECTED: "正文不是 UTF-8 文本",
  },
  lastFetchLastSuccess: (when: string) => `上次成功时间：${when}。`,
  loopback: "本地服务 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 设置",
  sectionProvider: "Provider",
  providerSettingsTitle: "Provider 设置",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "配置文件",
  manualFieldLabel: "INI",
  sectionScript: "脚本",
  sectionAssistant: "借助 AI 进行设置",
  sectionEffective: "生效配置",
  sectionTags: "标签",
  tagsIntro: "为每个标签决定配置文件的颜色、排序权重和列出方式。",
  tagPreferColorLabel: "让标签颜色优先于配置文件自身的 color",
  tagPreferColorHelp: "开启后，规则的颜色优先于配置文件自身的 color。",
  tagsDetail:
    "匹配的规则中最靠上的一条决定配置文件的颜色和排序权重。带有“仅搜索时列出”标签的配置文件，只有在搜索或选择该标签时才会列出。",
  tagRulesTitle: "规则",
  tagRulesEmpty: "还没有规则。",
  tagRuleTag: "标签",
  tagRuleActions: "操作",
  tagRuleListed: "列出方式",
  tagListingNames: {
    always: "始终列出",
    search: "仅搜索时列出",
  },
  tagRuleColor: "颜色",
  tagRuleNoColor: "不设颜色",
  tagRuleColorCode: "颜色代码",
  tagRuleColorInvalid: "请输入颜色代码，例如 #1a73e8。",
  tagRulePriority: "排序权重",
  tagRulePriorityHelp: "以 sws_priority 写入配置文件。留空则不设权重。",
  tagRulePriorityNone: "无",
  tagMatch: "附加条件",
  tagMatchNone: "不自动附加",
  tagMatchProvider: "根据 Provider 名称附加",
  tagFromProvider: (names: string) => `根据 Provider“${names}”的名称附加。`,
  tagMatchHint:
    "符合条件的角色会自动获得该标签。例如：Account(`*prod*`) && Role(`*Admin*`)。* 代表任意文字，&& 表示且，|| 表示或，! 表示非。",
  tagMatchCount: (count: number) => `符合的角色：${count} 个`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `请检查第 ${position} 个字符附近。写法示例：Account(\`*prod*\`)`,
    function: (position: number) =>
      `第 ${position} 个字符处的名称不可用。可以使用 Account 和 Role。`,
    limit: () => "条件过长，或括号嵌套过深。",
  },
  tagRuleControlFor: (control: string, tag: string) => `${tag} 的${control}`,
  tagRulePriorityInvalid: (limit: number) =>
    `请输入 -${limit} 到 ${limit} 之间的整数。`,
  tagRuleMoveUpFor: (tag: string) => `将 ${tag} 的规则上移`,
  tagRuleMoveDownFor: (tag: string) => `将 ${tag} 的规则下移`,
  tagRuleDelete: "删除",
  tagRuleDeleteFor: (tag: string) => `删除 ${tag} 的规则`,
  tagRuleReorderFor: (tag: string) => `调整 ${tag} 规则的顺序`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `已将 ${tag} 的规则移到第 ${position} 位。`,
  tagAddLabel: "标签名称",
  tagAddHelp: "可使用小写字母、数字以及 . _ -（最多 32 个字符）。",
  tagAddButton: "添加规则",
  tagAddInvalid:
    "标签名称只能包含小写字母、数字以及 '.'、'_'、'-'，最多 32 个字符。",
  tagAddDuplicate: (tag: string) => `${tag} 的规则已存在。`,
  tagAddFull: (limit: number) => `规则最多为 ${limit} 条。`,
  tagProfileCount: "配置文件",
  tagProfileCountHelp: "生效配置中带有此标签的配置文件数。",
  tagAddRuleFor: (tag: string) => `为 ${tag} 添加规则`,
  optionsMenu: "设置项",
  optionsVersion: (version: string) => `版本 ${version}`,
  optionsProposalMark: "有待处理的建议",
  sectionAppearance: "常规",
  appearanceTitle: "显示",
  sectionSession: "会话",
  sectionDiagnostics: "诊断",
  sessionDetailsIntro: "在单独的窗口中打开当前会话的列表。",
  sessionDetailsOpen: "打开",
  sectionConsole: "AWS Console",
  stateReportTitle: "分享此扩展程序的状态",
  stateReportIntro:
    "报告问题时，请分享这段内容。配置文件、账号、角色和用户的名称已替换为 profile-1 这样的临时名称，相同的内容始终使用相同的临时名称。不包含凭证和令牌。",
  stateReportNames: "包含真实名称",
  stateReportNamesHint:
    "包含配置文件名、账号 ID、角色名，以及用户的名称或电子邮件地址。请勿贴到公开场所。",
  stateReportCopy: "复制",
  stateReportRefresh: "刷新",
  stateReportSave: "保存为文件",
  stateReportProblem: "报告问题",
  stateReportSaved: (name: string) => `已保存到下载文件夹，文件名为 ${name}。`,
  stateReportSavedNameCopied: (name: string) =>
    `已保存到下载文件夹，文件名为 ${name}。名称已复制到剪贴板。`,
  stateReportCopied: "已复制。",
  stateReportCopyFailed: "无法写入剪贴板。请从下方的文本框中复制。",
  stateReportFailed: "无法读取状态。",
  themeLabel: "外观",
  themeNames: {
    system: "跟随浏览器",
    light: "浅色",
    dark: "深色",
  },
  localeLabel: "显示语言",
  localeSystem: "跟随浏览器",
  lifecycleAutomationLabel: "会话自动处理",
  lifecycleAutomationHelp:
    "允许扩展程序注销、恢复已过期的会话，以及在会话列表中操作会话。",
  helpButtonLabel: (name: string) => `关于“${name}”`,
  featureHelp: {
    sameAccountRole:
      "选择同一账号中的另一个角色时，会询问是与当前会话并排打开，还是替换当前会话。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `其他账号的角色会作为单独的会话打开，因此可以同时打开多个。“${tabGroupingName}”开启期间，每个账号各有一个标签页分组。`,
    tagFilter:
      "按下弹出窗口左栏底部的标签，只列出带有所有已按下标签的配置文件。",
  },
  consoleEnhancementNames: {
    headerTint: "用配置文件的颜色为标题栏着色",
    quietSignOut: "退出登录时保留当前标签页",
    japaneseMenuFit: "日语显示时调整账号菜单宽度",
    tabGrouping: "按账号为 Console 标签页分组",
    sessionChooserNames: "在 AWS 的会话选择页面上显示配置文件名称",
    askBeforeSoleSession:
      "即使只有一个会话，打开不带账户的链接时也显示会话选择页面",
    signedOutDialogGuard: "关闭会话过期对话框时，不切换到其他会话",
    resumePrompt: "在已过期的页面上显示恢复按钮",
  },
  consoleEnhancementHelp: {
    headerTint: "用目标配置文件的颜色为控制台页眉着色。",
    quietSignOut:
      "退出登录后在后台标签页中打开 AWS 的会话选择页面，当前页面保持打开。",
    japaneseMenuFit: "在日语界面中将 AWS 的账号菜单加宽到适合内容的宽度。",
    tabGrouping: "按账号将控制台标签页归入分组；不会移动您自己创建的分组。",
    sessionChooserNames: "在 AWS 会话选择页面的每张卡片上添加配置文件名。",
    askBeforeSoleSession:
      "打开不带账户的 Console 链接时，即使只有一个会话，也会显示 AWS 的会话选择页面，而不是直接进入该会话。",
    signedOutDialogGuard:
      "点击会话过期对话框外部或按 Esc 时，不再跳转到其他会话。",
    resumePrompt:
      "过期的页面会显示恢复角色的按钮；在您按下之前不会执行任何操作。",
  },
  sameAccountSwitchingLabel: "同一账号内时，从已打开的会话直接切换",
  sameAccountSwitchingHelp:
    "source_profile 的会话未打开时，从同一账号中已打开的会话切换。",
  sameAccountEntryLegend: "在同一账号中选择另一个角色时",
  sameAccountEntryNames: {
    ask: "每次询问",
    add: "新增会话（沿用原方式）",
    replace: "替换会话",
  },
  sameAccountEntryHelps: {
    add: "每个角色作为单独的会话打开。",
    replace: "关闭当前会话后切换，并重新打开您所在的页面。",
  },
  spanMinutes: (minutes: number) => `${minutes} 分钟`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小时 ${minutes} 分钟`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
