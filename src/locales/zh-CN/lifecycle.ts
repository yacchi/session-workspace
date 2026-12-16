import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyZhCN: LifecycleCopy = {
  loading: "正在加载操作…",
  empty: "没有任何角色有可用的操作。",
  failure: "无法加载操作。请改用 AWS Console。",
  success: "已加载操作。",
  active: "有效",
  expired: "已过期",
  inactive: "未激活",
  manual:
    "请使用已配置的 Source 在 AWS 中手动执行“切换角色”，然后返回原来的标签页并重新加载。",
  different:
    "AWS 在另一个会话中重新打开了此角色。要在该会话中打开原来的页面，请点击“在另一个会话中打开页面”。",
  acting: {
    signOut: {
      pending: "正在退出登录…",
      "awaiting-sign-in":
        "退出登录需要先登录 IAM Identity Center。请在打开的窗口中批准，之后将继续退出登录。",
      completed: "已退出登录。",
      "handed-off": "AWS 页面已打开。请在该页面中继续。",
      failed: "无法退出登录。",
    },
    resume: {
      pending: "正在恢复…",
      "awaiting-sign-in":
        "恢复需要先登录 IAM Identity Center。请在打开的窗口中批准，之后将继续恢复。",
      completed: "已恢复。",
      "handed-off": "AWS 页面已打开。请在该页面中继续。",
      failed: "无法恢复。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "请重试。",
  actingNoRetry: "此操作已不可用。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "您需要登录 IAM Identity Center。",
    ISSUE_NOT_ISSUABLE: "扩展程序无法直接打开此角色。",
    ISSUE_SESSION_LIMIT: "已达到 AWS 允许的同时会话数上限。",
    ISSUE_UNREACHABLE: "AWS 或 IAM Identity Center 没有响应。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "详情请打开设置页面。",
  signOut: "退出角色登录",
  reactivate: "重新打开角色",
  returnToWorking: "返回正在使用的角色",
  showManual: "显示手动步骤",
  confirmDifferent: "在另一个会话中打开页面",
  stateLine: (state: string) => `状态：${state}`,
  actionsFor: (label: string) => `${label} 的操作`,
};
