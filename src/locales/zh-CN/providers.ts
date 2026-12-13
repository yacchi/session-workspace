import type { ProvidersCopy } from "../en/providers";

export const providersCopyZhCN: ProvidersCopy = {
  select: "要操作的 Provider",
  selectHelp: "Connect、Fetch 和 Disconnect 作用于所选的 Provider。",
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
      "读取通过此连接所授权的 IAM Identity Center 中已分配的账号和角色。它没有自己的设置。",
    s3: "从 S3 读取一个配置对象。读取位置在下方设置。",
  },
  authStateNames: {
    connected: "已连接",
    unreachable: "无法连接 AWS",
    expired: "已过期",
    "not-connected": "未连接",
  },
  providersIntro:
    "已配置的配置 Provider。每个已启用的 Provider 向脚本提供一个数据源。手动配置在菜单中有自己的条目。",
  providersEmpty: "尚未配置 Provider。",
  providersUnreadable: "无法读取 Provider 列表。未删除任何内容。",
  providersNone: "未配置 Provider。",
  providerAdd: "添加 Provider",
  providerRemove: "删除",
  providerRemoveTitle: "删除 Provider",
  providerRemoveConfirm: (name: string) =>
    `要删除 Provider“${name}”吗？其授权状态和已获取的数据也会一并删除。`,
  rowDetails: "详情",
  rowEnable: "启用",
  rowRunning: "进行中",
  rowSignIn: "登录",
  listStatusScope: "Provider 列表：",
  refreshAll: "全部 Fetch",
  refreshAllHelp:
    "从每个已启用的 Provider 进行 Fetch，并重新运行脚本。每个 Provider 的结果显示在其所在行中。",
  refreshRunning: "正在 Fetch…",
  refreshSkipped: "已停用，已跳过。",
  refreshNone: "没有可刷新的已启用 Provider。请先启用一个。",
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
      parts.push(`${result.failed} 个失败，各自的结果显示在对应行中。`);
    if (result.skipped > 0)
      parts.push(`已跳过 ${result.skipped} 个已停用的 Provider。`);
    return parts.join("");
  },
  detailsEdit: "编辑设置",
  detailsClose: "关闭",
  discardTitle: "放弃编辑",
  discardMessage: "此次编辑有未保存的更改。要放弃并返回详情吗？",
  discardKeep: "继续编辑",
  discardConfirm: "放弃更改",
  providerTooLarge:
    "Provider 列表将超过可同步的大小上限。请缩短名称、S3 键或 start URL，或删除一个 Provider。",
  columnName: "名称",
  columnKind: "类型",
  columnTarget: "目标",
  portal: "门户",
  columnAuth: "认证",
  columnSources: "数据源",
  providerSources: "数据源",
  providerSourcesHelp:
    "此连接要读取的内容。每个已启用的数据源向脚本提供一个条目，因此两者都启用时会提供两个条目。",
  providerSourcesRequired:
    "请至少选择一个数据源。不读取任何内容的连接不会获取任何数据。",
  providerSourcesNone: "无",
  editorAddTitle: "添加 Provider",
  detailsTitle: "Provider 详情",
  detailsSettingsTitle: "设置",
  providerName: "名称",
  providerNameHelp:
    "列表中显示的名称。重命名 Provider 不会使其丢失授权或已获取的数据。",
  providerKind: "类型",
  providerKindHelp:
    "S3 通过 IAM Identity Center 进行认证。本地服务是 127.0.0.1 上的 HTTP 端点。",
  projectKindHelp:
    "读取此浏览器已登录的 AWS 项目（Builder ID）。不保存令牌。每个浏览器只能有一个，名称固定为“AWS 项目”。保存时会立即 Fetch 一次。",
  providerEnabled: "启用",
  providerEnabledHelp: "停用后保留设置，但不再进行 Fetch，也不会传给脚本。",
  cancel: "取消",
  stateDisabled: "已停用",
  stateSignedOut: "未登录",
  stateNotFetched: "尚未获取",
  uri: "S3 URI (s3://bucket/key)",
  uriHelp:
    "配置对象的准确位置，格式为 s3://<bucket>/<key> 或 https://<bucket>.s3.<region>.amazonaws.com/<key>。保存时只会请求该存储桶区域主机的权限。",
  s3Region: "存储桶区域",
  s3RegionHelp:
    "存储桶所在的区域。默认值为 sso-session 的 sso_region。若以 https://<bucket>.s3.<region>.amazonaws.com/<key> 的形式填写 S3 位置，则使用该 URL 中的区域。",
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
  roleName: "角色名称",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `连接到 ${startUrl}（${region}）。`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `手动配置中的 [sso-session ${sessionName}]。连接到 ${startUrl}（${region}）。请在手动配置中修改。`,
  identityCenterSessionHelp:
    "从手动配置的 [sso-session …] 中选择。已添加的不会出现在此处。",
  identityCenterMethod: "连接方式",
  identityCenterMethodHelp:
    "门户会话借用浏览器中已有的 AWS access portal 会话；扩展程序不保存令牌。OIDC 同样借用浏览器中 IAM Identity Center 的登录状态。它只保留客户端注册信息和一小时的访问令牌，不保留 refresh token。令牌过期后，下一次操作会再次打开授权窗口，在该登录状态有效期间会自动关闭。当门户的 API 无法使用时，可以临时切换为 OIDC。",
  identityCenterMethodPortal: "门户会话（默认）",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "此 start URL 为 awsapps.com 形式，因此只能使用 OIDC。要使用门户会话，请将手动配置中的 sso_start_url 设为 app.aws 形式（https://ssoins-….portal.<region>.app.aws）。可在 ~/.aws/config 的 sso_start_url 或 IAM Identity Center 控制台设置中确认该 URL。",
  identityCenterPortalUnavailable:
    "门户会话需要 app.aws 形式的 start URL（https://ssoins-….portal.<region>.app.aws）。",
  portalAwaitingSignIn:
    "已在单独的窗口中打开 AWS access portal。登录完成后窗口会自动关闭，操作随即继续。",
  portalSessionRemaining: "门户会话剩余时间",
  portalBroken:
    "AWS access portal 的 API 返回了与预期不符的响应。可能是 AWS 端的变更导致其无法使用。可以临时切换为 OIDC 方式。",
  portalSwitchToOidc: "临时切换为 OIDC",
  portalSwitchedToOidc:
    "已切换为 OIDC 方式。请使用 Connect 登录。要恢复为门户会话，请在详情编辑中重新选择“连接方式”。",
  identityCenterNoSession:
    "没有可添加的 sso-session。请先在手动配置中写入一个 [sso-session …] 并启用。",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `较早的设置直接指定了账号 ${accountId} 中的角色 ${roleName}。选择 profile 后将被替换。`,
  providersRefreshed: (updated: string) =>
    `已按手动配置更新 ${updated} 个 Provider。`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} 个 Provider 所对应的 sso-session 已不在手动配置中。未删除任何内容：请恢复该 session，或删除该 Provider。`,
  fetchProfile: "用于读取的 Profile",
  fetchProfileHelp:
    "手动配置中 [profile …] 的名称。非权限集的角色也可以通过该 profile 已描述的链路访问。读取 S3 时必填。由早期版本设置了账号和角色的 Provider，若此项为空则继续使用原有设置。",
  roleNameHelp: "IAM Identity Center 的权限集名称；需要对该对象具有读取权限。",
  signedInAs: "当前登录为",
  sessionRemaining: "会话剩余时间",
  lastFetch: "上次 Fetch",
  lastFetchNever: "尚未 Fetch。",
  lastFetchOk: (when: string) => `${when} 成功。`,
  lastFetchFailed: (when: string, code: string) => `${when} 失败（${code}）。`,
  lastFetchLastSuccess: (when: string) => `上次成功时间：${when}。`,
  lastFetchLocal: "此记录仅保存在本浏览器中，不会同步。",
  loopback: "本地服务 URL",
  loopbackHelp: "例如 http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace 设置",
  optionsIntro:
    "在此管理配置 Provider、手动配置和诊断日志。弹出窗口仅显示连接状态和操作。",
  sectionProvider: "Provider",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "手动配置",
  manualFieldLabel: "INI",
  sectionScript: "脚本",
  sectionAssistant: "借助 AI 进行设置",
  sectionEffective: "生效配置",
  sectionTags: "标签",
  tagsIntro:
    "标签相关设置。规则从上往下读取：在与 profile 标签匹配的规则中，列表中位置较靠上的规则决定其颜色和排序权重。profile 自身的 color 和 sws_priority 优先于所有规则。",
  tagRulesTitle: "规则",
  tagRulesEmpty:
    "尚无规则。请从下方列表中选择一个标签，或输入标签名称进行添加。",
  tagRuleListed: "列出方式",
  tagListingNames: {
    always: "始终列出",
    search: "仅搜索时列出",
  },
  tagRuleListedSearchHint:
    "在搜索或在弹出窗口中选择此标签之前，带有此标签的 Profile 不会出现在弹出窗口的列表中。",
  tagRuleColor: "颜色",
  tagRuleNoColor: "不设颜色",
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
    "生效配置中各 profile 所带的标签，以及带有每个标签的 profile 数量。没有规则的标签也可以添加规则。",
  tagsInConfigEmpty:
    "配置中尚无标签。在 profile 的 sws_tags 中写入后，将显示在此处。",
  tagCount: (count: number) => `${count} 个 Profile`,
  tagHasRule: "已有规则",
  tagAddRuleFor: (tag: string) => `为 ${tag} 添加规则`,
  optionsMenu: "设置项",
  optionsProposalMark: "有待处理的建议",
  sectionAppearance: "常规",
  appearanceTitle: "显示设置",
  appearanceIntro: "此设置页面和弹出窗口的外观。",
  sectionSession: "会话",
  sessionIntro: "切换角色时，会话如何创建以及如何保持。",
  sectionConsole: "AWS Console",
  stateReportTitle: "分享此扩展程序的状态",
  stateReportIntro:
    "报告问题时请粘贴此内容。其中原样包含 profile 名称、账号编号和角色名称，不包含凭证和令牌。",
  stateReportCopy: "复制",
  stateReportRefresh: "重新读取",
  stateReportSave: "保存为文件",
  stateReportSaved: (name: string) => `已保存到下载文件夹，文件名为 ${name}。`,
  stateReportSavedNameCopied: (name: string) =>
    `已保存到下载文件夹，文件名为 ${name}。名称已复制到剪贴板。`,
  stateReportCopied: "已复制。",
  stateReportCopyFailed: "无法写入剪贴板。请从下方的文本框中手动复制。",
  stateReportFailed: "无法读取状态。",
  themeLabel: "配色",
  themeNames: {
    system: "跟随浏览器",
    light: "浅色",
    dark: "深色",
  },
  localeLabel: "显示语言",
  localeSystem: "跟随浏览器",
  lifecycleAutomationLabel: "会话自动处理",
  lifecycleAutomationHelp:
    "自动延续切换后角色的会话，并在到期前自动续期。关闭后，续期和延续仅在您主动操作时进行。",
  detailsSummary: "详情",
  consoleEnhancementsLabel: "对 AWS Console 所做的更改",
  consoleEnhancementsHelp:
    "本扩展程序对 AWS Console 自身页面所做的更改。每项都可以单独关闭。",
  consoleEnhancementNames: {
    headerTint: "用 Profile 的颜色为标题栏着色",
    quietSignOut: "退出登录时不夺取您正在阅读的标签页",
    renewalNotice: "会话在后台续期时予以提示",
    japaneseMenuFit: "在日语显示下让账号菜单能完整显示（规避 AWS 的问题）",
    tabGrouping: "将 Console 标签页归入 Chrome 标签组",
    sessionChooserNames: "在 AWS 的会话选择页面上显示 Profile 名称",
    signedOutDialogGuard: "关闭会话过期对话框时，不切换到其他会话",
    resumePrompt: "在已过期的页面上显示恢复按钮",
  },
  consoleEnhancementHelp: {
    headerTint:
      "如果切换到的 Profile 设置了颜色，则用该颜色为 Console 的标题栏着色。",
    quietSignOut:
      "AWS 每次退出登录都会跳转到会话选择页面。开启后，这一跳转在后台标签页中进行，您正在阅读的页面保持不变。",
    renewalNotice:
      "续期本身不可见：页面上没有任何变化，该标签页已经处于新的会话之中。",
    japaneseMenuFit:
      "日语显示时，AWS 的账号菜单会超出自身宽度，边缘的按钮需要滚动才能点到。开启后，该元素会允许扩展到内容的宽度。",
    tabGrouping:
      "同时打开多个会话时，标签栏的排列无法显示每个标签属于哪个账号。此功能按账号对标签进行归组，名称取自 aws_account_name，若没有则取 AWS 的账号别名。两者都没有的账号不会被归组。默认关闭。",
    sessionChooserNames:
      "AWS 的会话选择页面按账号编号（每四位一组）和角色列出会话。您记住的是 Profile 的名称，因此会在每张卡片顶部添加该名称。AWS 放置的内容不会被更改。",
    signedOutDialogGuard:
      "会话过期时 AWS 会显示一个对话框；点击其外侧或按下 Esc 会不经询问地移到另一个仍然有效的会话。开启后，这些操作将不起作用。对话框中的登录按钮改为重新加载页面，由 AWS 自己的会话选择页面决定进入哪个会话。",
    resumePrompt:
      "在会话已过期的页面上显示“恢复”按钮。即使关闭，过期情况仍会被记录，因此扩展程序的弹出窗口依然可以恢复会话。",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "正因为看不见，才需要提示。若保持沉默，您会误以为 AWS Console 不会过期，直到在没有此扩展程序的浏览器上才发现并非如此。",
    japaneseMenuFit:
      "默认关闭，是因为要修复的是 AWS 自身的标记。此列表中的其他设置都只触及本扩展程序添加到页面上的内容。溢出是在未安装扩展程序的状态下实测的。它不指定尺寸，只放宽一个限制，因此等 AWS 修好布局那天，此设置不会与之冲突，而是变得无关紧要。",
    tabGrouping:
      "默认关闭，是因为它触及的是浏览器而非页面。标签栏是读者自己的布置，与其打开的其他所有标签页共享；替没有要求的人重新排列它，比此处的任何其他功能都是更大的越权。名称始终按账号决定，这样分组的数量就不会超过打开的账号数量。若同一账号的两个 Profile 给出的名称不同，则两者都不采用，该账号也不归组。位于读者自建分组中的标签页保持不动。位于本功能命名的分组中的标签页，在其会话切换到另一账号时会被重新归组；若只归组一半，标签栏对该标签页的显示就会失实。被拖到其他窗口的标签页会被放回，因为 Chrome 在移动过程中已将其移出了分组。",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "同一账号内时，从已打开的会话直接切换",
  sameAccountSwitchingHelp:
    "声明的 source_profile 未打开，且目标所在账号中恰好有一个会话已打开时，改从该会话发起切换。因此在同一账号内从 ReadOnly 切换到 Admin 可以按字面意思完成。",
  sameAccountSwitchingDetail:
    "~/.aws/config 中写明 role_arn 须通过 source_profile 才能到达，默认也是按此从该处发起切换。此设置不会增加任何权限：发出的请求与 Console 自身的角色切换页面相同，能否承担仍由同样的信任策略决定。改变的只是由您自己的哪个会话发出该请求。",
  sameAccountEntryLegend: "选择当前屏幕上已有账号的角色时",
  sameAccountEntryHelp:
    "所选角色与您正在查看的标签页属于同一账号时的行为。选择其他账号时，始终照旧新增一个会话。",
  sameAccountEntryNames: {
    ask: "每次询问",
    add: "新增会话（保持原样）",
    replace: "替换会话",
  },
  sameAccountEntryHelps: {
    ask: "在真正需要时，在新增和替换之间选择。这是默认值。",
    add: "Prism 原本的行为。每个角色各占一个独立的槽位，因此主机名会改变，并多出一个会话。",
    replace:
      "关闭您正在查看的会话后进行切换，并将已打开的页面带到新会话的主机上。路径保持不变，会话数量也不会增加。",
  },
  sameAccountEntryDetail: {
    ask: "替换会关闭一个会话，这不应在不声不响中发生；而若直接关闭此选项，又没有人会发现它的存在。",
    replace:
      "切换仍从 base 发起，因此角色之间无需互相信任。这使得在拥有数百个账号的环境中也便于管理。",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} 分钟`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} 小时 ${minutes} 分钟`,
  spanDays: (days: number) => `${days} 天`,
  signedInNameEmail: (name: string, email: string) => `${name}（${email}）`,
};
