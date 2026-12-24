import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyDe: SessionChooserCopy = {
  title: "Mit einer Rolle öffnen, die nicht in dieser Liste steht",
  detail: (account: string) =>
    `Wählen Sie in Session Workspace eine Rolle für ${account}`,
  detailWithoutAccount:
    "Wählen Sie in Session Workspace eine Rolle, um diesen Link zu öffnen",
  button: "Rolle wählen",
  failed:
    "Wählen Sie eine Rolle über das Session-Workspace-Symbol in der Symbolleiste",
};
