import type { PopupCopy } from "../en/popup";

export const popupCopyZhCN: PopupCopy = {
  openSettings: "打开设置页面",
  statusConnectedFor: (span: string) => `已连接（剩余 ${span}）`,
  statusPortalBroken: "门户 API 不可用（请在设置页面中切换）",
  statusConnecting: "正在连接…",
  statusAuth: "授权已过期：按下角色即可重新授权",
  statusAuthPortal: "需要登录：按下角色即可登录",
  statusNotConnected: "未连接：请在设置页面中按下 Connect",
  statusFetchFailed: "获取设置失败",
  statusProjectSignedOut: "未登录项目",
  statusUnreadable: "无法获取状态",
  searchProfiles: "搜索可用的 Profile",
  searchPlaceholder: "Profile、角色或账号",
  profileOrderLabel: "排序",
  profileOrderNames: {
    name: "按名称",
    usage: "按使用频率",
    priority: "按 sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "按标签筛选",
  initialSelection: "初始选择",
  sessionDetails: "会话详情",
  sessionWorkspace: "会话工作区",
  refreshSessions: "刷新会话观测",
  nativeMultiSession: "打开 AWS 原生多会话控件",
  lifecycleTitle: "会话生命周期",
  noActiveConfiguration: "没有有效的配置",
  pasteConfiguration:
    "没有有效的配置。请在设置页面中粘贴 INI，或从 Provider 中 Fetch。",
  noMatchingProfiles: "没有匹配的可用 Profile。",
  hiddenUntilSearch: (count: number) => `搜索后将显示 ${count} 个 Profile。`,
  currentAccountGroup: (account: string) => `此账号（${account}）`,
  otherAccountsGroup: "其他账号",
  switchProfile: (name: string) => `将角色切换为 ${name}`,
  enterSession: (name: string) => `前往 ${name} 会话`,
  switchAlreadyStarting: (name: string) =>
    `切换到 ${name} 已开始，请等待其完成。`,
  sessionRemaining: (span: string) => `剩余 ${span}`,
  sessionParentClosed: "来源会话未打开",
  sessionInferredProfile: "推断",
  sessionInferredProfileHelp:
    "在当前生效的配置中，这是唯一与此身份对应的 Profile。它并非由已记录的切换确认。",
  runningSessionsGroup: "已打开的会话",
  nativeFallback: (code: string) => `需要原生或手动操作：${code}。`,
  manualSwitchRole:
    "请手动打开 AWS 的 Switch Role，并核对 Source、账号和 IAM 角色。",
  switchSubmitted: "已在 AWS Console 中提交角色切换。",
  switchSubmittedInNewTab:
    "没有打开的 AWS Console 标签页，因此已打开一个新标签页，并在其中提交了切换。",
  noConsoleTab: "无法打开 AWS Console 页面。请先打开 Console，然后重试。",
  noSourceSession:
    "切换来源的会话未打开。多会话的 Console 只接受来自该会话的切换，因此请打开其标签页后重试。",
  identityCenterUnavailable:
    "Identity Center 无法签发此会话。请检查 Identity Center 的连接，然后重试。",
  noConnection:
    "此 Profile 的 sso-session 没有连接（Provider）。请在设置页面的 Provider 下添加。",
  projectListUnreadable: "无法读取您的 AWS 项目列表。请登录 AWS 后再次按下。",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center 需要您登录，因此已打开授权窗口。请在其中批准，之后将打开 ${name}。`,
  sessionLimitReached:
    "AWS 已达到并发会话上限（5 个，包括您登录时使用的那个）。请退出一个会话，然后再切换。",
  switchUnauthorized:
    "AWS 回复称，进行此切换的会话可能无权担任该角色。请检查 Profile 的 source_profile，或打开一个可以担任该角色的会话。",
  endpointUnanswered:
    "AWS 一直没有响应此切换。这不是拒绝，拒绝会迅速并以文字形式返回，因此请检查连接后重试。",
  multiSessionRequiredNotice:
    "此 AWS Console 已禁用多会话。本扩展需要该功能，因此在启用之前无法切换任何角色。",
  multiSessionRequired:
    "此 AWS Console 已禁用多会话。本扩展需要该功能，因此未进行切换。请在设置页面的“会话详情”中打开 AWS 控件并启用它。",
  nativeFormFailure: "无法提交角色切换。请使用 AWS 原生流程。",
  observationsLoaded: "已加载会话观测。",
  noObservedSessions: "未观测到任何会话。",
  unknown: "未知",
  unmatchedIdentity: "未匹配或不明确的 AWS 身份",
  sessionHere: "您当前所在的标签页",
  shareConsoleUrl: "复制共享 URL",
  shareConsoleUrlCopied:
    "已复制不含槽位的 URL。AWS 会把打开它的人分配到其各自的会话。",
  shareConsoleUrlFailure: (url: string) =>
    `无法写入剪贴板。请手动复制此 URL：${url}`,
  deadEndChooseRole: "请在右侧选择一个角色，以打开此链接",
  returnToBasis: "返回基点",
  returnToBasisHelp: "退出该角色，返回承担它之前的身份。",
  returnToBasisFailure: "无法返回基点。请使用 Console 自带的切换返回功能。",
  sessionMatchConfidence: {
    confirmed: "已确认",
    "unique-inferred": "唯一推断",
  },
  sessionLoading: "正在加载会话观测…",
  sessionFailure: "会话观测失败；请使用 AWS 原生菜单。",
  sessionFallback: "在受支持的 AWS Console 标签页中可以进行手动操作。",
  nativeEnableGuidance: "请使用 AWS 原生控件启用多会话，然后刷新。",
  nativeEnableFallback: "请打开 AWS 原生账号菜单，手动启用多会话。",
  verifyingNative: "正在验证 AWS 原生界面…",
  configurationLoading: "正在加载配置…",
  configurationLoaded: "配置已加载。",
  configurationUnreadable:
    "无法读取已保存的配置。请稍后重新打开此窗口，没有任何内容被删除。",
  configurationUnable: "无法加载配置。",
  activeRevision: (revision: number, mode: string) =>
    `有效修订版本 ${revision} · ${mode} 模式`,
  noActiveRevision: "没有有效的修订版本",
  sameAccountDialogTitle: "您所在账号的另一个角色",
  sameAccountDialogMessage:
    "要关闭您正在查看的会话并前往那里吗？打开的页面会被带到新会话中，会话数量不会增加。选择“并排打开”则会像以前一样另外打开一个会话。",
  sameAccountDialogRemember: "记住此选择",
  sameAccountDialogRememberHelp: "稍后可以在设置页面中更改。",
  sameAccountDialogAdd: "并排打开",
  sameAccountDialogMove: "关闭并前往",
};
