import type { ProvidersCopy } from "../en/providers";

export const providersCopyFr: ProvidersCopy = {
  select: "Provider concerné",
  selectHelp:
    "Le Provider sur lequel agissent Connecter, Récupérer et Déconnecter.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Service local natif",
    project: "Projets AWS (Builder ID)",
  },
  projectProviderName: "Projets AWS",
  sourceKindNames: {
    "identity-center": "API Identity Center (comptes et rôles)",
    s3: "Objet S3",
    loopback: "Service local",
    project: "Liste de projets",
  },
  sourceKindHelp: {
    "identity-center":
      "Lit les comptes et les rôles attribués dans l'instance IAM Identity Center par laquelle cette connexion s'autorise. Cette source n'a aucun paramètre propre.",
    s3: "Lit un objet de configuration depuis S3. L'adresse lue est définie ci-dessous.",
  },
  authStateNames: {
    connected: "Connecté",
    unreachable: "AWS injoignable",
    expired: "Expiré",
    "not-connected": "Non connecté",
  },
  providersIntro:
    "Les Providers de configuration définis. Chaque Provider activé fournit exactement une source au script. La configuration manuelle a sa propre entrée dans le menu.",
  providersEmpty: "Aucun Provider configuré pour l'instant.",
  providersUnreadable:
    "La liste des Providers n'a pas pu être lue. Rien n'a été supprimé.",
  providersNone: "Aucun Provider n'est configuré.",
  providerAdd: "Ajouter un Provider",
  providerRemove: "Retirer",
  providerRemoveTitle: "Retirer le Provider",
  providerRemoveConfirm: (name: string) =>
    `Retirer le Provider « ${name} » ? Son autorisation et ses données récupérées seront retirées avec lui.`,
  rowDetails: "Détails",
  rowEnable: "Activer",
  rowRunning: "En cours",
  rowSignIn: "Se connecter",
  listStatusScope: "Liste des Providers :",
  refreshAll: "Tout actualiser",
  refreshAllHelp:
    "Récupère les données de chaque Provider activé et relance le script. Chaque Provider indique son résultat sur sa propre ligne.",
  refreshRunning: "Actualisation en cours…",
  refreshSkipped: "Ignoré : désactivé.",
  refreshNone: "Aucun Provider activé à actualiser. Activez-en d'abord un.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `${result.ok} sur ${attempted} ${attempted < 2 ? "Provider activé actualisé" : "Providers activés actualisés"}.`,
    ];
    if (result.failed > 0)
      parts.push(
        `${result.failed} en échec — chaque échec est signalé sur sa propre ligne.`,
      );
    if (result.skipped > 0)
      parts.push(
        `${result.skipped} ${result.skipped < 2 ? "Provider désactivé ignoré" : "Providers désactivés ignorés"}.`,
      );
    return parts.join(" ");
  },
  detailsEdit: "Modifier les paramètres",
  detailsClose: "Fermer",
  discardTitle: "Abandonner les modifications",
  discardMessage:
    "Cette modification contient des changements non enregistrés. Les abandonner et revenir aux détails ?",
  discardKeep: "Continuer la modification",
  discardConfirm: "Abandonner les modifications",
  providerTooLarge:
    "La liste des Providers dépasserait la taille pouvant être synchronisée. Raccourcissez les noms, les clés S3 ou les URL de démarrage, ou retirez un Provider.",
  columnName: "Nom",
  columnKind: "Type",
  columnTarget: "Cible",
  portal: "Portail",
  columnAuth: "Autorisation",
  columnSources: "Sources de données",
  providerSources: "Sources de données",
  providerSourcesHelp:
    "Ce que cette connexion lit. Chaque source activée ajoute une entrée au script : une connexion qui lit les deux en ajoute donc deux.",
  providerSourcesRequired:
    "Choisissez au moins une source de données. Une connexion qui ne lit rien ne récupère rien.",
  providerSourcesNone: "Aucune",
  editorAddTitle: "Ajouter un Provider",
  detailsTitle: "Détails du Provider",
  detailsSettingsTitle: "Paramètres",
  providerName: "Nom",
  providerNameHelp:
    "Le nom affiché dans la liste. Renommer un Provider ne lui fait jamais perdre son autorisation ni ses données récupérées.",
  providerKind: "Type",
  providerKindHelp:
    "S3 s'autorise via IAM Identity Center. Un service local natif est un point de terminaison HTTP sur 127.0.0.1.",
  projectKindHelp:
    "Lit les projets AWS (Builder ID) auxquels ce navigateur est connecté. Il ne contient aucun jeton. Un navigateur n'en a qu'un au plus, toujours nommé « Projets AWS ». Son enregistrement récupère les données immédiatement.",
  providerEnabled: "Activé",
  providerEnabledHelp:
    "Un Provider désactivé conserve sa définition, mais il n'est jamais récupéré et n'atteint jamais le script.",
  cancel: "Annuler",
  stateDisabled: "Désactivé",
  stateSignedOut: "Non connecté",
  stateNotFetched: "Pas encore récupéré",
  uri: "URI S3 (s3://bucket/key)",
  uriHelp:
    "La configuration exacte, sous la forme s3://<compartiment>/<clé> ou https://<compartiment>.s3.<région>.amazonaws.com/<clé>. L'enregistrement demande l'autorisation pour l'hôte régional du compartiment uniquement.",
  s3Region: "Région du compartiment",
  s3RegionHelp:
    "La région où se trouve le compartiment. Elle reprend au départ le sso_region de la sso-session. Quand l'emplacement S3 est donné sous la forme https://<compartiment>.s3.<région>.amazonaws.com/<clé>, c'est la région de cette URL qui est utilisée.",
  bucketRegionElsewhere: (region: string) =>
    `Le compartiment se trouve dans ${region}. Corrigez la région, puis enregistrez à nouveau.`,
  bucketRegionUnverified:
    "La région du compartiment n'a pas pu être confirmée. Vérifiez le nom du compartiment et la région, puis enregistrez à nouveau.",
  startUrl: "URL de démarrage IAM Identity Center",
  startUrlHelp: "Par exemple https://example.awsapps.com/start",
  oidcRegion: "Région OIDC",
  oidcRegionHelp:
    "Région de l'instance IAM Identity Center, par exemple ap-northeast-1.",
  accountId: "ID de compte AWS (12 chiffres)",
  accountIdHelp: "Le compte qui possède le rôle lisant l'objet.",
  roleName: "Nom du rôle",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Se connecte à ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] de la configuration manuelle. Se connecte à ${startUrl} (${region}). Modifiez-la dans la configuration manuelle.`,
  identityCenterSessionHelp:
    "Choisie parmi les sections [sso-session …] de la configuration manuelle. Les sessions dont l'IAM Identity Center a déjà été ajouté n'apparaissent pas.",
  identityCenterMethod: "Méthode de connexion",
  identityCenterMethodHelp:
    "La session du portail réutilise la session du portail d'accès AWS déjà ouverte dans votre navigateur ; l'extension ne détient aucun jeton. OIDC réutilise aussi la connexion IAM Identity Center du navigateur. Il ne conserve que l'enregistrement client et un jeton d'accès valable une heure, sans jeton d'actualisation. Quand le jeton a expiré, votre action suivante rouvre la fenêtre d'autorisation, qui se ferme d'elle-même tant que cette connexion dure. Quand l'API du portail cesse de fonctionner, vous pouvez passer temporairement à OIDC.",
  identityCenterMethodPortal: "Session du portail (par défaut)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Cette URL de démarrage est de la forme awsapps.com, donc seul OIDC est disponible. Pour utiliser la session du portail, réglez sso_start_url dans la configuration manuelle sur la forme app.aws (https://ssoins-….portal.<région>.app.aws). Vous pouvez vérifier cette URL dans sso_start_url, dans ~/.aws/config ou dans les réglages de la console IAM Identity Center.",
  identityCenterPortalUnavailable:
    "La session du portail fonctionne avec une URL de démarrage de la forme app.aws (https://ssoins-….portal.<région>.app.aws).",
  portalAwaitingSignIn:
    "Le portail d'accès AWS a été ouvert dans une fenêtre séparée. Une fois connecté, la fenêtre se ferme d'elle-même et l'opération reprend.",
  portalSessionRemaining: "Durée restante de la session du portail",
  portalBroken:
    "L'API du portail d'accès AWS a renvoyé une réponse inattendue. Elle a peut-être cessé de fonctionner après une modification côté AWS. Vous pouvez passer temporairement à la méthode OIDC.",
  portalSwitchToOidc: "Passer temporairement à OIDC",
  portalSwitchedToOidc:
    "Passage à la méthode OIDC effectué. Connectez-vous avec « Connecter ». Pour revenir à la session du portail, choisissez à nouveau « Méthode de connexion » dans l'édition des détails.",
  identityCenterNoSession:
    "Il ne reste aucune sso-session à ajouter. Écrivez-en une dans la configuration manuelle et activez-la d'abord.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `Un paramètre plus ancien désigne directement le compte ${accountId} et le rôle ${roleName}. Le choix d'un profil le remplace.`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider(s) mis à jour depuis la configuration manuelle.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) désignent une sso-session que la configuration manuelle n'a plus. Rien n'a été supprimé : rétablissez la session, ou retirez le Provider.`,
  fetchProfile: "Profil sous lequel lire",
  fetchProfileHelp:
    "Le nom d'un [profile …] de la configuration manuelle. Un rôle qui n'est pas un ensemble d'autorisations reste accessible par la chaîne que ce profil décrit déjà. Obligatoire pour lire S3. Un Provider dont le compte et le rôle ont été définis par une version antérieure continue à les utiliser tant que ce champ est vide.",
  roleNameHelp:
    "Nom de l'ensemble d'autorisations IAM Identity Center ; il doit avoir un accès en lecture à l'objet.",
  signedInAs: "Connecté en tant que",
  keyVariables: "Variables de la clé S3",
  keyVariablesHelp:
    "Écrivez-en une dans la clé de l'adresse S3, par exemple users/{sso_user_name}/roles.ini. Chaque récupération la remplit avec la valeur de cette connexion.",
  resolvedKey: "Clé S3 lue",
  resolvedKeyUnavailable:
    "Pas encore remplie. Connectez-vous ou vérifiez les variables de la clé.",
  copyAsIni: "Copier en INI",
  copyAllAsIni: "Tout copier en INI",
  iniCopied:
    "Copié en INI. Collez-le dans la configuration manuelle et activez-la. Rien ne prend effet tant que vous n'appuyez pas sur Connecter ou Importer là-bas.",
  iniCopyFailed: "Impossible d'écrire dans le presse-papiers.",
  iniNothingToCopy: "Rien ici ne peut être écrit en INI.",
  iniPasteCaution:
    "Ce texte est destiné à la configuration manuelle de cette extension. Dans ~/.aws/config, certains outils et SDK, comme AWS Extend Switch Roles et l'AWS SDK for Java, prennent ses sections [sws-…] pour des profils, ou émettent un avertissement, voire échouent, à leur lecture.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider} : seuls les Providers IAM Identity Center peuvent être écrits en INI, il a donc été omis.`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider} : son objet S3 est lu comme un compte et un rôle et non comme un profil, donc sws_s3_profile n'est pas écrit. Ajoutez-le à [sso-session ${session}] avant de coller.`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider} : la méthode de connexion n'est pas écrite ; un Provider ajouté depuis [sso-session ${session}] démarre avec la méthode par défaut.`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider} : un Provider ajouté depuis [sso-session ${session}] lit aussi l'API IAM Identity Center.`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider} : écrit comme [sso-session ${session}], donc un Provider ajouté depuis celui-ci s'appellera ${session}.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}] : ${problem} Son Provider ne lit pas S3 tant que ce n'est pas corrigé.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Il contient une clé sws_s3_ que l'extension ne connaît pas.",
    "url-invalid": "sws_s3_url n'est pas une adresse S3 (s3://bucket/key).",
    "region-invalid":
      "La région S3 n'est pas une Région que l'extension peut lire.",
    "profile-missing": "sws_s3_profile est absent.",
    "profile-unresolved":
      "sws_s3_profile ne désigne aucun profil qui mène à un ensemble d'autorisations.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contient ${token}, qui n'est pas l'une des variables {sso_user_name}, {sso_email} et {sso_attr:<clé>}.`,
  iniS3Declared: (session: string) =>
    `Défini par [sso-session ${session}] dans la configuration manuelle. Modifiez-le là-bas.`,
  pendingState: "En attente de connexion",
  pendingFromManual: (session: string) =>
    `Depuis [sso-session ${session}] dans la configuration manuelle.`,
  pendingHelp:
    "Connecter demande l'accès à son IAM Identity Center et à son bucket S3, puis vous connecte. Rien n'est enregistré ni récupéré avant que vous l'ayez autorisé.",
  settingsImportTitle:
    "Règles de tags et paramètres de la configuration manuelle",
  settingsImportIntro:
    "La configuration manuelle contient des règles de tags ou des paramètres qui diffèrent des vôtres. Rien ne change tant que vous ne les importez pas.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label} : ${before} → ${after}`,
  settingsImportNone: "Non défini",
  settingsImportAction: "Importer",
  settingsImportProblem: (where: string) =>
    `${where} n'est pas importé : l'extension ne connaît pas ce nom ou cette valeur.`,
  sessionRemaining: "Durée restante de la session",
  lastFetch: "Dernière récupération",
  lastFetchNever: "Jamais récupéré.",
  lastFetchOk: (when: string) => `Récupération réussie ${when}.`,
  lastFetchFailed: (when: string, code: string) => `Échec ${when} (${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `Échec ${when} : ${reason} (${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "le serveur a répondu avec un statut d'erreur ; pour S3, vérifiez qu'un objet existe pour ce bucket et cette clé",
    ACCESS_DENIED:
      "l'accès a été refusé ; vérifiez que le rôle peut lire l'objet (s3:GetObject). Sans s3:ListBucket, S3 répond aussi ainsi pour un objet absent",
    CONTENT_TYPE_REJECTED:
      "le Content-Type n'est pas de ceux qui sont lus comme du texte (par exemple text/plain)",
    CONTENT_LENGTH_REJECTED:
      "le corps est trop volumineux, compressé ou n'a pas la longueur annoncée",
    UTF8_REJECTED: "le corps n'est pas du texte UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `Dernière réussite ${when}.`,
  lastFetchLocal:
    "Enregistrée sur ce navigateur uniquement ; elle n'est pas synchronisée.",
  loopback: "URL du service local",
  loopbackHelp: "Par exemple http://127.0.0.1:8765/config",
  optionsTitle: "Paramètres de Session Workspace",
  optionsIntro:
    "Gérez ici le Provider de configuration, la configuration manuelle et le journal de diagnostic. Le pop-up n'affiche que l'état de connexion et les actions.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Configuration manuelle",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurer avec l'IA",
  sectionEffective: "Configuration effective",
  sectionTags: "Étiquettes",
  tagsIntro:
    "Paramètres des étiquettes. Les règles se lisent de haut en bas : parmi les règles qui correspondent aux étiquettes d'un profil, celle placée plus haut dans la liste définit sa couleur et son poids de tri. La couleur et le sws_priority propres à un profil l'emportent sur toutes les règles.",
  tagRulesTitle: "Règles",
  tagRulesEmpty:
    "Aucune règle pour l'instant. Choisissez une étiquette dans la liste ci-dessous, ou saisissez un nom d'étiquette pour en ajouter une.",
  tagRuleListed: "Affichage",
  tagListingNames: {
    always: "Toujours lister",
    search: "Lister seulement lors d'une recherche",
  },
  tagRuleListedSearchHint:
    "Les profils portant cette étiquette restent hors de la liste du pop-up jusqu'à une recherche, ou jusqu'à ce que vous choisissiez l'étiquette dans le pop-up.",
  tagRuleColor: "Couleur",
  tagRuleNoColor: "Aucune couleur",
  tagRulePriority: "Poids de tri (sws_priority)",
  tagRulePriorityHelp: "Laissez vide pour aucun poids.",
  tagRulePriorityInvalid: (limit: number) =>
    `Saisissez un nombre entier de -${limit} à ${limit}.`,
  tagRuleMoveUp: "Monter",
  tagRuleMoveUpFor: (tag: string) => `Monter la règle ${tag}`,
  tagRuleMoveDown: "Descendre",
  tagRuleMoveDownFor: (tag: string) => `Descendre la règle ${tag}`,
  tagRuleDelete: "Supprimer",
  tagRuleDeleteFor: (tag: string) => `Supprimer la règle ${tag}`,
  tagAddLabel: "Nom de l'étiquette",
  tagAddHelp:
    "Lettres minuscules, chiffres, « . », « _ » et « - », jusqu'à 32 caractères. Une nouvelle règle commence par « Toujours lister ».",
  tagAddButton: "Ajouter la règle",
  tagAddInvalid:
    "Un nom d'étiquette se compose de lettres minuscules, de chiffres, de « . », « _ » et « - », jusqu'à 32 caractères.",
  tagAddDuplicate: (tag: string) => `Il existe déjà une règle pour ${tag}.`,
  tagAddFull: (limit: number) =>
    `Il ne peut y avoir que ${limit} règles au maximum.`,
  tagsInConfigTitle: "Étiquettes de la configuration",
  tagsInConfigHelp:
    "Les étiquettes portées par les profils de la configuration effective, avec le nombre de profils qui les portent. Une étiquette sans règle peut encore en recevoir une.",
  tagsInConfigEmpty:
    "Aucune étiquette dans la configuration pour l'instant. Écrivez-les dans le sws_tags d'un profil et elles apparaîtront ici.",
  tagCount: (count: number) =>
    count < 2 ? `${count} profil` : `${count} profils`,
  tagHasRule: "A une règle",
  tagAddRuleFor: (tag: string) => `Ajouter une règle pour ${tag}`,
  optionsMenu: "Sections des paramètres",
  optionsProposalMark: "Proposition en attente",
  sectionAppearance: "Général",
  appearanceTitle: "Affichage",
  appearanceIntro: "Apparence de cette page des paramètres et du pop-up.",
  sectionSession: "Sessions",
  sessionIntro:
    "Comment une session est créée et conservée lors d'un changement de rôle.",
  sectionConsole: "Console AWS",
  stateReportTitle: "Partager l'état de cette extension",
  stateReportIntro:
    "Collez-le lorsque vous signalez un problème. Il contient tel quel vos noms de profils, vos numéros de compte et vos noms de rôle. Il ne contient ni identifiants ni jetons.",
  stateReportCopy: "Copier",
  stateReportRefresh: "Relire",
  stateReportSave: "Enregistrer dans un fichier",
  stateReportSaved: (name: string) =>
    `Enregistré dans vos téléchargements sous ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Enregistré dans vos téléchargements sous ${name}. Le nom est dans le presse-papiers.`,
  stateReportCopied: "Copié.",
  stateReportCopyFailed:
    "Impossible d'écrire dans le presse-papiers. Copiez le contenu à la main depuis la zone ci-dessous.",
  stateReportFailed: "L'état n'a pas pu être lu.",
  themeLabel: "Apparence",
  themeNames: {
    system: "Selon le navigateur",
    light: "Clair",
    dark: "Sombre",
  },
  localeLabel: "Langue",
  localeSystem: "Langue du navigateur",
  lifecycleAutomationLabel: "Automatisation des sessions",
  lifecycleAutomationHelp:
    "Reporter automatiquement la session d'un rôle changé et la renouveler avant son expiration. Si cette option est désactivée, le renouvellement et le report d'une session n'ont lieu que sur demande.",
  detailsSummary: "Détails",
  consoleEnhancementsLabel: "Modifications apportées à la Console AWS",
  consoleEnhancementsHelp:
    "Ce que cette extension modifie dans les pages de la Console AWS elles-mêmes. Chaque modification peut être désactivée séparément.",
  consoleEnhancementNames: {
    headerTint: "Teinter l'en-tête à la couleur du profil",
    quietSignOut: "Se déconnecter sans quitter l'onglet que vous lisez",
    renewalNotice: "Signaler qu'une session a été renouvelée en arrière-plan",
    japaneseMenuFit:
      "Laisser le menu de compte s'adapter à son contenu en japonais (contourne un problème d'AWS)",
    tabGrouping:
      "Regrouper les onglets de la Console dans les groupes d'onglets de Chrome",
    sessionChooserNames:
      "Afficher le nom du profil dans le sélecteur de sessions d'AWS",
    signedOutDialogGuard:
      "Ne pas faire basculer l'onglet vers une autre session quand la boîte de dialogue de session expirée est fermée",
    resumePrompt:
      "Afficher un bouton de reprise sur les pages dont la session a expiré",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Lorsque le profil a une couleur, teinte l'en-tête de la Console avec elle.",
    quietSignOut:
      "AWS termine chaque déconnexion sur son sélecteur de sessions. Activé, cela se passe dans un onglet en arrière-plan et la page que vous lisiez reste en place.",
    renewalNotice:
      "Le renouvellement lui-même est invisible : rien ne change sur la page et l'onglet est déjà sur la nouvelle session.",
    japaneseMenuFit:
      "Avec la Console en japonais, le menu de compte d'AWS déborde de sa propre largeur, et les boutons sur son bord sont inaccessibles sans le faire défiler. Activé, cet élément s'élargit à la largeur de son contenu.",
    tabGrouping:
      "Quand plusieurs sessions sont ouvertes, la barre d'onglets n'indique pas quel onglet correspond à quel compte. Cette option les regroupe par compte, nommés par `aws_account_name` ou, à défaut, par l'alias de compte d'AWS. Un compte sans l'un ni l'autre n'est pas regroupé. Désactivé par défaut.",
    sessionChooserNames:
      "Le sélecteur d'AWS liste les sessions par numéro de compte, par groupes de quatre, puis par rôle. Le nom sous lequel vous les gardez est celui du profil : il est ajouté en haut de chaque carte. Rien de ce qu'AWS y a mis n'est modifié.",
    signedOutDialogGuard:
      "Quand une session expire, AWS affiche une boîte de dialogue ; la fermer en cliquant à l'extérieur ou avec Échap fait basculer l'onglet vers une autre session active sans rien demander. Activé, ces fermetures ne font rien. Le bouton de connexion de la boîte de dialogue recharge la page à la place, et c'est le sélecteur de sessions d'AWS qui décide.",
    resumePrompt:
      "Affiche un bouton de reprise sur une page dont la session a expiré. Désactivé, l'expiration est tout de même enregistrée, de sorte que le pop-up de l'extension peut toujours reprendre la session.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Être invisible est la raison d'en parler : en silence, vous apprendriez que les Consoles AWS n'expirent jamais, et vous le découvririez autrement sur le premier navigateur sans cette extension.",
    japaneseMenuFit:
      "Désactivée par défaut, car ce qu'elle corrige fait partie du balisage d'AWS lui-même — tout le reste de cette liste ne touche que ce que cette extension a ajouté à la page. Le débordement a été mesuré sans aucune extension installée. Elle ne fixe aucune taille, elle relâche seulement une contrainte : le jour où AWS corrigera la mise en page, cette option ne gênera plus au lieu de se battre avec elle.",
    tabGrouping:
      "Désactivée par défaut, car elle agit sur le navigateur plutôt que sur une page. La barre d'onglets appartient à la personne qui la lit, elle l'a organisée elle-même et elle est partagée avec tous les autres onglets ouverts ; la réorganiser pour quelqu'un qui ne l'a pas demandé est une liberté plus grande que tout le reste ici. Le nom est toujours décidé par compte, ce qui empêche le nombre de groupes de dépasser le nombre de comptes ouverts. Quand deux profils d'un même compte ne s'accordent pas sur le nom, aucun n'est retenu et le compte n'est pas regroupé. Un onglet placé dans un groupe créé par la personne reste où il est. Un onglet dans un groupe nommé par cette fonctionnalité est reclassé quand sa session passe à un autre compte — s'il restait à moitié classé, la barre d'onglets commencerait à dire quelque chose de faux sur lui. Un onglet déplacé vers une autre fenêtre est remis en place, car Chrome l'a retiré de son groupe en chemin.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Basculer depuis une session ouverte dans le même compte",
  sameAccountSwitchingHelp:
    "Quand le source_profile déclaré n'est pas ouvert et qu'exactement une session ouverte se trouve déjà dans le compte de la cible, le changement est envoyé depuis celle-là. Ainsi, passer de ReadOnly à Admin dans un même compte fonctionne comme on s'y attend.",
  sameAccountSwitchingDetail:
    "~/.aws/config indique qu'un role_arn est atteint depuis son source_profile, et par défaut c'est de là que le changement est envoyé. Cela n'accorde rien : la requête est celle que ferait la page de changement de rôle de la Console elle-même, et c'est la même politique de confiance qui décide. Seule la session qui envoie la requête change.",
  sameAccountEntryLegend: "Choisir un rôle du compte déjà affiché à l'écran",
  sameAccountEntryHelp:
    "Ce qui se passe quand le rôle choisi appartient au même compte que l'onglet devant vous. Choisir un autre compte ajoute toujours une session, comme auparavant.",
  sameAccountEntryNames: {
    ask: "Demander à chaque fois",
    add: "Ajouter une session (comme auparavant)",
    replace: "Remplacer la session",
  },
  sameAccountEntryHelps: {
    ask: "Choisissez entre ajouter et remplacer au moment où cela compte. Valeur par défaut.",
    add: "Ce que fait prism de lui-même. Chaque rôle reçoit son propre emplacement : le nom d'hôte change et vous gardez une session de plus.",
    replace:
      "Ferme la session que vous regardez, bascule, et transfère la page ouverte vers l'hôte de la nouvelle session. Le chemin est conservé et le nombre de sessions n'augmente pas.",
  },
  sameAccountEntryDetail: {
    ask: "Remplacer ferme une session, ce qui ne devrait jamais se faire sans prévenir — et, si elle était désactivée, personne ne la trouverait jamais.",
    replace:
      "Le changement reste fait depuis la base, si bien qu'aucun rôle n'a à faire confiance à un autre — ce qui rend la chose gérable quand il y a des centaines de comptes.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} jour` : `${days} jours`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
