import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyJa: SwitchRoleCopy = {
  expectedSource: (name: string) => `Source: ${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}アカウント: ${account}。IAM ロール: ${role}。`,
  fieldInvolved: (field: string) => `問題のあった項目: ${field}。`,
  prepared: (expected: string) =>
    `${expected}AWS の画面で内容を確認してから送信してください。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `Session Workspace はロールの切り替えフォームに入力できませんでした（${code}）。${where}${expected}AWS の画面で入力して送信してください。`,
  configuredSource: "設定済みのもの",
};
