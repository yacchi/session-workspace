import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyFr: LifecycleCopy = {
  loading: "Chargement des actions…",
  empty: "Aucun rôle n'a d'action disponible.",
  failure: "Impossible de charger les actions. Utilisez plutôt la Console AWS.",
  success: "Actions chargées.",
  active: "Actif",
  expired: "Expiré",
  inactive: "Inactif",
  manual:
    "Avec la source que vous avez configurée, effectuez manuellement le changement de rôle AWS, puis revenez à l'onglet d'origine et rechargez-le.",
  different:
    "AWS a rouvert ce rôle dans une autre session. Pour ouvrir la page d'origine dans cette session, cliquez sur « Ouvrir la page dans l'autre session ».",
  acting: {
    signOut: {
      pending: "Déconnexion en cours…",
      "awaiting-sign-in":
        "La déconnexion nécessite une connexion à IAM Identity Center. Approuvez-la dans la fenêtre qui s'est ouverte, puis la déconnexion se poursuit.",
      completed: "Déconnecté.",
      "handed-off": "La page AWS est ouverte. Poursuivez sur cette page.",
      failed: "Impossible de se déconnecter.",
    },
    resume: {
      pending: "Reprise en cours…",
      "awaiting-sign-in":
        "La reprise nécessite une connexion à IAM Identity Center. Approuvez-la dans la fenêtre qui s'est ouverte, puis la reprise se poursuit.",
      completed: "Reprise effectuée.",
      "handed-off": "La page AWS est ouverte. Poursuivez sur cette page.",
      failed: "Impossible de reprendre.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Réessayez.",
  actingNoRetry: "Cette action n'est plus disponible.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Vous devez vous connecter à IAM Identity Center.",
    ISSUE_NOT_ISSUABLE: "L'extension ne peut pas ouvrir ce rôle directement.",
    ISSUE_SESSION_LIMIT:
      "Vous avez atteint le nombre de sessions simultanées autorisé par AWS.",
    ISSUE_UNREACHABLE: "AWS ou IAM Identity Center n'a pas répondu.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Ouvrez la page des paramètres pour plus de détails.",
  signOut: "Se déconnecter du rôle",
  reactivate: "Rouvrir le rôle",
  returnToWorking: "Revenir au rôle de travail",
  showManual: "Afficher les étapes manuelles",
  confirmDifferent: "Ouvrir la page dans l'autre session",
  stateLine: (state: string) => `État : ${state}`,
  actionsFor: (label: string) => `Actions pour ${label}`,
};
