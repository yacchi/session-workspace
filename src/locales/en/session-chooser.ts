export const sessionChooserCopyEn = {
  title: "Open with a role not in this list",
  detail: (account: string) =>
    `Choose a role for ${account} in Session Workspace`,
  button: "Choose a role",
  failed: "Choose a role from the Session Workspace icon in the toolbar",
};
export type SessionChooserCopy = typeof sessionChooserCopyEn;
