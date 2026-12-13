import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyZhCN: SwitchRoleCopy = {
  expectedSource: (name: string) => `预期的 Source：${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}账号：${account}。IAM 角色：${role}。`,
  fieldInvolved: (field: string) => `涉及的字段：${field}。`,
  prepared: (expected: string) =>
    `授权由 AWS 执行。${expected} 请检查 AWS 原生表单并在 AWS 中提交。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW 无法安全地完成原生表单（${code}）。${where}${expected} 请在 AWS 中手动完成。`,
  configuredSource: "已配置的 Source",
};
