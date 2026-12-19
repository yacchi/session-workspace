import type { ProvidersCopy } from "../en/providers";

export const providersCopyFr: ProvidersCopy = {
  select: "Provider concerné",
  selectHelp:
    "Le Provider sur lequel agissent Connecter, Récupérer et Déconnecter.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Service local",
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
      "Lit les comptes et les rôles qui vous sont attribués dans cet IAM Identity Center. Cette source n'a aucun paramètre.",
    s3: "Lit un objet de configuration depuis S3. Saisissez son URL S3 ci-dessous.",
  },
  authStateNames: {
    connected: "Connecté",
    unreachable: "AWS injoignable",
    expired: "Expiré",
    "not-connected": "Non connecté",
  },
  providersIntro:
    "Les Providers récupèrent la configuration destinée au script. Chaque Provider activé est transmis au script comme une source. Le fichier de configuration n'est pas un Provider et a sa propre entrée dans le menu.",
  providersEmpty: "Aucun Provider configuré pour l'instant.",
  providersUnreadable:
    "La liste des Providers n'a pas pu être lue. Rien n'a été supprimé.",
  providersNone: "Aucun Provider n'est configuré.",
  providerAdd: "Ajouter un Provider",
  providerRemove: "Retirer",
  providerRemoveTitle: "Retirer le Provider",
  providerRemoveConfirm: (name: string) =>
    `Retirer le Provider « ${name} » ? Sa connexion et ses données récupérées sont aussi retirées.`,
  providerRemoveSession: (session: string) =>
    `La section [sso-session ${session}] du fichier de configuration est aussi supprimée.`,
  rowDetails: "Détails",
  rowEnable: "Activer",
  rowRunning: "En cours",
  rowSignIn: "Se connecter",
  listStatusScope: "Liste des Providers :",
  refreshAll: "Tout actualiser",
  refreshAllHelp:
    "Récupère les données de chaque Provider activé et relance le script. Chaque ligne affiche son propre résultat.",
  refreshRunning: "Actualisation en cours…",
  refreshSkipped: "Ignoré : désactivé.",
  refreshNone: "Aucun Provider n'est activé. Activez-en d'abord un.",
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
      parts.push(`${result.failed} en échec. Chaque ligne indique pourquoi.`);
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
    "Vous avez des modifications non enregistrées. Les abandonner et revenir aux détails ?",
  discardKeep: "Continuer la modification",
  discardConfirm: "Abandonner les modifications",
  providerTooLarge:
    "La liste des Providers est trop volumineuse pour être synchronisée. Raccourcissez les noms, les clés S3 ou les URL de démarrage, ou retirez un Provider.",
  columnName: "Nom",
  columnKind: "Type",
  columnTarget: "Cible",
  portal: "Portail",
  columnAuth: "Autorisation",
  columnSources: "Sources de données",
  providerSources: "Sources de données",
  providerSourcesHelp:
    "Ce qui est récupéré par cette connexion. Si vous choisissez les deux, le script reçoit deux sources de ce Provider.",
  providerSourcesRequired:
    "Choisissez au moins une source de données. Sans source, ce Provider ne récupère rien.",
  providerSourcesNone: "Aucune",
  providerTags: "Étiquettes",
  editorAddTitle: "Ajouter un Provider",
  detailsTitle: "Détails du Provider",
  detailsSettingsTitle: "Paramètres",
  providerName: "Nom",
  providerNameHelp:
    "Le nom affiché dans la liste. Le renommer conserve la connexion et les données récupérées.",
  providerNameFromSession:
    "Le nom de la sso-session dans le fichier de configuration. Pour le renommer, modifiez le fichier de configuration.",
  saveAndConnect: "Enregistrer et connecter",
  s3ListAfterConnect:
    "Une fois connecté, vous pouvez choisir le compte et l'ensemble d'autorisations dans une liste.",
  providerKind: "Type",
  providerKindHelp:
    "S3 se connecte via IAM Identity Center. Un service local est un point de terminaison HTTP sur 127.0.0.1.",
  projectKindHelp:
    "Lit les projets AWS (Builder ID) auxquels ce navigateur est connecté. Aucun jeton n'est stocké. Un navigateur ne peut en avoir qu'un, et il s'appelle toujours « Projets AWS ». Il récupère les données une fois à l'enregistrement.",
  providerEnabled: "Activé",
  providerEnabledHelp:
    "Un Provider désactivé conserve ses paramètres, mais il n'est pas récupéré et n'est pas transmis au script.",
  cancel: "Annuler",
  stateDisabled: "Désactivé",
  stateSignedOut: "Non connecté",
  stateNotFetched: "Pas encore récupéré",
  uri: "URL S3 (s3://bucket/key)",
  uriHelp:
    "L'objet de configuration, sous la forme s3://<compartiment>/<clé> ou https://<compartiment>.s3.<région>.amazonaws.com/<clé>. L'enregistrement demande l'accès à l'hôte régional de ce compartiment uniquement.",
  s3Region: "Région du compartiment",
  s3RegionHelp:
    "La région où se trouve le compartiment. Par défaut, le sso_region de la sso-session. Avec une URL https://<compartiment>.s3.<région>.amazonaws.com/<clé>, c'est la région de l'URL qui est utilisée.",
  s3RegionDefaultChoice: (region: string) => `Par défaut (${region})`,
  s3RegionOther: "Saisir une région",
  s3RegionTyped: "Région",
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
  roleName: "Ensemble d'autorisations",
  accountChoice: "Compte AWS",
  accountChoicePlaceholder: "Choisir un compte",
  accountChoiceOther: "Saisir un ID de compte",
  roleChoice: "Ensembles d'autorisations attribués",
  roleChoicePlaceholder: "Choisir pour remplir le champ ci-dessous",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Se connecte à ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] du fichier de configuration. Se connecte à ${startUrl} (${region}). Modifiez-la là-bas.`,
  identityCenterSessionHelp:
    "Choisissez parmi les sections [sso-session …] du fichier de configuration. Les sessions dont l'IAM Identity Center a déjà été ajouté n'apparaissent pas.",
  identityCenterMethod: "Méthode de connexion",
  identityCenterMethodHelp:
    "La session du portail utilise la connexion de votre navigateur au portail d'accès AWS ; l'extension ne stocke aucun jeton. OIDC utilise aussi la connexion de votre navigateur à IAM Identity Center et ne stocke que l'enregistrement client et un jeton d'accès valable une heure, sans jeton d'actualisation. Une fois le jeton expiré, votre action suivante rouvre la fenêtre d'approbation, qui se ferme d'elle-même tant que vous êtes toujours connecté. Si l'API du portail cesse de fonctionner, vous pouvez passer temporairement à OIDC.",
  identityCenterMethodPortal: "Session du portail (par défaut)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Cette URL de démarrage est de la forme awsapps.com, donc seul OIDC est disponible. Pour utiliser la session du portail, remplacez sso_start_url dans le fichier de configuration par la forme app.aws (https://ssoins-….portal.<région>.app.aws). Cette URL figure dans sso_start_url de ~/.aws/config ou dans les paramètres de la console IAM Identity Center.",
  identityCenterPortalUnavailable:
    "La session du portail nécessite une URL de démarrage de la forme app.aws (https://ssoins-….portal.<région>.app.aws).",
  portalAwaitingSignIn:
    "Le portail d'accès AWS s'est ouvert dans une nouvelle fenêtre. Une fois que vous êtes connecté, la fenêtre se ferme et l'opération reprend.",
  portalSessionRemaining: "Durée restante de la session du portail",
  portalBroken:
    "L'API du portail d'accès AWS a renvoyé une réponse inattendue. AWS l'a peut-être modifiée. Vous pouvez passer temporairement à OIDC.",
  portalSwitchToOidc: "Passer temporairement à OIDC",
  portalSwitchedToOidc:
    "Passage à OIDC effectué. Connectez-vous avec « Connecter ». Pour revenir à la session du portail, modifiez « Méthode de connexion » dans « Modifier les paramètres ».",
  identityCenterNoSession:
    "Il ne reste aucune sso-session à ajouter. Ajoutez d'abord une section [sso-session …] au fichier de configuration et activez-le.",
  portalTabNotice: (startUrl: string) =>
    `Vous pouvez ajouter le portail IAM Identity Center ouvert dans un onglet (${startUrl}).`,
  portalTabAdd: "Ajouter",
  portalTabDismiss: "Ne pas ajouter",
  portalTabStop: "Ne plus afficher",
  detectOpenPortalsLabel: "Détecter les portails IAM Identity Center ouverts",
  detectOpenPortalsHelp:
    "Quand un onglet affiche un portail IAM Identity Center qui n'est pas encore configuré, proposer de l'ajouter ici, sur l'icône de la barre d'outils et dans la fenêtre contextuelle.",
  providerCacheMaxAgeLabel: "Minutes avant de récupérer à nouveau la liste",
  providerCacheManual: "Manuel uniquement",
  providerCacheMaxAgeHelp:
    "À l'ouverture de la fenêtre contextuelle ou de la page d'options, un Provider récupéré il y a plus longtemps que ce délai est récupéré à nouveau. Juste après une connexion ou une liaison, et lors d'une actualisation manuelle, la récupération a toujours lieu.",
  portalTabDialogTitle: "Ajouter le portail",
  portalTabDialogMessage: (startUrl: string) =>
    `Ajoute au fichier de configuration une section [sso-session …] avec sso_start_url = ${startUrl}, puis passe à l'ajout du Provider.`,
  portalTabSessionName: "Nom de la sso-session",
  portalTabAddFailed: (name: string) =>
    `Impossible d'ajouter [sso-session ${name}] au fichier de configuration.`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider(s) mis à jour depuis le fichier de configuration.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) utilisent une sso-session qui n'est plus dans le fichier de configuration. Rien n'a été supprimé. Rajoutez la session ou retirez le Provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} Provider(s) n'ont plus de [sso-session] dans le fichier de configuration. Ils sont conservés, et l'enregistrement d'un Provider la rajoute.`,
  roleNameHelp:
    "Nom de l'ensemble d'autorisations IAM Identity Center qui lit l'objet. Il peut contenir *, et vous pouvez en lister plusieurs séparés par des virgules. Le premier motif qui correspond à exactement un ensemble d'autorisations attribué est utilisé.",
  signedInAs: "Connecté en tant que",
  keyVariables: "Variables de la clé S3",
  keyVariablesHelp:
    "Utilisables dans la clé de l'URL S3, par exemple users/{sso_user_name}/roles.ini. Chaque récupération les remplace par les valeurs de l'utilisateur connecté.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}] : ${problem} Son Provider ne lit pas S3 tant que ce n'est pas corrigé.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Il contient une clé sws_s3_ que l'extension ne connaît pas.",
    "url-invalid": "sws_s3_url n'est pas une URL S3 (s3://bucket/key).",
    "region-invalid":
      "La région S3 n'est pas une région depuis laquelle l'extension peut lire.",
    "profile-retired":
      "sws_s3_profile n'est plus lu. Utilisez sws_s3_account_id et sws_s3_role_name à la place.",
    "pattern-incomplete":
      "sws_s3_account_id et sws_s3_role_name doivent être définis ensemble.",
    "pattern-invalid":
      "sws_s3_account_id n'est pas un ID de compte à 12 chiffres, ou sws_s3_role_name n'est pas une liste séparée par des virgules d'au plus 8 noms de jeux d'autorisations pouvant contenir *.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (correspond à ${pattern})`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `Aucun jeu d'autorisations attribué ne correspond à ${patterns}. Attribués : ${candidates}. L'objet S3 n'est pas récupéré.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} correspond à plusieurs jeux d'autorisations : ${candidates}. L'objet S3 n'est pas récupéré.`,
  fetchNoneAssigned: "aucun",
  fetchNotSet:
    "Non défini. Modifiez le fournisseur et définissez le compte et l'ensemble d'autorisations. L'objet S3 n'est pas récupéré d'ici là.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contient ${token}, qui n'est pas l'une des variables {sso_user_name}, {sso_email} et {sso_attr:<clé>}.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}] : ${problem} sws_sources n'est pas utilisé tant que ce n'est pas corrigé.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources est vide.",
    "sources-s3-without-url":
      "sws_sources contient s3, mais sws_s3_url est absent.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources contient ${token}, qui n'est ni identity-center ni s3.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}] : sws_tags contient ${token}, qui n'est pas une étiquette (lettres minuscules, chiffres, « . », « _ » et « - », jusqu'à 32 caractères). Il est ignoré.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}] : sws_tags contient plus de ${max} étiquettes. Les autres sont ignorées.`,
  iniS3Declared: (session: string) =>
    `Défini par [sso-session ${session}] dans le fichier de configuration. Modifiez-le là-bas.`,
  iniWriteBack: (session: string) =>
    `Lié à [sso-session ${session}] dans le fichier de configuration. L'enregistrement la met aussi à jour là-bas.`,
  iniWriteBackRefused: (session: string) =>
    `Cette modification ne peut pas être écrite dans [sso-session ${session}] du fichier de configuration, donc rien n'a été enregistré.`,
  iniWriteBackFailed: (session: string) =>
    `La modification a été enregistrée, mais impossible de mettre à jour [sso-session ${session}] dans le fichier de configuration.`,
  iniSessionNameTaken: (name: string) =>
    `Le fichier de configuration contient déjà [sso-session ${name}]. Choisissez un autre nom.`,
  iniSessionNameUnusable:
    "Ce nom ne peut pas être utilisé pour une [sso-session] dans le fichier de configuration. N'utilisez pas ], # ni ;.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `Le fichier de configuration contient [sso-session ${session}] pour un autre IAM Identity Center, il n'est donc pas lié à ce Provider.`,
  iniNoticeNameDiffers: (session: string) =>
    `[sso-session ${session}] dans le fichier de configuration concerne cet IAM Identity Center, mais elle n'est pas utilisée car son nom est différent.`,
  pendingState: "En attente de connexion",
  pendingFromManual: (session: string) =>
    `Depuis [sso-session ${session}] dans le fichier de configuration.`,
  pendingHelp:
    "Connecter demande l'accès à son IAM Identity Center et à son compartiment S3, puis vous connecte. Rien n'est enregistré ni récupéré tant que vous n'avez pas donné votre accord.",
  pendingHelpIdentityCenter:
    "Connecter demande l'accès à son IAM Identity Center, puis vous connecte. Rien n'est enregistré ni récupéré tant que vous n'avez pas donné votre accord.",
  iniSettingsWriteBackRefused: (section: string) =>
    `Cette modification ne peut pas être écrite dans [${section}] du fichier de configuration, donc rien n'a été enregistré.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `La modification a été enregistrée, mais impossible de mettre à jour [${section}] dans le fichier de configuration.`,
  iniSettingsUpdated: (count: number) =>
    `${count} règle(s) de tags ou paramètre(s) mis à jour depuis le fichier de configuration.`,
  iniTagRulesFull: (count: number, max: number) =>
    `${count} règle(s) de tags du fichier de configuration n'ont pas été ajoutées, car il y a déjà ${max} règles.`,
  iniSettingsProblem: (where: string) =>
    `${where} du fichier de configuration n'est pas utilisé, car ce nom ou cette valeur n'est pas reconnu.`,
  configFileFilled: (count: number) =>
    `${count} Provider(s), règle(s) de tags ou paramètre(s) ajoutés au fichier de configuration.`,
  configFileSyncedMark: "Synchronisé",
  configFilePasteKept: (count: number) =>
    `${count} section(s) synchronisée(s) conservée(s) à la fin.`,
  configFilePasteUndo: "Annuler",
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
      "l'accès a été refusé ; vérifiez que le rôle dispose de l'autorisation s3:GetObject. Sans s3:ListBucket, S3 répond aussi ainsi pour un objet absent",
    CONTENT_TYPE_REJECTED:
      "le Content-Type n'est pas de ceux qui sont lus comme du texte (par exemple text/plain)",
    CONTENT_LENGTH_REJECTED:
      "le corps est trop volumineux, compressé, ou sa taille ne correspond pas à Content-Length",
    UTF8_REJECTED: "le corps n'est pas du texte UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `Dernière réussite ${when}.`,
  lastFetchLocal:
    "Enregistrée dans ce navigateur uniquement. Non synchronisée.",
  loopback: "URL du service local",
  loopbackHelp: "Par exemple http://127.0.0.1:8765/config",
  optionsTitle: "Paramètres de Session Workspace",
  optionsIntro:
    "Gérez ici les Providers, le fichier de configuration et le journal de diagnostic. Le pop-up n'affiche que l'état de connexion et les actions.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Fichier de configuration",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurer avec l'IA",
  sectionEffective: "Configuration effective",
  sectionTags: "Étiquettes",
  tagsIntro:
    "Les règles s'appliquent de haut en bas. Parmi les règles qui correspondent aux étiquettes d'un profil, la plus haute définit sa couleur et son poids de tri. Les valeurs color et sws_priority propres à un profil l'emportent sur toutes les règles ; pour les couleurs, le paramètre ci-dessous peut faire passer les règles en premier.",
  tagPreferColorLabel:
    "Laisser la couleur des étiquettes l'emporter sur la valeur color d'un profil",
  tagPreferColorHelp:
    "Si cette option est activée, un profil qui correspond à une règle avec une couleur prend la couleur de la règle, même s'il a sa propre valeur color. À utiliser lorsque chaque profil a une valeur color, comme les configurations reprises d'AESR. Les poids de tri ne changent pas.",
  tagsDetail:
    "Les profils portant une étiquette réglée sur « Lister seulement lors d'une recherche » restent hors de la liste du pop-up jusqu'à une recherche, ou jusqu'à ce que vous choisissiez l'étiquette dans le pop-up. Les couleurs s'affichent dans la liste du pop-up et dans l'en-tête de la Console AWS. Les poids de tri ne s'appliquent que lorsque l'ordre du pop-up est « Par sws_priority ».",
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
  tagRuleColorCode: "Code couleur",
  tagRuleColorInvalid: "Saisissez un code couleur comme #1a73e8.",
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
    "Les étiquettes portées par les profils de la configuration effective, avec le nombre de profils qui les portent. Vous pouvez ajouter une règle pour n'importe quelle étiquette.",
  tagsInConfigEmpty:
    "Aucune étiquette dans la configuration pour l'instant. Écrivez-les dans le sws_tags d'un profil et elles apparaîtront ici.",
  tagCount: (count: number) =>
    count < 2 ? `${count} profil` : `${count} profils`,
  tagHasRule: "A une règle",
  tagAddRuleFor: (tag: string) => `Ajouter une règle pour ${tag}`,
  optionsMenu: "Sections des paramètres",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Proposition en attente",
  sectionAppearance: "Général",
  appearanceTitle: "Affichage",
  appearanceIntro: "Apparence de cette page des paramètres et du pop-up.",
  sectionSession: "Sessions",
  sessionIntro:
    "Comment les sessions sont créées et conservées lorsque vous changez de rôle.",
  sectionConsole: "Console AWS",
  stateReportTitle: "Partager l'état de cette extension",
  stateReportIntro:
    "Collez-le lorsque vous signalez un problème. Il contient tels quels les noms de profils, les ID de compte et les noms de rôle. Il ne contient ni identifiants ni jetons.",
  stateReportCopy: "Copier",
  stateReportRefresh: "Actualiser",
  stateReportSave: "Enregistrer dans un fichier",
  stateReportSaved: (name: string) =>
    `Enregistré dans vos téléchargements sous ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Enregistré dans vos téléchargements sous ${name}. Le nom est dans le presse-papiers.`,
  stateReportCopied: "Copié.",
  stateReportCopyFailed:
    "Impossible d'écrire dans le presse-papiers. Copiez le texte de la zone ci-dessous.",
  stateReportFailed: "Impossible de lire l'état.",
  themeLabel: "Apparence",
  themeNames: {
    system: "Comme le navigateur",
    light: "Clair",
    dark: "Sombre",
  },
  localeLabel: "Langue",
  localeSystem: "Langue du navigateur",
  lifecycleAutomationLabel: "Automatisation des sessions",
  lifecycleAutomationHelp:
    "Poursuit automatiquement la session d'un rôle changé et la renouvelle avant son expiration. Si cette option est désactivée, les sessions ne sont renouvelées et poursuivies que lorsque vous le demandez.",
  detailsSummary: "Détails",
  helpButtonLabel: (name: string) => `À propos de « ${name} »`,
  featureHelp: {
    sameAccountRole:
      "Si vous choisissez dans le pop-up un autre rôle du même compte, on vous demande s'il faut l'ouvrir à côté de la session actuelle ou fermer la session actuelle et y aller. Ouvertes côte à côte, les deux sessions restent ouvertes.",
    resume:
      "Quand une session expire, la page affiche un bouton pour reprendre le rôle. Rien ne se passe tant que vous n'appuyez pas dessus. Il reprend le rôle et rouvre la même page.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Basculer vers un rôle d'un autre compte ouvre une nouvelle session : la production et le développement peuvent donc rester ouverts en même temps. L'en-tête de la Console AWS affiche la couleur de chaque profil. Tant que « ${tabGroupingName} » est activé, les onglets de chaque compte restent dans un groupe à part.`,
    tagFilter:
      "Les étiquettes qui ont une règle apparaissent en bas de la colonne de gauche du pop-up. Appuyez sur des étiquettes pour ne lister que les profils qui les portent toutes, et appuyez de nouveau sur l'une d'elles pour la retirer. La sélection est conservée sur cet appareil.",
  },
  consoleEnhancementsLabel: "Modifications apportées à la Console AWS",
  consoleEnhancementsHelp:
    "Modifications que cette extension apporte aux pages de la Console AWS. Vous pouvez désactiver chacune d'elles.",
  consoleEnhancementNames: {
    headerTint: "Colorer l'en-tête avec la couleur du profil",
    quietSignOut: "Garder l'onglet actuel lors de la déconnexion",
    renewalNotice:
      "Afficher un avis quand une session est renouvelée en arrière-plan",
    japaneseMenuFit: "Ajuster le menu de compte en japonais",
    tabGrouping: "Regrouper les onglets de la Console par compte",
    sessionChooserNames:
      "Afficher les noms de profil dans le sélecteur de sessions d'AWS",
    signedOutDialogGuard:
      "Ne pas passer à une autre session quand la boîte de dialogue de session expirée est fermée",
    resumePrompt: "Afficher un bouton de reprise sur les pages expirées",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Si le profil vers lequel vous basculez a une couleur, l'en-tête de la Console l'utilise.",
    quietSignOut:
      "AWS ouvre son sélecteur de sessions après chaque déconnexion. Si cette option est activée, cela se passe dans un onglet en arrière-plan et la page où vous êtes reste ouverte.",
    renewalNotice:
      "Le renouvellement d'une session ne change rien sur la page. Si cette option est activée, la page affiche un avis indiquant que la session a été renouvelée.",
    japaneseMenuFit:
      "En japonais, le menu de compte d'AWS est plus large que son cadre, si bien que les boutons sur son bord ne sont accessibles qu'en le faisant défiler. Si cette option est activée, le menu s'élargit pour tenir.",
    tabGrouping:
      "Regroupe les onglets de la Console par compte, nommés d'après aws_account_name ou, à défaut, l'alias du compte AWS. Un compte sans l'un ni l'autre n'est pas regroupé.",
    sessionChooserNames:
      "Le sélecteur de sessions d'AWS liste les sessions par ID de compte et par rôle. Cette option ajoute le nom du profil en haut de chaque carte, sans rien changer d'autre.",
    signedOutDialogGuard:
      "Quand une session expire, AWS affiche une boîte de dialogue. Cliquer à l'extérieur ou appuyer sur Échap fait passer l'onglet vers une autre session ouverte, sans rien demander. Si cette option est activée, cela ne fait rien. Le bouton de connexion de la boîte de dialogue recharge la même page.",
    resumePrompt:
      "Affiche un bouton « Reprendre ce rôle » sur une page dont la session a expiré. Si cette option est désactivée, vous pouvez toujours reprendre depuis le pop-up.",
  },
  consoleEnhancementDetail: {
    renewalNotice: "Cet avis vous rappelle que les sessions expirent.",
    tabGrouping:
      "Les onglets dans les groupes que vous avez créés vous-même ne sont pas déplacés.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Basculer depuis une session ouverte dans le même compte",
  sameAccountSwitchingHelp:
    "Si la session source_profile n'est pas ouverte, mais qu'exactement une session du même compte l'est, le changement se fait depuis celle-ci.",
  sameAccountSwitchingDetail:
    "Dans ~/.aws/config, un role_arn est atteint depuis son source_profile, et par défaut le changement se fait depuis celui-ci. Ce réglage n'accorde aucune autorisation supplémentaire : la requête est la même que celle de la page Changer de rôle de la Console, et c'est toujours la politique d'approbation du rôle qui décide. Seule la session qui envoie la requête change.",
  sameAccountEntryLegend: "Quand vous choisissez un autre rôle du même compte",
  sameAccountEntryHelp:
    "Ce qui se passe quand vous choisissez un rôle du même compte que l'onglet actuel. Choisir un rôle d'un autre compte ajoute toujours une session, comme auparavant.",
  sameAccountEntryNames: {
    ask: "Demander à chaque fois",
    add: "Ajouter une session (comme auparavant)",
    replace: "Remplacer la session",
  },
  sameAccountEntryHelps: {
    ask: "Choisissez entre ajouter et remplacer à chaque fois. C'est la valeur par défaut.",
    add: "Le comportement par défaut d'AWS. Chaque rôle s'ouvre dans sa propre session, et vous avez une session de plus.",
    replace:
      "Ferme la session actuelle, change de rôle et ouvre la même page dans la nouvelle session. Le nombre de sessions ne change pas.",
  },
  sameAccountEntryDetail: {
    ask: "Remplacer ferme une session : cela ne doit pas se faire sans demander.",
    replace:
      "Le changement part toujours de la session source, donc les rôles n'ont pas besoin de se faire confiance.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} jour` : `${days} jours`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
