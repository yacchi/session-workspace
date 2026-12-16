import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyZhCN: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source：${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}账号：${account}。IAM 角色：${role}。`,
  fieldInvolved: (field: string) => `有问题的字段：${field}。`,
  prepared: (expected: string) =>
    `${expected} 请在 AWS 页面上确认内容，然后提交。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace 无法填写切换角色表单（${code}）。${where}${expected} 请在 AWS 页面上填写并提交。`,
  configuredSource: "按配置",
};
