import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyJa: SessionChooserCopy = {
  title: "この一覧に無いロールで開く",
  detail: (account: string) =>
    `Session Workspace から ${account} のロールを選べます`,
  button: "ロールを選ぶ",
  failed: "ツールバーの拡張機能のアイコンからロールを選んでください",
};
