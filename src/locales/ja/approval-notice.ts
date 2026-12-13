import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyJa: ApprovalNoticeCopy = {
  heading: "AWS へのサインインが必要です",
  pressed: "押した操作",
  profile: "プロファイル",
  role: "ロール",
  account: "アカウント",
  reasons: {
    "first-sign-in":
      "このブラウザーは、この IAM Identity Center にまだサインインしていません。",
    "not-kept":
      "サインインはメモリにだけ置き、ディスクには書きません。そのため、ブラウザーや拡張機能の再起動・再読み込み・更新で消えます。",
    required: "この操作を続けるには、AWS でのサインインが必要です。",
  },
  approve: "AWS で承認する",
  cancel: "やめる",
  invalid: "この拡張機能が開いた案内ではありません。",
};
