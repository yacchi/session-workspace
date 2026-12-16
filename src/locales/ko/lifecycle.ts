import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyKo: LifecycleCopy = {
  loading: "작업을 불러오는 중…",
  empty: "사용할 수 있는 작업이 있는 역할이 없습니다.",
  failure: "작업을 불러올 수 없습니다. 대신 AWS Console을 사용하세요.",
  success: "작업을 불러왔습니다.",
  active: "활성",
  expired: "만료됨",
  inactive: "비활성",
  manual:
    "설정한 소스로 AWS 역할 전환을 직접 수행한 다음, 원래 탭으로 돌아가 새로 고치세요.",
  different:
    "AWS가 이 역할을 다른 세션에서 다시 열었습니다. 원래 페이지를 그 세션에서 열려면 ‘다른 세션에서 페이지 열기’를 누르세요.",
  acting: {
    signOut: {
      pending: "로그아웃하는 중…",
      "awaiting-sign-in":
        "로그아웃하려면 IAM Identity Center 로그인이 필요합니다. 열린 창에서 승인하면 로그아웃이 계속됩니다.",
      completed: "로그아웃했습니다.",
      "handed-off": "AWS 페이지가 열렸습니다. 그 페이지에서 계속하세요.",
      failed: "로그아웃할 수 없습니다.",
    },
    resume: {
      pending: "재개하는 중…",
      "awaiting-sign-in":
        "재개하려면 IAM Identity Center 로그인이 필요합니다. 열린 창에서 승인하면 재개가 계속됩니다.",
      completed: "재개했습니다.",
      "handed-off": "AWS 페이지가 열렸습니다. 그 페이지에서 계속하세요.",
      failed: "재개할 수 없습니다.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "다시 시도하세요.",
  actingNoRetry: "이 작업은 더 이상 사용할 수 없습니다.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "IAM Identity Center에 로그인해야 합니다.",
    ISSUE_NOT_ISSUABLE: "확장 프로그램에서 이 역할을 직접 열 수 없습니다.",
    ISSUE_SESSION_LIMIT: "AWS가 동시에 허용하는 세션 수에 도달했습니다.",
    ISSUE_UNREACHABLE: "AWS 또는 IAM Identity Center가 응답하지 않았습니다.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "자세한 내용은 설정 페이지에서 확인하세요.",
  signOut: "역할에서 로그아웃",
  reactivate: "역할 다시 열기",
  returnToWorking: "작업 중인 역할로 돌아가기",
  showManual: "수동 단계 표시",
  confirmDifferent: "다른 세션에서 페이지 열기",
  stateLine: (state: string) => `상태: ${state}`,
  actionsFor: (label: string) => `${label} 작업`,
};
