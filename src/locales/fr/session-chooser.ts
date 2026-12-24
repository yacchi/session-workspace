import type { SessionChooserCopy } from "../en/session-chooser";

export const sessionChooserCopyFr: SessionChooserCopy = {
  title: "Ouvrir avec un rôle absent de cette liste",
  detail: (account: string) =>
    `Choisissez un rôle pour ${account} dans Session Workspace`,
  detailWithoutAccount:
    "Choisissez un rôle dans Session Workspace pour ouvrir ce lien",
  button: "Choisir un rôle",
  failed:
    "Choisissez un rôle depuis l'icône Session Workspace dans la barre d'outils",
};
