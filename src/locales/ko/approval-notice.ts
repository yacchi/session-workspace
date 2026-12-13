import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyKo: ApprovalNoticeCopy = {
  heading: "계속하려면 AWS에 로그인하세요",
  pressed: "누른 작업",
  profile: "Profile",
  role: "역할",
  account: "계정",
  reasons: {
    "first-sign-in":
      "이 브라우저는 아직 이 IAM Identity Center에 로그인하지 않았습니다.",
    "not-kept":
      "로그인 상태는 메모리에만 보관되고 디스크에는 저장되지 않으므로, 브라우저나 확장 프로그램을 다시 시작하거나 다시 로드하거나 업데이트하면 사라집니다.",
    required: "이 작업을 계속하려면 AWS에서 로그인해야 합니다.",
  },
  approve: "AWS에서 승인",
  cancel: "취소",
  invalid: "이 확장 프로그램이 연 안내가 아닙니다.",
};
