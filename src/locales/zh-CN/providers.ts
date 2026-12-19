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
  sourceKindHelp: {
    "identity-center":
      "读取此 IAM Identity Center 中分配给您的账号和角色。此数据源没有设置项。",
    s3: "从 S3 读取一个配置对象。请在下方输入其 S3 URL。",
  },
  authStateNames: {
    connected: "已连接",
    unreachable: "无法连接 AWS",
    expired: "已过期",
    "not-connected": "未连接",
  },
  providersIntro:
    "Provider 为脚本获取配置。每个已启用的 Provider 作为一个数据源传给脚本。配置文件不是 Provider，在菜单中有单独的条目。",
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
  refreshAllHelp:
    "从每个已启用的 Provider 获取，并重新运行脚本。每一行显示各自的结果。",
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
  providerTooLarge:
    "Provider 列表太大，无法同步。请缩短名称、S3 键或 start URL，或删除一个 Provider。",
  columnName: "名称",
  columnKind: "类型",
  columnTarget: "目标",
  portal: "门户",
  columnAuth: "认证",
  columnSources: "数据源",
  providerSources: "数据源",
  providerSourcesHelp:
    "要从此连接获取的内容。两者都选时，脚本会从此 Provider 收到两个数据源。",
  providerSourcesRequired:
    "请至少选择一个数据源。一个都不选时，此 Provider 不会获取任何内容。",
  providerSourcesNone: "无",
  providerTags: "标签",
  editorAddTitle: "添加 Provider",
  detailsTitle: "Provider 详情",
  detailsSettingsTitle: "设置",
  providerName: "名称",
  providerNameHelp:
    "列表中显示的名称。重命名后，登录信息和已获取的数据保持不变。",
  providerNameFromSession:
    "配置文件中 sso-session 的名称。如需重命名，请编辑配置文件。",
  saveAndConnect: "保存并连接",
  s3ListAfterConnect: "连接后，即可从列表中选择账号和权限集。",
  providerKind: "类型",
  providerKindHelp:
    "S3 通过 IAM Identity Center 登录。本地服务是 127.0.0.1 上的 HTTP 端点。",
  projectKindHelp:
    "读取此浏览器已登录的 AWS 项目（Builder ID）。不保存令牌。每个浏览器只能有一个，名称固定为“AWS 项目”。保存时获取一次。",
  providerEnabled: "启用",
  providerEnabledHelp:
    "已停用的 Provider 会保留设置，但不会获取，也不会传给脚本。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登录",
  stateNotFetched: "尚未获取",
  uri: "S3 URL（s3://bucket/key）",
  uriHelp:
    "配置对象，格式为 s3://<bucket>/<key> 或 https://<bucket>.s3.<region>.amazonaws.com/<key>。保存时只请求访问该存储桶所在区域的主机。",
  s3Region: "存储桶区域",
  s3RegionHelp:
    "存储桶所在的区域。默认为 sso-session 的 sso_region。使用 https://<bucket>.s3.<region>.amazonaws.com/<key> 形式的 URL 时，使用 URL 中的区域。",
  s3RegionDefaultChoice: (region: string) => `默认（${region}）`,
  s3RegionOther: "输入区域",
  s3RegionTyped: "要输入的区域",
  bucketRegionElsewhere: (region: string) =>
    `存储桶位于 ${region}。请更正区域后再保存。`,
  bucketRegionUnverified:
    "无法确认存储桶的区域。请检查存储桶名称和区域后再次保存。",
  startUrl: "IAM Identity Center start URL",
  startUrlHelp: "例如 https://example.awsapps.com/start",
  oidcRegion: "OIDC 区域",
  oidcRegionHelp: "IAM Identity Center 实例所在的区域，例如 ap-northeast-1。",
  accountId: "AWS 账号 ID（12 位）",
  accountIdHelp: "拥有读取该对象的角色的账号。",
  roleName: "权限集",
  accountChoice: "AWS 账号",
  accountChoicePlaceholder: "选择账号",
  accountChoiceOther: "输入账号 ID",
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
    "从配置文件的 [sso-session …] 节中选择。IAM Identity Center 已添加过的会话不会列出。",
  identityCenterMethod: "连接方式",
  identityCenterMethodHelp:
    "门户会话使用浏览器中 AWS access portal 的登录状态，扩展程序不保存令牌。OIDC 同样使用浏览器中 IAM Identity Center 的登录状态，只保存客户端注册信息和一小时有效的访问令牌，不保存刷新令牌。令牌过期后，下一次操作会再次打开批准窗口；只要您仍处于登录状态，该窗口会自动关闭。门户 API 无法使用时，可以临时切换为 OIDC。",
  identityCenterMethodPortal: "门户会话（默认）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此 start URL 为 awsapps.com 形式，只能使用 OIDC。要使用门户会话，请将配置文件中的 sso_start_url 改为 app.aws 形式（https://ssoins-….portal.<region>.app.aws）。该 URL 可在 ~/.aws/config 的 sso_start_url 或 IAM Identity Center 控制台的设置中找到。",
  identityCenterPortalUnavailable:
    "门户会话需要 app.aws 形式的 start URL（https://ssoins-….portal.<region>.app.aws）。",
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
    "标签页中打开了尚未配置的 IAM Identity Center 门户时，在此处、工具栏图标和弹出窗口中提示添加。",
  providerCacheMaxAgeLabel: "重新获取列表前的时间（分钟）",
  providerCacheManual: "仅手动",
  providerCacheMaxAgeHelp:
    "打开弹出窗口或设置页面时，如果距上次获取已超过此时间，则重新获取。登录或连接之后以及手动刷新时始终会获取。",
  portalTabDialogTitle: "添加门户",
  portalTabDialogMessage: (startUrl: string) =>
    `将在配置文件中添加一个 sso_start_url 为 ${startUrl} 的 [sso-session …] 节，然后继续添加 Provider。`,
  portalTabSessionName: "sso-session 名称",
  portalTabAddFailed: (name: string) =>
    `无法将 [sso-session ${name}] 添加到配置文件。`,
  providersRefreshed: (updated: string) =>
    `已按配置文件更新 ${updated} 个 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 个 Provider 使用的 sso-session 已不在配置文件中。未删除任何内容。请重新添加该会话，或删除该 Provider。`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} 个 Provider 的 [sso-session] 已不在配置文件中。这些 Provider 会保留，保存时会将其重新添加到配置文件。`,
  roleNameHelp:
    "读取该对象的 IAM Identity Center 权限集名称。可包含 *，也可用逗号分隔列出多个。使用第一个恰好匹配一个已分配权限集的模式。",
  signedInAs: "当前登录为",
  keyVariables: "S3 键可用的变量",
  keyVariablesHelp:
    "用于 S3 URL 的键部分，例如 users/{sso_user_name}/roles.ini。每次获取时替换为当前登录用户的值。",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]：${problem} 在修复之前，其 Provider 不会读取 S3。`,
  iniS3ProblemNames: {
    "key-unknown": "含有扩展不认识的 sws_s3_ 键。",
    "url-invalid": "sws_s3_url 不是 S3 URL（s3://bucket/key）格式。",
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
  pendingHelp:
    "连接时会请求访问其 IAM Identity Center 和 S3 存储桶，然后登录。在您允许之前，不会保存或获取任何内容。",
  pendingHelpIdentityCenter:
    "连接时会请求访问其 IAM Identity Center，然后登录。在您允许之前，不会保存或获取任何内容。",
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
  lastFetchLocal: "仅记录在此浏览器中，不会同步。",
  loopback: "本地服务 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 设置",
  optionsIntro:
    "在此管理 Provider、配置文件和诊断日志。弹出窗口只显示连接状态和操作。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "配置文件",
  manualFieldLabel: "INI",
  sectionScript: "脚本",
  sectionAssistant: "借助 AI 进行设置",
  sectionEffective: "生效配置",
  sectionTags: "标签",
  tagsIntro:
    "规则从上往下应用。在与配置文件标签匹配的规则中，位置最靠上的规则决定其颜色和排序权重。配置文件自身的 color 和 sws_priority 优先于所有规则；对于颜色，可以通过下方的设置让规则优先。",
  tagPreferColorLabel: "让标签颜色优先于配置文件自身的 color",
  tagPreferColorHelp:
    "开启后，与带颜色的规则匹配的配置文件即使有自身的 color，也会使用规则的颜色。适用于所有配置文件都写有 color 的情况，例如从 AESR 迁移过来的配置。排序权重不受影响。",
  tagsDetail:
    "标签设为“仅搜索时列出”的配置文件，在搜索或在弹出窗口中选择该标签之前，不会出现在弹出窗口的列表中。颜色显示在弹出窗口的列表和 AWS Console 的标题栏中。仅当弹出窗口的排序方式为“按 sws_priority”时，排序权重才生效。",
  tagRulesTitle: "规则",
  tagRulesEmpty:
    "尚无规则。请从下方列表中选择一个标签，或输入标签名称进行添加。",
  tagRuleListed: "列出方式",
  tagListingNames: {
    always: "始终列出",
    search: "仅搜索时列出",
  },
  tagRuleListedSearchHint:
    "在搜索或在弹出窗口中选择此标签之前，带有此标签的配置文件不会出现在弹出窗口的列表中。",
  tagRuleColor: "颜色",
  tagRuleNoColor: "不设颜色",
  tagRuleColorCode: "颜色代码",
  tagRuleColorInvalid: "请输入颜色代码，例如 #1a73e8。",
  tagRulePriority: "排序权重（sws_priority）",
  tagRulePriorityHelp: "留空则不设权重。",
  tagRulePriorityInvalid: (limit: number) =>
    `请输入 -${limit} 到 ${limit} 之间的整数。`,
  tagRuleMoveUp: "上移",
  tagRuleMoveUpFor: (tag: string) => `将 ${tag} 的规则上移`,
  tagRuleMoveDown: "下移",
  tagRuleMoveDownFor: (tag: string) => `将 ${tag} 的规则下移`,
  tagRuleDelete: "删除",
  tagRuleDeleteFor: (tag: string) => `删除 ${tag} 的规则`,
  tagAddLabel: "标签名称",
  tagAddHelp:
    "小写字母、数字以及 '.'、'_'、'-'，最多 32 个字符。新规则默认为“始终列出”。",
  tagAddButton: "添加规则",
  tagAddInvalid:
    "标签名称只能包含小写字母、数字以及 '.'、'_'、'-'，最多 32 个字符。",
  tagAddDuplicate: (tag: string) => `${tag} 的规则已存在。`,
  tagAddFull: (limit: number) => `规则最多为 ${limit} 条。`,
  tagsInConfigTitle: "配置中的标签",
  tagsInConfigHelp:
    "生效配置中各配置文件的标签，以及带有每个标签的配置文件数量。可以为任意标签添加规则。",
  tagsInConfigEmpty:
    "配置中尚无标签。在配置文件的 sws_tags 中写入后，将显示在此处。",
  tagCount: (count: number) => `${count} 个配置文件`,
  tagHasRule: "已有规则",
  tagAddRuleFor: (tag: string) => `为 ${tag} 添加规则`,
  optionsMenu: "设置项",
  optionsVersion: (version: string) => `版本 ${version}`,
  optionsProposalMark: "有待处理的建议",
  sectionAppearance: "常规",
  appearanceTitle: "显示",
  appearanceIntro: "此设置页面和弹出窗口的外观。",
  sectionSession: "会话",
  sessionIntro: "切换角色时如何创建和保持会话。",
  sectionConsole: "AWS Console",
  stateReportTitle: "分享此扩展程序的状态",
  stateReportIntro:
    "报告问题时请粘贴此内容。其中原样包含配置文件名称、账号 ID 和角色名称，不包含凭证和令牌。",
  stateReportCopy: "复制",
  stateReportRefresh: "刷新",
  stateReportSave: "保存为文件",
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
    "自动恢复切换后角色的会话，并在过期前续期。关闭后，只有在您操作时才会续期和恢复。",
  detailsSummary: "详情",
  helpButtonLabel: (name: string) => `关于“${name}”`,
  featureHelp: {
    sameAccountRole:
      "在弹出窗口中选择同一账号的另一个角色时，会询问是与当前会话并排打开，还是关闭当前会话后切换过去。并排打开后，两个会话会同时保持打开。",
    resume:
      "会话过期后，页面会显示恢复角色的按钮。按下之前不会发生任何事。按下后会恢复角色，并重新打开同一页面。",
    sessionsSideBySide: (tabGroupingName: string) =>
      `切换到其他账号的角色会打开新的会话，因此生产环境和开发环境可以同时保持打开。AWS Console 的标题栏会显示每个配置文件的颜色。“${tabGroupingName}”开启时，每个账号的标签页会归入各自的分组。`,
    tagFilter:
      "设有规则的标签会显示在弹出窗口左栏的底部。按下标签，只列出带有所有已按下标签的配置文件；再按一次则取消该标签。选择会保留在此设备上。",
  },
  consoleEnhancementsLabel: "对 AWS Console 所做的更改",
  consoleEnhancementsHelp:
    "本扩展程序对 AWS Console 页面所做的更改。每项都可以单独关闭。",
  consoleEnhancementNames: {
    headerTint: "用配置文件的颜色为标题栏着色",
    quietSignOut: "退出登录时保留当前标签页",
    renewalNotice: "会话在后台续期时显示提示",
    japaneseMenuFit: "日语显示时调整账号菜单宽度",
    tabGrouping: "按账号为 Console 标签页分组",
    sessionChooserNames: "在 AWS 的会话选择页面上显示配置文件名称",
    signedOutDialogGuard: "关闭会话过期对话框时，不切换到其他会话",
    resumePrompt: "在已过期的页面上显示恢复按钮",
  },
  consoleEnhancementHelp: {
    headerTint:
      "如果切换到的配置文件设置了颜色，Console 的标题栏会使用该颜色。",
    quietSignOut:
      "AWS 每次退出登录后都会打开会话选择页面。开启后，这会在后台标签页中进行，当前页面保持打开。",
    renewalNotice:
      "续期不会改变页面上的任何内容。开启后，页面会显示会话已续期的提示。",
    japaneseMenuFit:
      "日语显示时，AWS 的账号菜单比其边框更宽，边缘的按钮需要滚动才能点到。开启后，菜单会加宽以完整显示。",
    tabGrouping:
      "按账号为标签页分组，组名取自 aws_account_name，若没有则取 AWS 账号别名。两者都没有的账号不分组。",
    sessionChooserNames:
      "AWS 的会话选择页面按账号 ID 和角色列出会话。此功能在每张卡片顶部添加配置文件名称，不更改其他内容。",
    signedOutDialogGuard:
      "会话过期时，AWS 会显示一个对话框。点击对话框外侧或按 Esc 会不经询问就将标签页切换到另一个已打开的会话。开启后，这些操作不起作用。对话框中的登录按钮会重新加载同一页面。",
    resumePrompt:
      "在会话已过期的页面上显示“恢复此角色”按钮。关闭后，仍可从弹出窗口恢复。",
  },
  consoleEnhancementDetail: {
    renewalNotice: "提示的作用是让您记住会话会过期。",
    tabGrouping: "您自己创建的分组中的标签页不会被移动。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "同一账号内时，从已打开的会话直接切换",
  sameAccountSwitchingHelp:
    "source_profile 的会话未打开，但同一账号中恰好有一个会话已打开时，改从该会话发起切换。",
  sameAccountSwitchingDetail:
    "在 ~/.aws/config 中，role_arn 通过其 source_profile 到达，默认也从那里发起切换。此设置不会授予额外权限：发出的请求与 Console 的“切换角色”页面发出的相同，仍由角色的信任策略决定。改变的只是由您的哪个会话发出该请求。",
  sameAccountEntryLegend: "在同一账号中选择另一个角色时",
  sameAccountEntryHelp:
    "选择与当前标签页属于同一账号的角色时的行为。选择其他账号的角色时，始终新增一个会话。",
  sameAccountEntryNames: {
    ask: "每次询问",
    add: "新增会话（沿用原方式）",
    replace: "替换会话",
  },
  sameAccountEntryHelps: {
    ask: "每次在新增和替换之间选择。这是默认值。",
    add: "AWS 的默认行为。每个角色各自作为一个会话打开，因此会多出一个会话。",
    replace:
      "关闭当前会话，进行切换，并在新会话中打开同一页面。会话数量保持不变。",
  },
  sameAccountEntryDetail: {
    ask: "替换会关闭一个会话，因此不应在不询问的情况下进行。",
    replace: "切换仍从源会话发起，因此角色之间无需互相信任。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} 分钟`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小时 ${minutes} 分钟`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
