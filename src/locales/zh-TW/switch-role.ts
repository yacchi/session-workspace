import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyZhTW: SwitchRoleCopy = {
  expectedSource: (name: string) => `預期的 Source：${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}帳戶：${account}。IAM 角色：${role}。`,
  fieldInvolved: (field: string) => `相關欄位：${field}。`,
  prepared: (expected: string) =>
    `授權由 AWS 執行。${expected}請檢查原生表單，並在 AWS 中送出。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW 無法安全地完成原生表單（${code}）。${where}${expected}請在 AWS 中手動完成。`,
  configuredSource: "已設定的 Source",
};
