import type { PopupCopy } from "../en/popup";

export const popupCopyFr: PopupCopy = {
  openSettings: "Ouvrir la page des paramètres",
  statusConnectedFor: (span: string) => `Connecté (encore ${span})`,
  statusPortalBroken:
    "L'API du portail est indisponible (changez de méthode dans les paramètres)",
  statusConnecting: "Connexion en cours…",
  statusAuth:
    "Autorisation expirée — cliquer sur un rôle relance l'autorisation",
  statusAuthPortal: "Connexion requise — cliquer sur un rôle vous connecte",
  statusNotConnected:
    "Non connecté — cliquez sur « Connecter » dans la page des paramètres",
  statusFetchFailed: "Échec de la récupération de la configuration",
  statusProjectSignedOut: "Non connecté aux projets",
  statusUnreadable: "État indisponible",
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
  sessionWorkspace: "Espace de travail des sessions",
  refreshSessions: "Actualiser les observations de session",
  nativeMultiSession: "Ouvrir les contrôles natifs de la multisession",
  lifecycleTitle: "Cycle de vie des sessions",
  noActiveConfiguration: "Aucune configuration active",
  pasteConfiguration:
    "Aucune configuration active. Collez un fichier INI dans la page des paramètres, ou récupérez-la depuis un Provider.",
  noMatchingProfiles: "Aucun profil utilisable ne correspond.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 profil s'affiche quand vous lancez une recherche."
      : `${count} profils s'affichent quand vous lancez une recherche.`,
  currentAccountGroup: (account: string) => `Ce compte (${account})`,
  otherAccountsGroup: "Autres comptes",
  switchProfile: (name: string) => `Passer au rôle ${name}`,
  enterSession: (name: string) => `Aller à la session ${name}`,
  switchAlreadyStarting: (name: string) =>
    `Un changement de rôle vers ${name} est déjà en cours. Attendez qu'il se termine.`,
  sessionRemaining: (span: string) => `encore ${span}`,
  sessionParentClosed: "La session d'origine n'est pas ouverte",
  sessionInferredProfile: "déduit",
  sessionInferredProfileHelp:
    "Ce profil est le seul de la configuration en vigueur à correspondre à cette identité. Il n'a pas été confirmé par un changement de rôle enregistré.",
  runningSessionsGroup: "Sessions ouvertes",
  nativeFallback: (code: string) => `Repli natif ou manuel requis : ${code}.`,
  manualSwitchRole:
    "Ouvrez manuellement la page de changement de rôle AWS et vérifiez la source, le compte et le rôle IAM.",
  switchSubmitted: "Le changement de rôle a été envoyé dans la Console AWS.",
  switchSubmittedInNewTab:
    "Aucun onglet de la Console AWS n'était ouvert : un nouvel onglet a donc été ouvert et le changement de rôle y a été envoyé.",
  noConsoleTab:
    "Impossible d'ouvrir une page de la Console AWS. Ouvrez la Console et réessayez.",
  noSourceSession:
    "La session d'où part ce changement de rôle n'est pas ouverte. En multisession, une Console ne répond qu'à un changement de rôle venant de cette session : ouvrez son onglet et réessayez.",
  identityCenterUnavailable:
    "Identity Center n'a pas pu émettre cette session. Vérifiez la connexion à Identity Center, puis réessayez.",
  noConnection:
    "La sso-session de ce profil n'a pas de connexion (Provider). Ajoutez-en une sous Providers dans la page des paramètres.",
  projectListUnreadable:
    "La liste de vos projets AWS n'a pas pu être lue. Connectez-vous à AWS, puis cliquez de nouveau dessus.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center demande une connexion : une fenêtre d'approbation s'est ouverte. Approuvez-la là, et ${name} s'ouvrira ensuite.`,
  sessionLimitReached:
    "AWS a atteint sa limite de sessions simultanées (cinq, celle avec laquelle vous êtes connecté comprise). Déconnectez-en une, puis changez de rôle.",
  switchUnauthorized:
    "AWS a répondu que la session d'où part ce changement de rôle n'est pas autorisée à assumer ce rôle. Vérifiez le source_profile du profil, ou ouvrez une session qui peut l'assumer.",
  endpointUnanswered:
    "AWS n'a jamais répondu à ce changement de rôle. Ce n'est pas un refus, car ceux-ci arrivent vite et sont explicites : vérifiez la connexion, puis réessayez.",
  multiSessionRequiredNotice:
    "Cette Console AWS a la multisession désactivée. Cette extension l'exige, donc aucun rôle ne peut être changé tant qu'elle n'est pas activée.",
  multiSessionRequired:
    "Cette Console AWS a la multisession désactivée. Cette extension l'exige, donc le changement de rôle n'a pas été effectué. Ouvrez les contrôles AWS depuis « Détails de la session » dans la page des paramètres et activez-la.",
  nativeFormFailure:
    "Le changement de rôle n'a pas pu être envoyé. Utilisez le flux natif d'AWS.",
  observationsLoaded: "Observations de session chargées.",
  noObservedSessions: "Aucune session observée.",
  unknown: "inconnu",
  unmatchedIdentity: "Identité AWS non reconnue ou ambiguë",
  sessionHere: "L'onglet affiché",
  shareConsoleUrl: "Copier l'URL de partage",
  shareConsoleUrlCopied:
    "URL copiée sans son emplacement. AWS envoie celui qui l'ouvre vers sa propre session.",
  shareConsoleUrlFailure: (url: string) =>
    `Impossible d'écrire dans le presse-papiers. Copiez cette URL à la main : ${url}`,
  deadEndChooseRole: "Choisissez à droite un rôle pour ouvrir ce lien",
  returnToBasis: "Revenir au point de départ",
  returnToBasisHelp:
    "Quitte le rôle et revient à l'identité à partir de laquelle il a été assumé.",
  returnToBasisFailure:
    "Impossible de revenir au point de départ. Utilisez le retour de la Console AWS.",
  sessionMatchConfidence: {
    confirmed: "Confirmé",
    "unique-inferred": "Déduit de façon unique",
  },
  sessionLoading: "Chargement des observations de session…",
  sessionFailure:
    "Impossible d'observer les sessions ; utilisez le menu natif d'AWS.",
  sessionFallback:
    "Le repli manuel est disponible dans un onglet de la Console AWS compatible.",
  nativeEnableGuidance:
    "Activez la multisession avec le contrôle natif d'AWS, puis actualisez.",
  nativeEnableFallback:
    "Ouvrez le menu de compte natif d'AWS et activez la multisession manuellement.",
  verifyingNative: "Vérification de l'interface native d'AWS…",
  configurationLoading: "Chargement de la configuration…",
  configurationLoaded: "Configuration chargée.",
  configurationUnreadable:
    "La configuration enregistrée n'a pas pu être lue. Rouvrez cette fenêtre dans un instant : rien n'a été supprimé.",
  configurationUnable: "Impossible de charger la configuration.",
  activeRevision: (revision: number, mode: string) =>
    `Révision active ${revision} · mode ${mode}`,
  noActiveRevision: "Aucune révision active",
  sameAccountDialogTitle: "Un autre rôle du compte où vous êtes",
  sameAccountDialogMessage:
    "Fermer la session que vous consultez et ouvrir ce rôle ? Les pages ouvertes sont transférées vers la nouvelle session, et le nombre de sessions n'augmente pas. « Ouvrir en plus » ouvre cette session à côté, comme auparavant.",
  sameAccountDialogRemember: "Mémoriser ce choix",
  sameAccountDialogRememberHelp:
    "Vous pourrez le modifier plus tard dans la page des paramètres.",
  sameAccountDialogAdd: "Ouvrir en plus",
  sameAccountDialogMove: "Fermer et y aller",
};
