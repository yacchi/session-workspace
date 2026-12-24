import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyPtBR: SessionChooserCopy = {
  title: "Abrir com uma função que não está nesta lista",
  detail: (account: string) =>
    `Escolha uma função para ${account} no Session Workspace`,
  detailWithoutAccount:
    "Escolha uma função no Session Workspace para abrir este link",
  button: "Escolher uma função",
  failed:
    "Escolha uma função pelo ícone do Session Workspace na barra de ferramentas",
};
