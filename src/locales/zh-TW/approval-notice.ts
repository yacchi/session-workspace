import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyZhTW: ApprovalNoticeCopy = {
  heading: "需要登入 AWS 才能繼續",
  pressed: "您點選的項目",
  profile: "設定檔",
  role: "角色",
  account: "帳戶",
  reasons: {
    "first-sign-in": "此瀏覽器尚未登入這個 IAM Identity Center。",
    "not-kept":
      "登入狀態不會儲存到磁碟。重新啟動、重新載入或更新瀏覽器或擴充功能都會清除它。",
    required: "此操作需要在 AWS 上登入才能繼續。",
  },
  approve: "在 AWS 上核准",
  cancel: "取消",
  invalid: "這不是此擴充功能開啟的通知。",
};
