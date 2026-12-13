import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyFr: ResumePromptCopy = {
  offerLine: (profileName: string) => `La session ${profileName} a expiré.`,
  offerAction: "Reprendre ce rôle",
  sourceLapsed:
    "La session précédente a aussi expiré. Rouvrez-la depuis le pop-up.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `La session précédente, ${sourceProfileName}, a aussi expiré. Rouvrez ${sourceProfileName} depuis le pop-up.`,
  pressed: "Reprise en cours…",
  resumed: "Reprise effectuée. Cette page affiche encore l'ancienne session.",
  reload: "Recharger cette page",
  reloading: "Rechargement…",
  underWay: "La reprise est toujours en cours.",
  awaitingSignIn:
    "Une connexion à Identity Center est nécessaire. Une fenêtre d'approbation s'est ouverte. Approuvez-la pour reprendre ce rôle.",
  failed: "Impossible de reprendre.",
  retry: "Réessayer",
  usePopup:
    "Impossible de reprendre. Utilisez plutôt le pop-up de l'extension.",
  stale:
    "L'extension a été mise à jour. Reprenez depuis le pop-up de l'extension.",
};
