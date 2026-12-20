import type { PopupCopy } from "../en/popup";

export const popupCopyFr: PopupCopy = {
  openSettings: "Ouvrir la page des paramètres",
  statusConnectedFor: (span: string) => `Connecté (encore ${span})`,
  statusPortalBroken:
    "Portail d'accès AWS indisponible (changez la méthode de connexion dans les paramètres)",
  statusConnecting: "Connexion en cours…",
  statusAuth: "Connexion expirée (choisissez un rôle pour vous reconnecter)",
  statusAuthPortal:
    "Connexion requise (choisissez un rôle pour vous connecter)",
  statusNotConnected:
    "Non connecté (cliquez sur « Connecter » dans la page des paramètres)",
  statusFetchFailed: "Échec de la récupération de la configuration",
  statusProjectSignedOut: "Non connecté aux projets",
  statusUnreadable: "État indisponible",
  statusUpdateRequired:
    "Données synchronisées d'une version plus récente. Mettez à jour l'extension.",
  portalOfferAdd: "Vous pouvez ajouter ce portail comme Provider",
  searchProfiles: "Rechercher les profils utilisables",
  searchPlaceholder: "Profil, rôle ou compte",
  profileOrderLabel: "Ordre",
  profileOrderNames: {
    name: "Par nom",
    usage: "Les plus utilisés",
    priority: "Par sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Filtrer par étiquette",
  initialSelection: "Sélection initiale",
  sessionDetails: "Détails de la session",
  sessionWorkspace: "Sessions de la Console AWS",
  refreshSessions: "Actualiser les sessions",
  nativeMultiSession: "Ouvrir les paramètres multisession d'AWS",
  lifecycleTitle: "Cycle de vie des sessions",
  noActiveConfiguration: "Aucune configuration active",
  pasteConfiguration:
    "Aucune configuration active. Collez un fichier INI dans la page des paramètres, ou récupérez-la depuis un Provider.",
  noMatchingProfiles: "Aucun profil utilisable ne correspond.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 profil s'affiche quand vous lancez une recherche."
      : `${count} profils s'affichent quand vous lancez une recherche.`,
  noProfileWithAllTags: "Aucun profil n'a toutes les étiquettes sélectionnées.",
  matchesOutsideTags: (count: number) =>
    count === 1
      ? "1 profil correspond en dehors des étiquettes sélectionnées."
      : `${count} profils correspondent en dehors des étiquettes sélectionnées.`,
  currentAccountGroup: (account: string) => `Ce compte (${account})`,
  otherAccountsGroup: "Autres comptes",
  switchProfile: (name: string) => `Passer au rôle ${name}`,
  enterSession: (name: string) => `Aller à la session ${name}`,
  switchAlreadyStarting: (name: string) =>
    `Un changement de rôle vers ${name} est déjà en cours. Attendez qu'il se termine.`,
  sessionRemaining: (span: string) => `encore ${span}`,
  sessionParentClosed:
    "La session d'où vous avez changé de rôle n'est pas ouverte",
  sessionInferredProfile: "déduit",
  sessionInferredProfileHelp:
    "Le seul profil de la configuration actuelle qui correspond à cette session. Non confirmé par un changement de rôle enregistré.",
  runningSessionsGroup: "Sessions ouvertes",
  nativeFallback: (code: string) =>
    `Impossible de changer de rôle ici. Utilisez la page de changement de rôle de la Console AWS (${code}).`,
  manualSwitchRole:
    "Ouvrez la page de changement de rôle de la Console AWS et vérifiez la source, le compte et le rôle IAM.",
  switchSubmitted: "Le changement de rôle a été envoyé dans la Console AWS.",
  switchSubmittedInNewTab:
    "Aucun onglet de la Console AWS n'était ouvert : un nouvel onglet a été ouvert pour le changement de rôle.",
  noConsoleTab: "Impossible d'ouvrir la Console AWS. Ouvrez-la et réessayez.",
  noSourceSession:
    "La session d'où part ce changement de rôle n'est pas ouverte. Ouvrez son onglet et réessayez.",
  identityCenterUnavailable:
    "Impossible d'obtenir des identifiants depuis IAM Identity Center. Vérifiez sa connexion dans la page des paramètres et réessayez.",
  noConnection:
    "La sso-session de ce profil n'a pas de Provider. Ajoutez-en un sous Providers dans la page des paramètres.",
  projectListUnreadable:
    "Impossible de lire vos projets AWS. Connectez-vous à AWS et réessayez.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Une fenêtre de connexion à IAM Identity Center s'est ouverte. Approuvez-la, et ${name} s'ouvrira.`,
  sessionLimitReached:
    "AWS autorise cinq sessions à la fois, y compris celle avec laquelle vous vous êtes connecté. Déconnectez-vous de l'une d'elles, puis changez de rôle.",
  switchUnauthorized:
    "AWS indique que la session d'où part ce changement de rôle ne peut pas assumer ce rôle. Vérifiez le source_profile du profil, ou ouvrez une session qui peut l'assumer.",
  endpointUnanswered:
    "AWS n'a pas répondu au changement de rôle. Vérifiez votre connexion réseau et réessayez.",
  multiSessionRequiredNotice:
    "La multisession est désactivée dans cette Console AWS. Activez-la pour changer de rôle.",
  multiSessionRequired:
    "La multisession est désactivée dans cette Console AWS : le rôle n'a donc pas été changé. Dans la page des paramètres, ouvrez « Détails de la session » et activez la multisession.",
  nativeFormFailure:
    "Impossible d'envoyer le changement de rôle. Utilisez la page de changement de rôle de la Console AWS.",
  observationsLoaded: "Sessions chargées.",
  noObservedSessions: "Aucune session ouverte.",
  unknown: "inconnu",
  unmatchedIdentity: "Aucun profil correspondant",
  sessionHere: "L'onglet affiché",
  shareConsoleUrl: "Copier l'URL de partage",
  shareConsoleUrlCopied:
    "URL copiée. Chaque personne qui l'ouvre arrive dans sa propre session.",
  shareConsoleUrlFailure: (url: string) =>
    `Impossible de copier dans le presse-papiers. Copiez cette URL à la main : ${url}`,
  deadEndChooseRole: "Choisissez à droite un rôle pour ouvrir ce lien",
  returnToBasis: "Quitter le rôle",
  returnToBasisHelp:
    "Quitte ce rôle et revient à l'utilisateur ou au rôle avec lequel vous vous êtes connecté.",
  returnToBasisFailure:
    "Impossible de quitter le rôle. Utilisez « Switch back » dans la Console AWS.",
  sessionMatchConfidence: {
    confirmed: "Confirmé",
    "unique-inferred": "Déduit",
  },
  sessionLoading: "Chargement des sessions…",
  sessionFailure:
    "Impossible de charger les sessions. Utilisez le menu de compte de la Console AWS.",
  sessionFallback:
    "Vous pouvez changer de rôle manuellement dans un onglet de la Console AWS.",
  nativeEnableGuidance:
    "Activez la multisession dans la Console AWS, puis actualisez.",
  nativeEnableFallback:
    "Ouvrez le menu de compte de la Console AWS et activez-y la multisession.",
  verifyingNative: "Vérification de la Console AWS…",
  configurationLoading: "Chargement de la configuration…",
  configurationLoaded: "Configuration chargée.",
  configurationUnreadable:
    "Impossible de lire la configuration enregistrée. Rouvrez cette fenêtre dans un instant. Rien n'a été supprimé.",
  configurationUnable: "Impossible de charger la configuration.",
  activeRevision: (revision: number, mode: string) =>
    `Révision active ${revision} · mode ${mode}`,
  noActiveRevision: "Aucune révision active",
  sameAccountDialogTitle: "Un autre rôle de ce compte",
  sameAccountDialogMessage:
    "Fermer cette session et ouvrir le rôle à sa place ? Vos pages ouvertes passent dans la nouvelle session, et le nombre de sessions ne change pas. « Ouvrir en plus » l'ouvre comme une session supplémentaire.",
  sameAccountDialogRemember: "Mémoriser ce choix",
  sameAccountDialogRememberHelp:
    "Vous pourrez le modifier plus tard dans la page des paramètres.",
  sameAccountDialogAdd: "Ouvrir en plus",
  sameAccountDialogMove: "Fermer et y aller",
};
