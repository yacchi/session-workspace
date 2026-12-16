import type { OrganizationCopy } from "../en/organization";

export const organizationCopyFr: OrganizationCopy = {
  title: "Organisation",
  experimental: "Version préliminaire",
  intro:
    "Paramètres que l'administrateur de votre organisation diffuse. Gratuit pendant la version préliminaire.",
  notSetUp:
    "Non configuré. Collez le code de configuration envoyé par votre administrateur, ou demandez-lui de le définir par la politique de votre navigateur.",
  setupCodeLabel: "Code de configuration",
  setupCodeContinue: "Continuer",
  fromSetup: (accountId: string, startUrl: string) =>
    `Lit depuis le compte ${accountId} après votre connexion à ${startUrl}`,
  fromPolicy: "Depuis la politique de votre navigateur",
  status: {
    "waiting-for-sign-in":
      "Connectez-vous au Provider pour lire les paramètres de votre organisation.",
    "not-assigned":
      "Le compte des paramètres ne vous est pas attribué, donc ses paramètres ne sont pas lus.",
    unreadable: "Impossible de lire les paramètres de votre organisation.",
    "no-certificate":
      "Votre organisation n'a pas de certificat, donc ses paramètres ne sont pas appliqués. Le Provider reste en place.",
    "certificate-invalid":
      "Le certificat de votre organisation n'est pas valide, donc ses paramètres ne sont pas appliqués.",
    "certificate-expired":
      "Le certificat de votre organisation a expiré, donc ses paramètres ne sont plus appliqués.",
    "no-document": "Votre organisation n'a publié aucun paramètre.",
    "document-invalid":
      "Les paramètres de votre organisation ne sont pas dans un format valide. Rien n'a été appliqué.",
    "document-newer":
      "Pour utiliser les paramètres de votre organisation, mettez à jour cette extension vers une version plus récente.",
    "awaiting-review":
      "Les paramètres de votre organisation attendent votre validation.",
    applied: "Appliqués.",
  },
  validUntil: (date: string) => `Certificat valide jusqu'au ${date}`,
  expiredOn: (date: string) => `Certificat expiré le ${date}`,
  checkedAt: (time: string) => `Dernière vérification ${time}`,
  refresh: "Vérifier à nouveau",
  forget: "Cesser d'utiliser",
  forgetHelp:
    "Le Provider reste en place. Les valeurs déjà appliquées restent comme vos propres valeurs.",
  reviewIntro:
    "Appliquer définit les valeurs ci-dessous. Vous ne pouvez pas modifier les valeurs « Fixe » tant qu'elles sont appliquées. Vous pouvez modifier les valeurs « Recommandé » plus tard.",
  apply: "Appliquer",
  fixed: "Fixe",
  recommended: "Recommandé",
  settingsHeading: "Paramètres",
  tagRulesHeading: "Règles de tags",
  providersHeading: "Providers",
  scriptHeading: "Script",
  scriptOffered:
    "Votre organisation propose ce script. Il ne s'exécute qu'après que vous l'avez adopté dans l'éditeur de script.",
  scriptAdopted: "Votre script est celui que propose votre organisation.",
  openScript: "Ouvrir dans l'éditeur de script",
  skipped: (count: number) =>
    `${count} éléments dépassaient la limite et n'ont pas été ajoutés.`,
  administered: "Défini par votre administrateur",
  fromOrganization: "De votre organisation",
  popupReview: "Les paramètres de l'organisation attendent votre validation",
  setup: {
    title: "Configurer votre organisation",
    intro:
      "Ce code de configuration ajoute un Provider IAM Identity Center et, après votre connexion, lit les paramètres de votre organisation. Rien ne change tant que vous n'avez pas approuvé.",
    startUrl: "URL de démarrage",
    region: "Région",
    account: "Compte des paramètres",
    role: "Lu en tant que",
    bucket: "Compartiment",
    existing:
      "Un Provider pour cette URL de démarrage existe déjà et sera utilisé.",
    approve: "Approuver et se connecter",
    cancel: "Annuler",
    invalid: "Ce code de configuration n'est pas valide.",
    newer:
      "Pour utiliser ce code de configuration, mettez à jour cette extension vers une version plus récente.",
    permissionDenied: "L'autorisation a été refusée. Rien n'a été ajouté.",
    full: "La liste des Providers est pleine. Retirez un Provider, puis collez à nouveau le code de configuration.",
    disabled:
      "Le Provider de cette URL de démarrage est désactivé. Activez-le dans la page des paramètres, puis collez à nouveau le code de configuration.",
    failed: "Le Provider n'a pas pu être ajouté.",
    signingIn: "Connectez-vous dans la fenêtre ouverte.",
    signInAgain: "Se reconnecter",
    reading: "Lecture des paramètres de votre organisation…",
    applied:
      "Les paramètres de votre organisation ont été appliqués. Vous pouvez fermer cet onglet.",
    openSettings: "Ouvrir les paramètres",
  },
};
