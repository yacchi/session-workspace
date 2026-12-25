import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyFr: UpdateNoticeCopy = {
  ready: (version: string) => `La version ${version} est prête.`,
  update: "Mettre à jour",
  saveFirst:
    "La mise à jour ferme cette page. Enregistrez d'abord vos modifications.",
  check: "Rechercher des mises à jour",
  upToDate: "Vous avez la dernière version.",
  downloading: "Téléchargement d'une nouvelle version en cours.",
  throttled: "Vérifications trop fréquentes. Réessayez plus tard.",
  failed: "Impossible de rechercher les mises à jour.",
};
