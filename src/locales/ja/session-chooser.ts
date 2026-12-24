import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyJa: SessionChooserCopy = {
  title: "この一覧にないロールで開く",
  detail: (account: string) =>
    `Session Workspace から ${account} のロールを選べます`,
  detailWithoutAccount:
    "Session Workspace からロールを選んで、このリンクを開けます",
  button: "ロールを選ぶ",
  failed: "ツールバーの Session Workspace のアイコンからロールを選んでください",
};
