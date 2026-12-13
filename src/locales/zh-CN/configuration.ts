import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyZhCN: ConfigurationCopy = {
  renewBeforeMinutesLabel: "期限前多少分钟续期",
  renewBeforeMinutesHelp:
    "会话时长由 AWS 决定。这里决定在会话结束前多久开始续期。",
  renewalNoticeSecondsLabel: "显示的秒数",
  renewalNoticeSecondsHelp: "设为 0 则一直显示，直到手动关闭。",
  autoRefreshLabel: "自动 Fetch 间隔",
  autoRefreshHelp: "对所有 Provider 生效：配置最多允许过时多久。",
  autoRefreshDetail:
    "Fetch 本身会在即将使用扩展程序时进行——打开 AWS Console 标签页、打开弹出窗口或打开设置页面时——并且只针对已到期的 Provider。无人使用时不会 Fetch。",
  autoRefreshNames: {
    "0": "关闭",
    "15": "15 分钟",
    "60": "1 小时",
    "360": "6 小时",
    "1440": "24 小时",
  },
  effectiveIntro:
    "实际在用的 Profile：每个已启用的 Provider 与手动配置，经脚本处理后的结果。此处未列出的 Profile 不会被使用。",
  effectiveRefresh: "刷新",
  effectiveEmpty:
    "尚无生效的配置。请从某个 Provider 执行 Fetch，或启用手动配置。",
  effectiveRevision: (revision: string) => `配置版本 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `可切换的 Profile ${usable} 个 / 共 ${total} 个`,
  effectiveNotSwitchable: "没有可切换的 Profile：使用此配置无法切换角色。",
  effectiveFilter: "筛选 Profile",
  effectiveColumnsSummary: "显示的列",
  effectiveFilterHelp:
    "匹配 Profile 名称、账号、角色、出处和标签。用空格分隔多个词，则要求全部匹配。",
  effectiveFilterEmpty: "没有符合筛选条件的 Profile。",
  effectiveNoProfiles:
    "脚本处理后没有留下任何 Profile。请检查取得的内容，或脚本的筛选逻辑。",
  columnProfile: "Profile",
  columnDisplay: "显示名称",
  columnAccountRole: "账号 / 角色",
  columnAccountName: "账号名称",
  columnColor: "color",
  columnTags: "标签",
  columnOrigin: "出处",
  columnRenew: "自动续期",
  columnUses: "使用次数",
  columnUsesHelp: "此设备上通过弹出窗口切换的次数",
  columnUsable: "可用性",
  effectiveOriginManual: "手动配置",
  effectiveOriginDerived: "由脚本生成",
  effectiveOriginMultiple: (names: string) => `多个 Provider：${names}`,
  effectiveOriginUnknown: (id: string) => `未知的 Provider（${id}）`,
  effectiveRenewOn: "开启",
  effectiveRenewOff: "关闭",
  effectiveUsable: "可用",
  effectiveUnusable: "不可用",
  effectiveBase: "基础 Profile（不是切换目标）",
  effectiveSortBy: (column: string) => `按 ${column} 排序`,
  effectiveResizeColumn: (column: string) => `调整列 ${column} 的宽度`,
  effectiveResetWidths: "恢复自动列宽",
  effectiveShowAll: (shown: string, total: string) =>
    `正在显示 ${shown} 个，点击显示全部 ${total} 个`,
  effectiveNoColor: "未设置 color",
  effectiveColorOwn: "Profile 自身",
  effectiveFromTag: (tag: string) => `来自标签 ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（来自标签 ${tag}）`,
  effectiveNoAccountName: "没有账号名称",
  effectiveNoDisplayName: "没有显示名称",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "未关联 Profile 的诊断信息",
  effectiveFailed: "无法读取实际生效的配置。",
  scriptSavedWithProvider:
    "将取得的内容和手动输入的内容转换为角色切换用的 Profile，并决定弹出窗口的操作与列表的显示方式的 JavaScript。转换由 pipeline 负责：所有来源都经过它处理，因此颜色、筛选和显示名称都在这里决定。弹出窗口的操作与列表由 controls 和 visibleProfiles 决定（两者都可省略）。它属于 Provider 定义，由所有 Provider 共享，而不是每个 Provider 单独持有。已为您预装默认脚本。",
  manualHelp:
    "粘贴 INI 并启用。可以原样粘贴 AESR 格式的 INI。这不是 Provider 之一：它与 Provider 并列，随时可用。粘贴在此处的内容会与所有已启用的 Provider 一起经过脚本处理，并参与生效配置。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "启用配置",
  manualDiagnosticLine: (line: string) => `第 ${line} 行：`,
  manualValidating: "正在验证配置…",
  manualActivated: "配置已启用。",
  manualRejected: "配置被拒绝。",
  manualNoUsableProfile:
    "没有可启用的 Profile。仅有 [sso-session] 无法启用，请添加一个使用它的 [profile …] 段。",
  manualFailed: "配置启用失败。",
  fieldInvalid: (label: string) => `${label} 的值无效。`,
  originsRevoked: "已登录，但此连接未被允许访问 AWS。请按 Connect 重新允许。",
  notConnectedYet: "尚未连接。按下 Connect 后，将请求允许访问 AWS 并进行登录。",
  diagnosticsTitle: "诊断日志",
  diagnosticsClear: "清除诊断日志",
  diagnosticsRefresh: "刷新诊断日志",
  diagnosticsEmpty: "没有诊断日志。",
  rejectionTitle: "被拒绝的配置详情",
  rejectionEmpty: "没有被拒绝的配置。",
  severityLabel: (severity: string) =>
    ({ error: "错误", warning: "警告", info: "信息" })[
      severity.toLowerCase()
    ] ?? "诊断",
  sectionStorage: "配置同步",
  storageIntro:
    "选择配置仅保存在此浏览器，还是通过 Chrome sync 同步到您的其他设备。此选择属于此 Chrome 配置文件本身，从不同步。",
  storageSynced: "会同步：Provider 定义、显示设置、手动配置 (INI)、脚本。",
  storageNotSynced:
    "不会同步：认证运行时状态（访问令牌、OIDC 客户端密钥、AWS 临时凭证）、诊断日志、会话注册表、进行中的转换、自动续期状态、授权窗口位置、设置页面上次打开的项目，以及从 S3 取得的配置（会根据其 Provider 定义重新取得）。",
  storageMode: "保存位置",
  storageModeNames: {
    local: "仅此浏览器",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "使用 Chrome sync 时，上方的设置会同步到登录同一 Chrome 配置文件的所有设备。",
  storageApply: "更改保存位置",
  storageSwitchedToSync: "已切换到 Chrome sync。当前配置已上传。",
  storageSwitchedToLocal:
    "已切换为仅此浏览器。同步中的值已复制到本地，之后不再写入同步。同步中的副本保留未动，以便您的其他设备继续正常工作。",
  storageSwitchFailed: "更改保存位置失败。",
  storageBudgetTitle: "同步用量",
  storageBudgetItem: "项目",
  storageBudgetSize: "压缩后大小",
  storageBudgetState: "状态",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `总计已用 ${used}，共 ${budget}（Chrome sync 上限 ${quota}）`,
  storageItemNames: {
    "configuration.manualIni": "手动配置 (INI)",
    "configuration.script": "脚本",
    "configuration.provider.settings": "Provider 定义",
    "settings.ui": "显示设置",
  },
  storageStateNames: {
    synced: "已同步",
    "local-mode": "仅此浏览器",
    pending: "尚未写入同步（并非空间问题）",
    "too-large": "过大，无法同步；保存在本地",
    "quota-exceeded": "同步空间已满；保存在本地",
    absent: "未设置",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同步区域已满，因此保存在本地（总计 ${used}，共 ${budget}）。占用空间的是 ${filled}。`,
  storageQuotaNothingStored:
    "没有本扩展程序的任何项目（其他程序正在占用同步区域）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `部分项目无法同步，仅保存在此浏览器中：${detail}`,
  storageRemoteChanged: "配置已在其他设备上更改，此页面已刷新。",
  storageLocalTitle: "仅保存在此设备上的内容",
  storageLocalSource: "取得的 Source 数据",
  storageLocalCache: "脚本运行后的配置（缓存）",
  storageLastRun: (when: string) => `脚本最后运行时间：${when}`,
  storageNeverRun: "脚本尚未运行。",
  storageCacheStale: (code: string, when: string) =>
    `自 ${when} 起脚本持续失败（${code}）。当前使用的配置是最后一次成功的结果。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "保存",
  scriptUnsaved: "有未保存的更改。保存前不会生效。",
  scriptSaveNeedsTrial:
    "请先运行“试运行（不保存）”。脚本在您的真实来源上证明可以正常工作后，才会安装。",
  scriptRestoreDefault: "恢复默认脚本",
  scriptRestoreDefaultHelp: "放弃编辑内容，恢复为扩展程序附带的默认脚本。",
  scriptRestoreConfirm: "放弃编辑器中的内容并恢复默认脚本吗？",
  scriptIsDefault: "当前仍是默认脚本。",
  scriptTypesTitle: "类型参考",
  scriptTypesHelp:
    "脚本接收的 Source 与返回的 Profile 的结构。这是扩展程序附带的原始文件，在本地保存一份副本，编辑器即可获得相同的类型提示。",
  scriptTypesFile: (path: string) => `附带位置：${path}`,
  assistantEntry: "与 AI 一起编写",
  assistantTarget: (name: string) => `请求对象：${name}`,
  aiMessageHelp:
    "点击“交给 AI 代理”会复制一条供代理粘贴的请求，本页面负责回应代理。代理会读取当前设置，并通过具体示例询问想要做出哪些变更；请在那里回答。代理可以在真实输入上检查和预览拟定的手动配置与脚本、展示其提议，并重新取得 Provider。只有在“允许 AI 采用”开启时，它才能采用自己的提议；否则，提议在您亲自采用之前永远不会被保存或启用。“复制消息”会生成一条附有类型、当前脚本以及输入结构的消息，供 Claude Code 或 claude.ai 等 AI 使用。",
  aiMessageIncludeValues: "包含输入的实际值",
  aiMessageValuesOff:
    "仅包含 Source 的类型与数量，以及手动配置和生效配置的结构与数量。键名仅包含常见键（AWS 配置键与本扩展程序自身的键）；其他键只计数，不显示名称。不包含 Profile 名称、值、预览失败的详细信息以及诊断文本。代理收到的预览结果与上下文遵循同一规则。当前脚本按原样包含。复制的消息以及代理收到的内容，会发送到您粘贴到的任何外部服务。",
  aiMessageValuesOn:
    "账号 ID、角色名称、start URL、Profile 名称等实际值，以及手动配置的正文，会包含在消息中，也会包含在代理收到的结果中。复制的消息与这些结果，会发送到您粘贴到的任何外部服务。",
  aiMessageCopy: "复制消息",
  aiMessageCopied: "消息已复制。",
  aiMessageCopyFailed: "无法复制消息。",
  aiAgentButton: "交给 AI 代理",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "等待中：请求已复制。请将其粘贴到 AI 代理中。（在 AI 启动桥接（serve）之前，控制台中出现连接失败属于正常现象。）",
  aiAgentConnected: (kind: string) => `已连接。最近的请求：${kind}。`,
  aiAgentIdle:
    "与桥接（serve）的连接已断开。请让 AI 确认 serve 正在运行，若已停止则重新启动。",
  aiAgentKinds: {
    context: "读取上下文",
    inspect: "输入检查",
    preview: "预览运行",
    refresh: "重新取得 Provider",
    apply: "采用",
  },
  aiAgentStopped: "已停止。",
  aiAgentExpired: (minutes: number) =>
    `距上次交互已过 ${minutes} 分钟，已结束。请按“恢复监听”继续。`,
  aiAgentReplaced: "已被新请求替换。",
  aiAgentResume: "恢复监听",
  aiAgentResumed: "已恢复监听。",
  aiAgentReloaded:
    "页面已重新加载，因此目前未在监听。请按“恢复监听”，以同一请求继续；无需粘贴新的请求。",
  aiAgentRefused:
    "在该端口上应答的程序拒绝了此页面，或无法证明它是此请求的桥接。它可能是旧请求的桥接，也可能是其他程序。请将新请求交给 AI，或确认 AI 使用的请求是最新的。",
  aiAgentCopyFailed: "无法复制请求，因此没有代理在等待。",
  aiAgentPendingTitle: "AI 的提议（尚未采用）",
  aiAgentPendingNote:
    "采用会启用手动配置，保存设置与 Provider，并保存脚本，所经过的检查与您自己保存时相同。采用 Provider 时，可能会请求访问其来源的许可。全部采用时，先处理手动配置，然后依次为设置、Provider 和脚本。",
  aiProposalItems: {
    manualIni: "手动配置",
    settings: "设置",
    providers: "Provider",
    script: "脚本",
  },
  aiProposalDiff: (item: string) =>
    `${item}：与编辑器的差异（+ 表示新增，- 表示删除）`,
  aiPlanDiff: (item: string) =>
    `${item}：与当前值的差异（+ 表示新增，~ 表示更改，- 表示删除）`,
  aiSettingsNone: "没有任何设置会更改。",
  aiProvidersNone: "没有 Provider 被新增、删除或更改。",
  aiProvidersEffect:
    "采用后重新 Fetch Provider 之前，生效的配置不会改变。采用时不会进行 Fetch。",
  aiPlanFailed: (code: string) => `未通过检查：${code}`,
  aiPlanUnavailable: "无法计算与当前值的差异。",
  aiProposalSame: "与编辑器中的内容相同。",
  aiEffectiveTitle: "生效配置的变化",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount} 个（可用 ${before.usableCount} → ${after.usableCount} 个）`,
  aiEffectiveNone: "没有 Profile 被新增、删除或更改。",
  aiEffectiveUnavailable: "无法计算此变化。",
  aiAdoptItem: {
    manualIni: "采用手动配置",
    settings: "采用设置",
    providers: "采用 Provider",
    script: "采用脚本",
  },
  aiAdoptAll: "全部采用",
  aiAdopting: "正在采用…",
  aiAdopted: (item: string) => `${item}已采用。`,
  aiAdoptFailed: (item: string, reason: string) => `${item}未能采用：${reason}`,
  aiAdoptSkipped: (item: string) => `由于手动配置未能采用，${item}也未被采用。`,
  aiAgentDiscard: "丢弃",
  aiSignInRequest: (name: string) =>
    `AI 正在等待您登录“${name}”，以重新取得它。`,
  aiSignInButton: "登录",
  aiDelegateLabel: "允许 AI 采用",
  aiDelegateNote:
    "开启期间，AI 可以不经我确认就采用提议。需要我尚未授予的权限的 Provider 会保持待定。新增或删除 Provider，以及更改 Provider 的读取来源（其类型、Source、S3 位置、IAM Identity Center 部署或端点），AI 都不会采用，这些内容会保持待定，直到我自行采用。连接结束或断开时会关闭，且不会保存。",
  aiAgentActed: (message: string) => `AI 已执行：${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}需要尚未授予的访问权限，因此未采用并保持待定。请按“采用 Provider”继续。`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}：新增、删除 Provider 或更改其读取来源需要我亲自采用，因此保持待定。请按“采用 Provider”继续。`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI 已重新取得 Provider（${total} 个中有 ${succeeded} 个成功）。`,
  previewRun: "试运行（不保存）",
  previewResultsTitle: "试运行结果",
  previewNoProfiles:
    "本次运行未生成任何 Profile。请检查脚本的筛选条件，或来源中的实际内容。",
  previewRunning: "正在运行预览…",
  previewNotSaved:
    "这是预览。脚本未安装，当前生效的配置、缓存与取得状态均未改动。",
  previewSucceeded: "预览运行完成，未保存任何内容。",
  previewFailed: "预览失败，未保存任何内容。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `沙箱报告：${detail}`,
  previewNoDetail: "沙箱没有提供代码之外的其他信息。",
  previewSources: (names: string) => `使用的 Source：${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "需要明确的用户操作。",
    SCRIPT_SYNTAX_INVALID: "无法将脚本编译为函数（语法错误）。",
    SCRIPT_IMPORT_UNSUPPORTED: "脚本无法使用 import、eval 和 Function。",
    SCRIPT_INPUT_OVERSIZED: "输入超出了大小限制。",
    SCRIPT_OUTPUT_INVALID: "返回的结果格式无效。",
    SCRIPT_OUTPUT_OVERSIZED: "返回的结果过大。",
    SCRIPT_NONDETERMINISTIC: "相同的输入产生了两种不同的结果；脚本必须可重现。",
    SCRIPT_TIMEOUT:
      "运行超过了 2 秒的时间上限，已被中止。请检查是否存在死循环或繁重的处理。",
    SCRIPT_SANDBOX_UNAVAILABLE: "无法准备沙箱，因此运行未能开始。",
    SCRIPT_HOST_UNAVAILABLE: "无法准备用于运行脚本的页面，因此运行未能开始。",
    SCRIPT_MESSAGE_INVALID: "与沙箱的通信无效。",
    SCRIPT_CONTRACT_MISMATCH:
      "第一个参数是 Source 的集合；请读取 sources[i].text。",
    SCRIPT_SAMPLE_FAILED: "针对示例输入的运行失败。",
    SCRIPT_RESULT_INVALID: "脚本抛出了异常，或其结果无法读取为配置。",
    CONFIGURATION_CHANGED: "运行期间，实际生效的配置发生了变化。",
    CONFIRMATION_REQUIRED: "需要确认。",
    SCRIPT_SOURCE_MISSING:
      "此设备上尚无已取得的数据。请先从 Provider 执行 Fetch。",
  } as Record<string, string>,
  save: "保存 Provider",
  connect: "Connect",
  reconnect: "重新连接",
  fetch: "Fetch",
  disconnect: "Disconnect",
  retryStatus: "重试",
  script: "脚本",
  preview: "预览示例",
  confirm: "确认并保存",
  loading: "处理中…",
  success: "已完成。",
  empty: "没有更改。",
  cancelled: "已取消。",
  failure: "操作失败。",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "无法确认 AWS access portal 的登录。请登录后再按一次。",
    PORTAL_WINDOW_REFUSED: "无法打开 AWS access portal 窗口。",
    PORTAL_API_BROKEN:
      "AWS access portal 的 API 返回了与预期不符的响应（可能是 AWS 端的变更）。您可以在设置页面暂时切换到 OIDC 方式。",
  },
};
