import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyZhTW: ApprovalNoticeCopy = {
  heading: "需要登入 AWS 才能繼續",
  pressed: "您按下的操作",
  profile: "Profile",
  role: "角色",
  account: "帳戶",
  reasons: {
    "first-sign-in": "此瀏覽器尚未登入這個 IAM Identity Center。",
    "not-kept":
      "登入狀態只保存在記憶體中，從不寫入磁碟，因此瀏覽器或擴充功能重新啟動、重新載入或更新時就會消失。",
    required: "此操作需要在 AWS 上登入才能繼續。",
  },
  approve: "在 AWS 上核准",
  cancel: "取消",
  invalid: "這不是此擴充功能開啟的通知。",
};
