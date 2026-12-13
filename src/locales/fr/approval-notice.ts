import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyFr: ApprovalNoticeCopy = {
  heading: "Connectez-vous à AWS pour continuer",
  pressed: "Action déclenchée",
  profile: "Profile",
  role: "Rôle",
  account: "Compte",
  reasons: {
    "first-sign-in":
      "Ce navigateur ne s'est pas encore connecté à cet IAM Identity Center.",
    "not-kept":
      "La connexion est conservée uniquement en mémoire, jamais sur le disque. Un redémarrage, un rechargement ou une mise à jour du navigateur ou de l'extension la supprime donc.",
    required: "Cette action nécessite une connexion sur AWS pour continuer.",
  },
  approve: "Approuver sur AWS",
  cancel: "Annuler",
  invalid: "Cet avis n'a pas été ouvert par cette extension.",
};
