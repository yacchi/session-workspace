import type { PopupCopy } from "../en/popup";

export const popupCopyZhCN: PopupCopy = {
  openSettings: "打开设置页面",
  statusConnectedFor: (span: string) => `已连接（剩余 ${span}）`,
  statusPortalBroken: "AWS 访问门户不可用（请在设置中更改连接方式）",
  statusConnecting: "正在连接…",
  statusAuth: "登录已过期（选择角色即可重新登录）",
  statusAuthPortal: "需要登录（选择角色即可登录）",
  statusNotConnected: "未连接（请在设置页面中点击“连接”）",
  statusFetchFailed: "获取设置失败",
  statusProjectSignedOut: "未登录项目",
  statusUnreadable: "无法获取状态",
  statusUpdateRequired: "同步数据来自更新的版本。请更新扩展程序",
  portalOfferAdd: "可以将此门户添加为 Provider",
  searchProfiles: "搜索可用的配置文件",
  searchPlaceholder: "配置文件、角色或账号",
  profileOrderLabel: "排序",
  profileOrderNames: {
    name: "按名称",
    usage: "按使用频率",
    priority: "按 sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "按标签筛选",
  initialSelection: "初始选择",
  sessionDetails: "会话详情",
  sessionWorkspace: "AWS Console 会话",
  refreshSessions: "刷新会话",
  nativeMultiSession: "打开 AWS 多会话设置",
  lifecycleTitle: "会话生命周期",
  noActiveConfiguration: "没有生效的配置",
  pasteConfiguration:
    "没有生效的配置。请在设置页面中粘贴 INI，或从 Provider 中获取。",
  noMatchingProfiles: "没有匹配的可用配置文件。",
  hiddenUntilSearch: (count: number) => `搜索后将显示 ${count} 个配置文件。`,
  noProfileWithAllTags: "没有同时具有所选全部标签的配置文件。",
  matchesOutsideTags: (count: number) =>
    `所选标签之外有 ${count} 个配置文件匹配。`,
  currentAccountGroup: (account: string) => `此账号（${account}）`,
  otherAccountsGroup: "其他账号",
  switchProfile: (name: string) => `将角色切换为 ${name}`,
  enterSession: (name: string) => `前往 ${name} 会话`,
  openingProfile: (name: string) => `正在打开 ${name}…`,
  switchAlreadyStarting: (name: string) =>
    `切换到 ${name} 已开始，请等待其完成。`,
  sessionRemaining: (span: string) => `剩余 ${span}`,
  sessionParentClosed: "切换前的会话未打开",
  sessionInferredProfile: "推断",
  sessionInferredProfileHelp:
    "当前配置中唯一与此会话匹配的配置文件。未经已记录的切换确认。",
  runningSessionsGroup: "已打开的会话",
  nativeFallback: (code: string) =>
    `无法在此处切换。请使用 AWS Console 中的“切换角色”（${code}）。`,
  manualSwitchRole:
    "请在 AWS Console 中打开“切换角色”，并核对 Source、账号和 IAM 角色。",
  switchSubmitted: "已在 AWS Console 中提交角色切换。",
  switchSubmittedInNewTab:
    "没有打开的 AWS Console 标签页，因此已打开新标签页进行切换。",
  noConsoleTab: "无法打开 AWS Console。请打开 Console 后重试。",
  noSourceSession: "切换来源的会话未打开。请打开其标签页后重试。",
  identityCenterUnavailable:
    "无法从 IAM Identity Center 获取凭证。请在设置页面中检查其连接，然后重试。",
  noConnection:
    "此配置文件的 sso-session 没有 Provider。请在设置页面的 Provider 下添加。",
  projectListUnreadable: "无法读取您的 AWS 项目。请登录 AWS 后重试。",
  identityCenterAuthorizationStarted: (name: string) =>
    `已打开 IAM Identity Center 的登录窗口。在其中批准后，将打开 ${name}。`,
  sessionLimitReached:
    "AWS 最多允许同时打开 5 个会话，包括您登录时使用的会话。请退出其中一个，然后再切换。",
  switchUnauthorized:
    "AWS 回复称，发起切换的会话无法担任此角色。请检查配置文件的 source_profile，或打开一个可以担任该角色的会话。",
  endpointUnanswered: "AWS 没有响应此次切换。请检查网络后重试。",
  multiSessionRequiredNotice:
    "此 AWS Console 未启用多会话。请启用后再切换角色。",
  multiSessionRequired:
    "此 AWS Console 未启用多会话，因此未切换角色。请在设置页面中打开“会话详情”，并启用多会话。",
  nativeFormFailure: "无法提交角色切换。请使用 AWS Console 中的“切换角色”。",
  observationsLoaded: "已加载会话。",
  noObservedSessions: "没有打开的会话。",
  unknown: "未知",
  unmatchedIdentity: "没有匹配的配置文件",
  sessionHere: "您当前所在的标签页",
  shareConsoleUrl: "复制共享 URL",
  shareConsoleUrlCopied: "已复制 URL。打开它的人会进入各自的会话。",
  shareConsoleUrlFailure: (url: string) =>
    `无法复制到剪贴板。请手动复制此 URL：${url}`,
  deadEndChooseRole: "请在右侧选择一个角色，以打开此链接",
  returnToBasis: "切换回",
  returnToBasisHelp: "退出此角色，回到您登录时使用的用户或角色。",
  returnToBasisFailure: "切换回失败。请使用 AWS Console 中的“切换回”。",
  sessionMatchConfidence: {
    confirmed: "已确认",
    "unique-inferred": "推断",
  },
  sessionLoading: "正在加载会话…",
  sessionFailure: "无法加载会话。请使用 AWS Console 中的账号菜单。",
  sessionFallback: "可以在 AWS Console 标签页中手动切换角色。",
  nativeEnableGuidance: "请在 AWS Console 中启用多会话，然后刷新。",
  nativeEnableFallback: "请打开 AWS Console 的账号菜单，在其中启用多会话。",
  verifyingNative: "正在检查 AWS Console…",
  configurationLoading: "正在加载配置…",
  configurationLoaded: "配置已加载。",
  configurationUnreadable:
    "无法读取已保存的配置。请稍后重新打开此窗口。没有任何内容被删除。",
  configurationUnable: "无法加载配置。",
  activeRevision: (revision: number, mode: string) =>
    `生效修订版本 ${revision} · ${mode} 模式`,
  noActiveRevision: "没有生效的修订版本",
  sameAccountDialogTitle: "此账号中的另一个角色",
  sameAccountDialogMessage: "关闭此会话并在其位置打开该角色吗？",
  sameAccountDialogRemember: "记住此选择",
  sameAccountDialogRememberHelp: "稍后可以在设置页面中更改。",
  sameAccountDialogAdd: "并排打开",
  sameAccountDialogMove: "关闭并前往",
};
