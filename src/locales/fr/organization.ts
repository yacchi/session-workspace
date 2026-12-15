import type { OrganizationCopy } from "../en/organization";

export const organizationCopyFr: OrganizationCopy = {
  title: "Organisation",
  experimental: "Expérimental",
  intro:
    "Paramètres que l'administrateur de votre organisation diffuse. Gratuit tant que la fonctionnalité est expérimentale.",
  notSetUp:
    "Non configuré. Collez le code de configuration envoyé par votre administrateur ou définissez-le par la politique de votre navigateur.",
  setupCodeLabel: "Code de configuration",
  setupCodeContinue: "Continuer",
  fromSetup: (accountId: string, startUrl: string) =>
    `Depuis le compte ${accountId}, lu via ${startUrl}`,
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
      "Les paramètres de votre organisation n'ont pas pu être interprétés. Rien n'a été appliqué.",
    "document-newer":
      "Les paramètres de votre organisation nécessitent une version plus récente de cette extension.",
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
    "Appliquer définit ces valeurs. Les valeurs fixes ne peuvent pas être modifiées tant qu'elles s'appliquent. Les valeurs recommandées sont un point de départ que vous pouvez modifier.",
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
  skipped: (count: number) => `Non ajoutés, faute de place : ${count}.`,
  administered: "Défini par votre administrateur",
  fromOrganization: "De votre organisation",
  popupReview: "Les paramètres de l'organisation attendent votre validation",
  setup: {
    title: "Configurer votre organisation",
    intro:
      "Ce lien ajoute un Provider IAM Identity Center et, après votre connexion, lit les paramètres de votre organisation. Rien ne change tant que vous n'avez pas approuvé.",
    openedFrom: "Ouvert depuis",
    unknown: "Inconnu",
    startUrl: "URL de démarrage",
    region: "Région",
    account: "Compte des paramètres",
    role: "Lu en tant que",
    bucket: "Compartiment",
    existing:
      "Un Provider pour cette URL de démarrage existe déjà et sera utilisé.",
    approve: "Approuver et se connecter",
    cancel: "Annuler",
    invalid: "Ce lien de configuration n'est pas valide.",
    newer:
      "Ce lien de configuration nécessite une version plus récente de cette extension.",
    permissionDenied: "L'autorisation a été refusée. Rien n'a été ajouté.",
    full: "La liste des Providers est pleine. Retirez un Provider, puis ouvrez à nouveau le lien.",
    disabled:
      "Le Provider de cette URL de démarrage est désactivé. Activez-le dans les paramètres, puis ouvrez à nouveau le lien.",
    failed: "Le Provider n'a pas pu être ajouté.",
    signingIn: "Connectez-vous dans la fenêtre ouverte.",
    signInAgain: "Se reconnecter",
    reading: "Lecture des paramètres de votre organisation…",
    applied:
      "Les paramètres de votre organisation ont été appliqués. Vous pouvez fermer cet onglet.",
    openSettings: "Ouvrir les paramètres",
  },
};
