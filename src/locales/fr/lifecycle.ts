import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyFr: LifecycleCopy = {
  loading: "Chargement des actions du cycle de vie…",
  empty: "Aucune action du cycle de vie de rôle géré n'est disponible.",
  failure:
    "Les actions du cycle de vie n'ont pas pu être chargées en toute sécurité. Utilisez le flux natif d'AWS.",
  success: "Actions du cycle de vie chargées.",
  active: "Actif",
  expired: "Expiré",
  inactive: "Inactif",
  manual:
    "Effectuez manuellement le changement de rôle AWS depuis la source configurée, puis revenez à l'onglet d'origine et rechargez-le.",
  different:
    "AWS a rétabli le rôle dans un autre emplacement de session. Confirmez de nouveau pour ouvrir la page conservée dans cet emplacement vérifié.",
  acting: {
    signOut: {
      pending: "Déconnexion en cours…",
      "awaiting-sign-in":
        "La déconnexion nécessite une connexion à IAM Identity Center. Approuvez-la dans la fenêtre qui s'est ouverte, et la déconnexion se poursuit.",
      completed: "Déconnecté.",
      "handed-off": "Transmis à AWS. Continuez sur la page qui s'est ouverte.",
      failed: "Impossible de se déconnecter.",
    },
    resume: {
      pending: "Rétablissement de la session en cours…",
      "awaiting-sign-in":
        "Rétablir la session nécessite une connexion à IAM Identity Center. Approuvez-la dans la fenêtre qui s'est ouverte, et le rétablissement se poursuit.",
      completed: "La session est rétablie.",
      "handed-off": "Transmis à AWS. Continuez sur la page qui s'est ouverte.",
      failed: "Impossible de rétablir la session.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Vous pouvez l'exécuter à nouveau.",
  actingNoRetry: "Cette action n'est plus proposée.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "IAM Identity Center doit être reconnecté.",
    ISSUE_NOT_ISSUABLE: "Ce rôle ne peut pas être ouvert par émission.",
    ISSUE_SESSION_LIMIT: "AWS a déjà autant de sessions qu'il en autorise.",
    ISSUE_UNREACHABLE: "AWS ou IAM Identity Center n'a pas répondu.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Ouvrez la page des paramètres pour plus de détails.",
  signOut: "Déconnecter le rôle",
  reactivate: "Réactiver le rôle",
  returnToWorking: "Revenir au rôle de travail",
  showManual: "Afficher les étapes de rétablissement manuel",
  confirmDifferent: "Ouvrir la page dans la session vérifiée",
  stateLine: (state: string) => `État : ${state}`,
  actionsFor: (label: string) => `Actions pour ${label}`,
};
