import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyZhTW: LifecycleCopy = {
  loading: "正在載入操作…",
  empty: "沒有任何角色有可用的操作。",
  failure: "無法載入操作。請改用 AWS 管理主控台。",
  success: "已載入操作。",
  active: "有效",
  expired: "已過期",
  inactive: "未啟用",
  manual:
    "請使用您設定的來源，在 AWS 中手動執行「切換角色」，然後返回原來的分頁並重新載入。",
  different:
    "AWS 已在另一個工作階段中重新開啟此角色。若要在該工作階段中開啟原來的頁面，請點選「在另一個工作階段中開啟頁面」。",
  acting: {
    signOut: {
      pending: "正在登出…",
      "awaiting-sign-in":
        "登出需要先登入 IAM Identity Center。請在開啟的視窗中核准，登出便會繼續。",
      completed: "已登出。",
      "handed-off": "AWS 頁面已開啟。請在該頁面繼續。",
      failed: "無法登出。",
    },
    resume: {
      pending: "正在恢復…",
      "awaiting-sign-in":
        "恢復需要先登入 IAM Identity Center。請在開啟的視窗中核准，恢復便會繼續。",
      completed: "已恢復。",
      "handed-off": "AWS 頁面已開啟。請在該頁面繼續。",
      failed: "無法恢復。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "請再試一次。",
  actingNoRetry: "此操作已無法使用。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "您需要登入 IAM Identity Center。",
    ISSUE_NOT_ISSUABLE: "擴充功能無法直接開啟此角色。",
    ISSUE_SESSION_LIMIT: "已達到 AWS 允許的同時工作階段數上限。",
    ISSUE_UNREACHABLE: "AWS 或 IAM Identity Center 沒有回應。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "詳情請開啟設定頁面。",
  signOut: "登出角色",
  reactivate: "重新開啟角色",
  returnToWorking: "返回作業中的角色",
  showManual: "顯示手動步驟",
  confirmDifferent: "在另一個工作階段中開啟頁面",
  stateLine: (state: string) => `狀態：${state}`,
  actionsFor: (label: string) => `${label} 的操作`,
};
