import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyZhTW: SessionChooserCopy = {
  title: "以不在此清單中的角色開啟",
  detail: (account: string) => `在 Session Workspace 中為 ${account} 選擇角色`,
  detailWithoutAccount: "在 Session Workspace 中選擇角色即可開啟此連結",
  button: "選擇角色",
  failed: "請從工具列中的 Session Workspace 圖示選擇角色",
};
