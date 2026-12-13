import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyZhCN: LifecycleCopy = {
  loading: "正在加载生命周期操作…",
  empty: "没有可用的受管角色生命周期操作。",
  failure: "无法安全地加载生命周期操作。请使用 AWS 原生流程。",
  success: "已加载生命周期操作。",
  active: "有效",
  expired: "已过期",
  inactive: "无效",
  manual:
    "请使用已配置的 Source 手动完成 AWS Switch Role，然后返回原来的标签页并重新加载。",
  different:
    "AWS 在另一个会话槽位中恢复了该角色。请再次确认，以便在已验证的该槽位中打开保留的页面。",
  acting: {
    signOut: {
      pending: "正在退出登录…",
      "awaiting-sign-in":
        "退出登录需要 Identity Center 登录。请在打开的窗口中批准，退出登录将继续。",
      completed: "已退出登录。",
      "handed-off": "已移交给 AWS。请在打开的页面中继续。",
      failed: "无法退出登录。",
    },
    resume: {
      pending: "正在恢复会话…",
      "awaiting-sign-in":
        "恢复会话需要 Identity Center 登录。请在打开的窗口中批准，恢复将继续。",
      completed: "会话已恢复。",
      "handed-off": "已移交给 AWS。请在打开的页面中继续。",
      failed: "无法恢复会话。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "您可以再次执行。",
  actingNoRetry: "该操作已不再提供。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "需要重新连接 Identity Center。",
    ISSUE_NOT_ISSUABLE: "此角色无法通过签发打开。",
    ISSUE_SESSION_LIMIT: "AWS 已达到允许的会话数上限。",
    ISSUE_UNREACHABLE: "AWS 或 Identity Center 没有响应。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "详情请打开设置页面。",
  signOut: "退出角色",
  reactivate: "重新激活角色",
  returnToWorking: "返回正在使用的角色",
  showManual: "显示手动恢复步骤",
  confirmDifferent: "在已验证的会话中打开页面",
  stateLine: (state: string) => `状态：${state}`,
  actionsFor: (label: string) => `${label} 的操作`,
};
