import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyEs: SessionChooserCopy = {
  title: "Abrir con un rol que no está en esta lista",
  detail: (account: string) =>
    `Elige un rol para ${account} en Session Workspace`,
  detailWithoutAccount:
    "Elige un rol en Session Workspace para abrir este enlace",
  button: "Elegir un rol",
  failed:
    "Elige un rol desde el icono de Session Workspace en la barra de herramientas",
};
