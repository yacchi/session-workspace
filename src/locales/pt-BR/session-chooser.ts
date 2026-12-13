import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyPtBR: SessionChooserCopy = {
  title: "Abrir com uma função que não está nesta lista",
  detail: (account: string) =>
    `Escolha uma função para ${account} no Session Workspace`,
  button: "Escolher uma função",
  failed: "Escolha uma função pelo ícone da extensão na barra de ferramentas",
};
