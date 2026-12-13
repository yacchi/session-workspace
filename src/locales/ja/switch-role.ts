import type { SwitchRoleCopy } from "../en/switch-role";

export const switchRoleCopyJa: SwitchRoleCopy = {
  expectedSource: (name: string) => `想定している Source: ${name}。`,
  expected: (source: string, account: string, role: string) =>
    `${source}アカウント: ${account}。IAM ロール: ${role}。`,
  fieldInvolved: (field: string) => `見つからなかった項目: ${field}。`,
  prepared: (expected: string) =>
    `認可は AWS が実行します。${expected} AWS の標準フォームを確認して送信してください。`,
  manualFallback: (code: string, where: string, expected: string) =>
    `ARW は標準フォームを安全に準備できませんでした (${code})。${where}${expected} AWS で手動で完了してください。`,
  configuredSource: "設定済みの Source",
};
