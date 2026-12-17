import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyZhCN: ConfigurationCopy = {
  renewBeforeMinutesLabel: "到期前多少分钟续期",
  renewBeforeMinutesHelp:
    "会话何时到期由 AWS 决定。请选择在到期前多少分钟续期。",
  renewalNoticeSecondsLabel: "显示的秒数",
  renewalNoticeSecondsHelp: "设为 0 则一直显示，直到手动关闭。",
  autoRefreshLabel: "自动获取间隔",
  autoRefreshHelp: "再次获取前等待的时间。适用于所有 Provider。",
  autoRefreshDetail:
    "只获取已超过间隔的 Provider，并且只在您打开 AWS Console 标签页、弹出窗口或设置页面时获取。这些都没有打开时不会获取。",
  autoRefreshNames: {
    "0": "关闭",
    "15": "15 分钟",
    "60": "1 小时",
    "360": "6 小时",
    "1440": "24 小时",
  },
  effectiveIntro:
    "当前正在使用的配置文件：所有已启用的 Provider 和配置文件经脚本处理后的结果。此处未列出的配置文件不会被使用。",
  effectiveRefresh: "刷新",
  effectiveEmpty:
    "尚无生效的配置。请从某个 Provider 执行获取，或启用配置文件。",
  effectiveRevision: (revision: string) => `配置版本 ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `可切换的配置文件 ${usable} 个 / 共 ${total} 个`,
  effectiveNotSwitchable: "没有可切换的配置文件，因此此配置无法切换角色。",
  effectiveFilter: "筛选配置文件",
  effectiveColumnsSummary: "显示的列",
  effectiveFilterHelp:
    "按配置文件名称、账号、角色、Provider 和标签筛选。用空格分隔多个词，只显示全部匹配的配置文件。",
  effectiveFilterEmpty: "没有符合筛选条件的配置文件。",
  effectiveNoProfiles:
    "脚本没有返回任何配置文件。请检查获取的内容，或脚本筛选配置文件的方式。",
  columnProfile: "配置文件",
  columnDisplay: "显示名称",
  columnAccountRole: "账号 / 角色",
  columnAccountName: "账号名称",
  columnColor: "color",
  columnTags: "标签",
  columnOrigin: "来源",
  columnRenew: "自动续期",
  columnUses: "使用次数",
  columnUsesHelp: "此设备上通过弹出窗口切换的次数",
  columnUsable: "可用性",
  effectiveOriginManual: "配置文件",
  effectiveOriginDerived: "由脚本生成",
  effectiveOriginMultiple: (names: string) => `多个 Provider：${names}`,
  effectiveOriginUnknown: (id: string) => `未知的 Provider（${id}）`,
  effectiveRenewOn: "开启",
  effectiveRenewOff: "关闭",
  effectiveUsable: "可用",
  effectiveUnusable: "不可用",
  effectiveBase: "基础配置文件（不是切换目标）",
  effectiveSortBy: (column: string) => `按 ${column} 排序`,
  effectiveResizeColumn: (column: string) => `调整列 ${column} 的宽度`,
  effectiveResetWidths: "恢复自动列宽",
  effectiveShowAll: (shown: string, total: string) =>
    `正在显示 ${shown} 个，点击显示全部 ${total} 个`,
  effectiveNoColor: "未设置颜色",
  effectiveColorOwn: "在配置文件中设置",
  effectiveFromTag: (tag: string) => `来自标签 ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（来自标签 ${tag}）`,
  effectiveNoAccountName: "没有账号名称",
  effectiveNoDisplayName: "没有显示名称",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "未关联配置文件的诊断信息",
  effectiveFailed: "无法读取实际生效的配置。",
  scriptSavedWithProvider:
    "这段 JavaScript 根据获取的内容和配置文件生成用于切换角色的配置文件，并决定弹出窗口显示的内容。颜色、筛选和显示名称在这里修改。所有 Provider 共用一个脚本。初始为默认脚本。",
  manualHelp:
    "以 INI 写成的、与默认值不同的设置、IAM Identity Center 的 Provider 和标签规则。启用后会更新其他区域，在其他区域所做的更改会写入此处。AESR 格式的 INI 可以直接使用。它会与所有已启用的 Provider 一起经过脚本处理。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "启用配置",
  manualDiagnosticLine: (line: string) => `第 ${line} 行：`,
  manualValidating: "正在验证配置…",
  manualActivated: "配置已启用。",
  manualRejected: "配置有错误，未启用。",
  manualNoUsableProfile:
    "没有可启用的配置文件。仅有 [sso-session] 无法启用，请添加一个使用它的 [profile …] 段。",
  manualFailed: "配置启用失败。",
  fieldInvalid: (label: string) => `${label} 的值无效。`,
  originsRevoked: "已登录，但扩展程序未被允许访问 AWS。请点击“连接”重新允许。",
  notConnectedYet: "尚未连接。请点击“连接”，允许访问 AWS，然后登录。",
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
    "选择将设置仅保存在此浏览器中，还是使用 Chrome 同步将其同步到您的其他设备。此选择本身不会同步。",
  storageSynced: "会同步：Provider 定义、显示设置、配置文件、脚本。",
  storageNotSynced:
    "不会同步：凭证（访问令牌、OIDC 客户端密钥、AWS 临时凭证）、诊断日志、会话列表、进行中的切换、自动续期状态、批准窗口的位置、设置页面上次打开的部分，以及从 S3 获取的配置（可根据 Provider 定义重新获取）。",
  storageMode: "保存位置",
  storageModeNames: {
    local: "仅此浏览器",
    sync: "Chrome 同步",
  },
  storageModeHelp:
    "选择“Chrome 同步”时，设置会同步到登录同一 Chrome 个人资料的其他设备。",
  storageApply: "更改保存位置",
  storageSwitchedToSync: "已切换到 Chrome 同步，并同步了当前设置。",
  storageSwitchedToLocal:
    "已切换为“仅此浏览器”。同步的设置已复制到此浏览器，并保留在 Chrome 同步中供您的其他设备使用。",
  storageSwitchFailed: "更改保存位置失败。",
  storageBudgetTitle: "同步用量",
  storageBudgetItem: "项目",
  storageBudgetSize: "压缩后大小",
  storageBudgetState: "状态",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `总计已用 ${used} / ${budget}（Chrome 同步 上限 ${quota}）`,
  storageItemNames: {
    "configuration.manualIni": "配置文件",
    "configuration.script": "脚本",
    "configuration.provider.settings": "Provider 定义",
    "settings.ui": "显示设置",
  },
  storageStateNames: {
    synced: "已同步",
    "local-mode": "仅此浏览器",
    pending: "尚未同步（同步空间未满）",
    "too-large": "过大，无法同步；保存在本地",
    "quota-exceeded": "未同步：同步空间已满",
    absent: "未设置",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同步空间已满，因此未同步（总计 ${used} / ${budget}）。占用空间的项目：${filled}。`,
  storageQuotaNothingStored: "本扩展程序以外的数据（由其他扩展程序或设备写入）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `部分项目无法同步，仅保存在此浏览器中：${detail}`,
  storageRemoteChanged: "设置已在其他设备上更改，因此已刷新此页面。",
  storageLocalTitle: "仅保存在此设备上的内容",
  storageLocalSource: "获取的源数据",
  storageLocalCache: "脚本运行后的配置（缓存）",
  storageLastRun: (when: string) => `脚本最后运行时间：${when}`,
  storageNeverRun: "脚本尚未运行。",
  storageCacheStale: (code: string, when: string) =>
    `自 ${when} 起脚本一直失败（${code}）。正在使用最后一次成功运行时的配置。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "保存",
  scriptUnsaved: "有未保存的更改。保存后生效。",
  scriptSaveNeedsTrial:
    "请先点击“试运行（不保存）”。在此设备的数据上运行成功后即可保存。",
  scriptRestoreDefault: "恢复默认脚本",
  scriptRestoreDefaultHelp: "放弃编辑内容，恢复为默认脚本。",
  scriptRestoreConfirm: "放弃编辑内容并恢复默认脚本吗？",
  scriptIsDefault: "当前仍是默认脚本。",
  scriptTypesTitle: "类型参考",
  scriptTypesHelp:
    "脚本接收的数据源和返回的配置文件的类型。将此文件复制到脚本旁边，编辑器即可提供自动补全。",
  scriptTypesFile: (path: string) => `附带的文件：${path}`,
  assistantEntry: "与 AI 一起编写",
  assistantTarget: (name: string) => `请求对象：${name}`,
  aiMessageHelp:
    "点击“交给 AI 代理”会复制一条请求，请将其粘贴到 AI 代理中；代理工作期间由本页面回应它。代理会读取当前设置，并举例询问您想更改什么，请在代理那里回答。它可以检查和预览配置文件与脚本、向您展示提议，并重新获取 Provider。只有在“允许 AI 采用”开启时，它才会自行采用提议；否则在您采用之前，不会保存或启用任何内容。“复制消息”会复制一条附有类型、当前脚本和输入结构的消息，可粘贴到 Claude Code 或 claude.ai 等 AI 中。",
  aiMessageIncludeValues: "包含输入的实际值",
  aiMessageValuesOff:
    "消息仅包含数据源的类型与数量，以及配置文件和生效配置的结构与数量。键名仅包含常见键（AWS 配置键和本扩展程序的键），其他键只计数。不包含配置文件名称、值、预览失败的详细信息和诊断消息；代理收到的预览结果和上下文也是如此。当前脚本按原样包含。消息和代理收到的内容会发送到您粘贴到的外部服务。",
  aiMessageValuesOn:
    "账号 ID、角色名称、start URL、配置文件名称和配置文件的正文等实际值，会包含在消息和代理收到的内容中。两者都会发送到您粘贴到的外部服务。",
  aiMessageCopy: "复制消息",
  aiMessageCopied: "消息已复制。",
  aiMessageCopyFailed: "无法复制消息。",
  aiAgentButton: "交给 AI 代理",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "等待中。请求已复制，请将其粘贴到 AI 代理中。在代理连接之前，浏览器控制台中出现连接错误属于正常现象。",
  aiAgentConnected: (kind: string) => `已连接。最近的请求：${kind}。`,
  aiAgentIdle: "与代理的连接已断开。请让代理检查其连接，如已停止则重新启动。",
  aiAgentKinds: {
    context: "读取设置",
    inspect: "检查输入",
    preview: "运行预览",
    refresh: "获取 Provider",
    apply: "采用提议",
  },
  aiAgentStopped: "已停止。",
  aiAgentExpired: (minutes: number) =>
    `${minutes} 分钟内没有活动，已停止。请点击“恢复监听”继续。`,
  aiAgentReplaced: "已被新请求替换。",
  aiAgentResume: "恢复监听",
  aiAgentResumed: "已恢复监听。",
  aiAgentReloaded:
    "页面已重新加载，因此已停止监听。请点击“恢复监听”，以同一请求继续；无需再次粘贴。",
  aiAgentRefused:
    "此端口上的程序拒绝了此页面，或者不是此请求对应的程序。它可能是先前请求遗留的程序，也可能是其他程序。请将新请求交给代理，或确认代理使用的是最新的请求。",
  aiAgentCopyFailed: "无法复制请求，因此没有代理在等待。",
  aiAgentPendingTitle: "AI 的提议（尚未采用）",
  aiAgentPendingNote:
    "采用会启用配置文件，并保存设置、Provider 和脚本，所做的检查与您自己保存时相同。采用 Provider 时，可能会请求访问其数据源的权限。“全部采用”按以下顺序采用：配置文件、设置、Provider、脚本。",
  aiProposalItems: {
    manualIni: "配置文件",
    settings: "设置",
    providers: "Provider",
    script: "脚本",
  },
  aiProposalDiff: (item: string) =>
    `${item}：与编辑器相比的更改（+ 新增，- 删除）`,
  aiPlanDiff: (item: string) =>
    `${item}：与当前值相比的更改（+ 新增，~ 更改，- 删除）`,
  aiSettingsNone: "设置没有更改。",
  aiProvidersNone: "没有新增、删除或更改的 Provider。",
  aiProvidersEffect:
    "重新获取 Provider 之后，生效配置才会改变。采用时不会获取。",
  aiPlanFailed: (code: string) => `未通过检查：${code}`,
  aiPlanUnavailable: "无法确定与当前值相比的更改。",
  aiProposalSame: "与编辑器中的内容相同。",
  aiEffectiveTitle: "生效配置的更改",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `配置文件 ${before.profileCount} → ${after.profileCount} 个（可用 ${before.usableCount} → ${after.usableCount} 个）`,
  aiEffectiveNone: "没有新增、删除或更改的配置文件。",
  aiEffectiveUnavailable: "无法确定这些更改。",
  aiAdoptItem: {
    manualIni: "采用配置文件",
    settings: "采用设置",
    providers: "采用 Provider",
    script: "采用脚本",
  },
  aiAdoptAll: "全部采用",
  aiAdopting: "正在采用…",
  aiAdopted: (item: string) => `${item}已采用。`,
  aiAdoptFailed: (item: string, reason: string) => `${item}未能采用：${reason}`,
  aiAdoptSkipped: (item: string) => `由于配置文件未能采用，${item}也未被采用。`,
  aiAgentDiscard: "丢弃",
  aiSignInRequest: (name: string) =>
    `AI 正在等待您登录“${name}”，以重新获取它。`,
  aiSignInButton: "登录",
  aiDelegateLabel: "允许 AI 采用",
  aiDelegateNote:
    "开启期间，AI 可以不经询问就采用自己的提议。以下内容 AI 不会采用：需要您尚未授予的权限的 Provider、新增或删除 Provider，以及更改 Provider 的读取来源（类型、数据源、S3 URL、IAM Identity Center 实例或端点）；这些内容会保持待定，直到您采用。连接结束或断开时此选项会关闭，且不会保存。",
  aiAgentActed: (message: string) => `AI 已执行：${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}需要您尚未授予的访问权限，因此保持待定。请点击“采用 Provider”继续。`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}会新增或删除 Provider，或更改其读取来源，因此 AI 留给您处理。请点击“采用 Provider”进行采用。`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI 已重新获取 Provider（${total} 个中有 ${succeeded} 个成功）。`,
  previewRun: "试运行（不保存）",
  previewResultsTitle: "试运行结果",
  previewNoProfiles:
    "本次运行未生成任何配置文件。请检查脚本的筛选条件或获取到的数据。",
  previewRunning: "正在运行预览…",
  previewNotSaved:
    "这是预览。脚本未保存，当前生效的配置、缓存和获取状态均未改变。",
  previewSucceeded: "预览已完成，未保存任何内容。",
  previewFailed: "预览失败，未保存任何内容。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `沙箱报告：${detail}`,
  previewNoDetail: "沙箱未提供更多详细信息。",
  previewSources: (names: string) => `使用的数据源：${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "此处需要您进行操作。",
    SCRIPT_SYNTAX_INVALID: "无法加载脚本（语法错误）。",
    SCRIPT_IMPORT_UNSUPPORTED: "脚本不能使用 import、eval 和 Function。",
    SCRIPT_INPUT_OVERSIZED: "输入超出了大小限制。",
    SCRIPT_OUTPUT_INVALID: "脚本返回的结果格式不正确。",
    SCRIPT_OUTPUT_OVERSIZED: "脚本返回的结果过大。",
    SCRIPT_NONDETERMINISTIC:
      "相同的输入得到了不同的结果。脚本每次都必须返回相同的结果。",
    SCRIPT_TIMEOUT:
      "脚本运行超过 2 秒，已被中止。请检查是否存在死循环或繁重的处理。",
    SCRIPT_SANDBOX_UNAVAILABLE: "无法准备沙箱，因此脚本未运行。",
    SCRIPT_HOST_UNAVAILABLE: "无法准备用于运行脚本的页面，因此脚本未运行。",
    SCRIPT_MESSAGE_INVALID: "从沙箱收到了无效的消息。",
    SCRIPT_CONTRACT_MISMATCH:
      "第一个参数是数据源列表；请读取 sources[i].text。",
    SCRIPT_SAMPLE_FAILED: "针对示例输入的运行失败。",
    SCRIPT_RESULT_INVALID: "脚本抛出了异常，或其结果无法读取为配置。",
    CONFIGURATION_CHANGED: "脚本运行期间，当前生效的配置发生了变化。",
    CONFIRMATION_REQUIRED: "需要确认。",
    SCRIPT_SOURCE_MISSING: "此设备上尚未获取任何内容。请先从 Provider 获取。",
  } as Record<string, string>,
  save: "保存 Provider",
  connect: "连接",
  reconnect: "重新连接",
  fetch: "获取",
  disconnect: "断开连接",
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
    PORTAL_SIGN_IN_TIMEOUT: "无法确认 AWS access portal 的登录。请登录后重试。",
    PORTAL_WINDOW_REFUSED: "无法打开 AWS access portal 窗口。",
    PORTAL_API_BROKEN:
      "AWS access portal 返回了意外的响应，可能是 AWS 端有所变更。您可以暂时在设置页面切换到 OIDC 方式。",
  },
};
