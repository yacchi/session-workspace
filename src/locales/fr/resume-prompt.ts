import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyFr: ResumePromptCopy = {
  offerLine: (profileName: string) => `La session ${profileName} a expiré.`,
  offerAction: "Reprendre ce rôle",
  sourceLapsed:
    "La session depuis laquelle vous avez changé de rôle a aussi expiré. Rouvrez-la depuis le pop-up de l'extension.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `La session depuis laquelle vous avez changé de rôle, ${sourceProfileName}, a aussi expiré. Rouvrez ${sourceProfileName} depuis le pop-up de l'extension.`,
  pressed: "Reprise en cours…",
  resumed: "Reprise effectuée. Cette page affiche encore l'ancienne session.",
  reload: "Recharger cette page",
  reloading: "Rechargement…",
  underWay: "Reprise toujours en cours. Veuillez patienter.",
  awaitingSignIn:
    "Vous devez vous connecter à IAM Identity Center. Approuvez la connexion dans la fenêtre qui s'est ouverte pour reprendre ce rôle.",
  failed: "Impossible de reprendre.",
  retry: "Réessayer",
  usePopup:
    "Impossible de reprendre. Utilisez plutôt le pop-up de l'extension.",
  stale:
    "L'extension a été mise à jour. Reprenez depuis le pop-up de l'extension.",
};
