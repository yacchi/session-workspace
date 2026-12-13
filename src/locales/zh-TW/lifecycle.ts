import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyZhTW: LifecycleCopy = {
  loading: "正在載入生命週期操作…",
  empty: "沒有可用的受管理角色生命週期操作。",
  failure: "無法安全地載入生命週期操作。請使用原生 AWS 流程。",
  success: "已載入生命週期操作。",
  active: "有效",
  expired: "已過期",
  inactive: "未啟用",
  manual:
    "請使用已設定的 Source 手動完成 AWS Switch Role，然後返回原來的分頁並重新載入。",
  different:
    "AWS 已在不同的工作階段槽位中復原角色。請再次確認，以在該已驗證的槽位中開啟保留的頁面。",
  acting: {
    signOut: {
      pending: "正在登出…",
      "awaiting-sign-in":
        "登出需要 Identity Center 登入。請在開啟的視窗中授權，登出會接著繼續。",
      completed: "已登出。",
      "handed-off": "已交給 AWS。請在開啟的頁面中繼續。",
      failed: "無法登出。",
    },
    resume: {
      pending: "正在恢復工作階段…",
      "awaiting-sign-in":
        "恢復工作階段需要 Identity Center 登入。請在開啟的視窗中授權，之後會接著繼續。",
      completed: "工作階段已恢復。",
      "handed-off": "已交給 AWS。請在開啟的頁面中繼續。",
      failed: "無法恢復工作階段。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "您可以再次執行。",
  actingNoRetry: "此操作已不再提供。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "需要重新連線 Identity Center。",
    ISSUE_NOT_ISSUABLE: "此角色無法透過發行開啟。",
    ISSUE_SESSION_LIMIT: "AWS 已持有允許的最大工作階段數。",
    ISSUE_UNREACHABLE: "AWS 或 Identity Center 未回應。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "詳情請開啟設定頁面。",
  signOut: "登出角色",
  reactivate: "重新啟用角色",
  returnToWorking: "返回作業中的角色",
  showManual: "顯示手動復原步驟",
  confirmDifferent: "在已確認的工作階段中開啟頁面",
  stateLine: (state: string) => `狀態：${state}`,
  actionsFor: (label: string) => `${label} 的操作`,
};
