import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyJa: ApprovalNoticeCopy = {
  heading: "AWS へのサインインが必要です",
  pressed: "押した操作",
  profile: "Profile",
  role: "ロール",
  account: "アカウント",
  reasons: {
    "first-sign-in":
      "このブラウザでは、この IAM Identity Center にまだサインインしていません。",
    "not-kept":
      "サインインはディスクに保存しないため、再起動や更新で消えます。",
    required: "この操作を続けるには、AWS でのサインインが必要です。",
  },
  approve: "AWS で承認する",
  cancel: "やめる",
  invalid: "この拡張機能が開いた案内ではありません。",
};
