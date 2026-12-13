import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyZhCN: ApprovalNoticeCopy = {
  heading: "登录 AWS 以继续",
  pressed: "您执行的操作",
  profile: "Profile",
  role: "角色",
  account: "账号",
  reasons: {
    "first-sign-in": "此浏览器尚未登录此 IAM Identity Center。",
    "not-kept":
      "登录状态仅保存在内存中，从不写入磁盘，因此浏览器或扩展程序重启、重新加载或更新后会丢失。",
    required: "此操作需要在 AWS 上登录才能继续。",
  },
  approve: "在 AWS 上批准",
  cancel: "取消",
  invalid: "这不是此扩展程序打开的通知。",
};
