import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyZhCN: SessionChooserCopy = {
  title: "用不在此列表中的角色打开",
  detail: (account: string) => `在 Session Workspace 中为 ${account} 选择角色`,
  detailWithoutAccount: "在 Session Workspace 中选择角色即可打开此链接",
  button: "选择角色",
  failed: "请通过工具栏中的 Session Workspace 图标选择角色",
};
