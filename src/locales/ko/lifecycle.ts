import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyKo: LifecycleCopy = {
  loading: "수명 주기 작업을 불러오는 중…",
  empty: "사용할 수 있는 관리형 역할 수명 주기 작업이 없습니다.",
  failure:
    "수명 주기 작업을 안전하게 불러올 수 없습니다. AWS 기본 흐름을 사용하세요.",
  success: "수명 주기 작업을 불러왔습니다.",
  active: "활성",
  expired: "만료됨",
  inactive: "비활성",
  manual:
    "설정된 Source에서 AWS Switch Role을 수동으로 완료한 후 원래 탭으로 돌아가 새로 고치세요.",
  different:
    "AWS가 다른 세션 슬롯에서 역할을 복구했습니다. 다시 확인하면 보존된 페이지를 그 검증된 슬롯에서 엽니다.",
  acting: {
    signOut: {
      pending: "로그아웃하는 중…",
      "awaiting-sign-in":
        "로그아웃하려면 Identity Center 로그인이 필요합니다. 열린 창에서 승인하면 로그아웃이 계속됩니다.",
      completed: "로그아웃했습니다.",
      "handed-off": "AWS에 넘겼습니다. 열린 페이지에서 계속하세요.",
      failed: "로그아웃할 수 없습니다.",
    },
    resume: {
      pending: "세션을 되돌리는 중…",
      "awaiting-sign-in":
        "세션을 되돌리려면 Identity Center 로그인이 필요합니다. 열린 창에서 승인하면 계속됩니다.",
      completed: "세션을 되돌렸습니다.",
      "handed-off": "AWS에 넘겼습니다. 열린 페이지에서 계속하세요.",
      failed: "세션을 되돌릴 수 없습니다.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "다시 실행할 수 있습니다.",
  actingNoRetry: "그 작업은 더 이상 제공되지 않습니다.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Identity Center에 다시 연결해야 합니다.",
    ISSUE_NOT_ISSUABLE: "이 역할은 발급으로 열 수 없습니다.",
    ISSUE_SESSION_LIMIT: "AWS가 허용하는 세션 수에 이미 도달했습니다.",
    ISSUE_UNREACHABLE: "AWS 또는 Identity Center가 응답하지 않았습니다.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "자세한 내용은 설정 페이지를 여세요.",
  signOut: "역할 로그아웃",
  reactivate: "역할 다시 활성화",
  returnToWorking: "작업 중인 역할로 돌아가기",
  showManual: "수동 복구 단계 표시",
  confirmDifferent: "검증된 세션에서 페이지 열기",
  stateLine: (state: string) => `상태: ${state}`,
  actionsFor: (label: string) => `${label} 작업`,
};
