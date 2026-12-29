import type { OrganizationCopy } from "../en/organization";

export const organizationCopyFr: OrganizationCopy = {
  title: "Organisation",
  intro: "Paramètres que l'administrateur de votre organisation diffuse.",
  setupCodeSummary: "Si un lien de configuration ne s'ouvre pas",
  setupCodeLabel: "Collez le lien que votre administrateur vous a donné",
  setupCodeContinue: "Continuer",
  fromSetup: (accountId: string, startUrl: string) =>
    `Lit depuis le compte ${accountId} après votre connexion à ${startUrl}`,
  fromPolicy: "Depuis la politique de votre navigateur",
  policyOffer:
    "La politique de votre navigateur indique où se trouvent les paramètres de votre organisation.",
  iniOffer: (sessionName: string) =>
    `La section [sso-session ${sessionName}] du fichier de configuration indique où se trouvent les paramètres de votre organisation.`,
  discoveredOffer:
    "Votre administrateur vous a attribué l'ensemble d'autorisations qui fournit les paramètres de votre organisation.",
  permissionSets: (patterns: string) =>
    `Ensemble d'autorisations : ${patterns}`,
  setUp: "Configurer",
  connectFirst: (sessionName: string) =>
    `Connectez d'abord le Provider ${sessionName}, puis configurez votre organisation.`,
  status: {
    "waiting-for-sign-in":
      "Connectez-vous au Provider pour lire les paramètres de votre organisation.",
    "not-assigned":
      "Le compte des paramètres ne vous est pas attribué, donc ses paramètres ne sont pas lus.",
    "permission-set-ambiguous":
      "Plusieurs de vos ensembles d'autorisations correspondent dans le compte des paramètres, donc ses paramètres ne sont pas lus.",
    unreadable: "Impossible de lire les paramètres de votre organisation.",
    "no-document": "Votre organisation n'a publié aucun paramètre.",
    "document-invalid":
      "Les paramètres de votre organisation ne sont pas dans un format valide. Rien n'a été appliqué.",
    "document-newer":
      "Pour utiliser les paramètres de votre organisation, mettez à jour cette extension vers une version plus récente.",
    "awaiting-review":
      "Les paramètres de votre organisation attendent votre validation.",
    applied: "Appliqués.",
  },
  checkedAt: (time: string) => `Dernière vérification ${time}`,
  refresh: "Vérifier à nouveau",
  forget: "Cesser d'utiliser",
  forgetHelp: "Le Provider et les valeurs déjà appliquées restent.",
  reviewIntro:
    "Les valeurs « Fixe » ne peuvent pas être changées tant qu'elles sont appliquées ; les valeurs « Recommandé » peuvent l'être plus tard.",
  apply: "Appliquer",
  notConnected:
    "Certains providers de votre organisation ne sont pas connectés. Connectez-les depuis la liste des providers dans les paramètres.",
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
  popupDiscovered:
    "Votre organisation fournit des paramètres pour cette extension",
  setup: {
    title: "Configurer votre organisation",
    intro:
      "L'extension pourra ainsi lire les paramètres distribués par votre organisation. Rien ne change tant que vous n'avez pas approuvé.",
    startUrl: "URL de démarrage",
    region: "Région",
    account: "Compte des paramètres",
    role: "Ensemble d'autorisations",
    bucket: "Compartiment",
    adding: "Un Provider sera ajouté pour cette URL de démarrage.",
    existing:
      "Un Provider pour cette URL de démarrage existe déjà et sera utilisé.",
    approve: "Approuver et se connecter",
    cancel: "Annuler",
    invalid: "Ce lien de configuration n'est pas valide.",
    newer:
      "Pour utiliser ce lien de configuration, mettez à jour cette extension vers une version plus récente.",
    permissionDenied: "L'autorisation a été refusée. Rien n'a été ajouté.",
    full: "La liste des Providers est pleine. Retirez un Provider, puis ouvrez à nouveau le lien de configuration.",
    disabled:
      "Le Provider de cette URL de démarrage est désactivé. Activez-le dans la page des paramètres, puis ouvrez à nouveau le lien de configuration.",
    failed: "Le Provider n'a pas pu être ajouté.",
    signingIn: "Connectez-vous dans la fenêtre ouverte.",
    signInAgain: "Se reconnecter",
    reading: "Lecture des paramètres de votre organisation…",
    applied:
      "Les paramètres de votre organisation ont été appliqués. Vous pouvez fermer cet onglet.",
    openSettings: "Ouvrir les paramètres",
    portalIntro:
      "Cela ajoute le portail ci-dessous à l'extension. Rien ne change tant que vous n'avez pas approuvé.",
    portalAdding:
      "Le portail sera ajouté. Après approbation, connectez-vous à ce portail.",
    portalExisting:
      "Le portail est déjà ajouté et sera utilisé. Après approbation, connectez-vous à ce portail.",
    portalAdded:
      "Le portail a été ajouté. Connectez-vous dans la fenêtre ouverte.",
    portalConnected: "Connecté au portail.",
  },
  check: {
    title: "Vérifier le lien",
    intro:
      "Vérifie si ce lien permet de lire les paramètres. Rien n'est enregistré ni appliqué.",
    portalOnly:
      "Ce lien ajoute seulement le portail, il n'y a donc rien à vérifier.",
    needsPortal:
      "Ajoutez d'abord le portail et connectez-vous-y. Rien n'est vérifié avant.",
    addPortal: "Ajouter le portail",
    button: "Vérifier",
    checking: "Vérification…",
    notSignedIn: "Connectez-vous d'abord au portail, puis vérifiez à nouveau.",
    assignmentsUnreadable:
      "Impossible de lire les ensembles d'autorisations qui vous sont attribués. Vérifiez à nouveau.",
    refused:
      "Le Provider connecté ne correspond pas au portail de ce lien. Rien n'a été lu.",
    failed: "La vérification n'a pas pu être terminée.",
    patternsHeading: "Ensembles d'autorisations du lien",
    notAssigned: "Non attribué à vous, donc non vérifié.",
    ambiguousPattern:
      "Plusieurs ensembles d'autorisations correspondent à ce motif. Un membre qui détient les mêmes est arrêté ici.",
    readsHeading: "Ensembles d'autorisations vérifiés",
    readable: "Lisible.",
    truncated: (max: number) =>
      `Seuls les ${max} premiers ensembles d'autorisations ont été vérifiés.`,
    selectedUsed: (roleName: string) => `Vous utiliseriez ${roleName}.`,
    selectedNone:
      "Aucun des ensembles d'autorisations du lien ne vous est attribué.",
    selectedAmbiguous:
      "Plusieurs de vos ensembles d'autorisations correspondent, vous seriez donc arrêté ici.",
    success: "Ce lien permet de lire les paramètres.",
    warning:
      "Certains ensembles d'autorisations ne peuvent pas lire les paramètres. Voir ci-dessous.",
    closing:
      "Cette vérification ne peut pas dire si chaque membre se voit attribuer l'un de ces ensembles d'autorisations.",
  },
};
