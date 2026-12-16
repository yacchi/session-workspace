import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyZhTW: SwitchRoleCopy = {
  expectedSource: (name: string) => `來源：${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}帳戶：${account}。IAM 角色：${role}。`,
  fieldInvolved: (field: string) => `有問題的欄位：${field}。`,
  prepared: (expected: string) =>
    `${expected}請在 AWS 頁面上確認內容，然後送出。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace 無法填寫切換角色表單（${code}）。${where}${expected}請在 AWS 頁面上填寫並送出。`,
  configuredSource: "依設定",
};
