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
  authStateNames: {
    connected: "Connecté",
    unreachable: "AWS injoignable",
    expired: "Expiré",
    "not-connected": "Non connecté",
  },
  providersIntro:
    "Les Providers depuis lesquels la configuration est récupérée.",
  providersHelp:
    "Chaque Provider activé est transmis au script comme une source.",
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
  providerListFull: (limit: number) =>
    `Il ne peut pas y avoir plus de ${limit} Providers. Retirez d'abord un Provider.`,
  columnName: "Nom",
  columnKind: "Type",
  columnTarget: "Cible",
  portal: "Portail",
  columnAuth: "Autorisation",
  columnSources: "Sources de données",
  providerSources: "Sources de données",
  providerSourcesHelp:
    "Choisissez ce qui est lu ; chaque choix est transmis au script comme une source.",
  providerSourcesRequired:
    "Choisissez au moins une source de données. Sans source, ce Provider ne récupère rien.",
  providerSourcesNone: "Aucune",
  providerTags: "Étiquettes",
  editorAddTitle: "Ajouter un Provider",
  detailsTitle: "Détails du Provider",
  detailsSettingsTitle: "Paramètres",
  providerName: "Nom",
  providerNameHelp: "Le nom affiché dans la liste.",
  providerNameFromSession:
    "Le nom de la [sso-session]. Modifiez-le dans le fichier de configuration.",
  saveAndConnect: "Enregistrer et connecter",
  s3ListAfterConnect:
    "Une fois connecté, vous pouvez choisir le compte et l'ensemble d'autorisations dans une liste.",
  providerKind: "Type",
  projectKindHelp:
    "Lit les projets AWS (Builder ID) auxquels ce navigateur est connecté.",
  providerEnabled: "Activé",
  providerEnabledHelp:
    "Tant que c'est désactivé, rien n'est récupéré ni transmis au script.",
  cancel: "Annuler",
  stateDisabled: "Désactivé",
  stateSignedOut: "Non connecté",
  stateNotFetched: "Pas encore récupéré",
  uri: "URL S3 (s3://bucket/key)",
  uriHelp:
    "Saisissez s3://<bucket>/<clé> (https://<bucket>.s3.<région>.amazonaws.com/<clé> fonctionne aussi).",
  s3Region: "Région du compartiment",
  s3RegionHelp: "La région du compartiment. Par défaut, sso_region.",
  s3RegionDefaultChoice: (region: string) => `Par défaut (${region})`,
  s3RegionOther: "Saisir une région",
  s3RegionTyped: "Région",
  bucketRegionElsewhere: (region: string) =>
    `Le compartiment se trouve dans ${region}. Corrigez la région, puis enregistrez à nouveau.`,
  bucketRegionUnverified:
    "La région du compartiment n'a pas pu être confirmée. Vérifiez le nom du compartiment et la région, puis enregistrez à nouveau.",
  startUrl: "URL de démarrage IAM Identity Center",
  oidcRegion: "Région OIDC",
  accountId: "ID de compte AWS (12 chiffres)",
  accountIdHelp: "Le compte qui possède le rôle lisant l'objet.",
  roleNameNote: "L'ensemble d'autorisations qui lit l'objet.",
  roleName: "Ensemble d'autorisations",
  accountChoice: "Compte AWS",
  accountChoicePlaceholder: "Choisir un compte",
  accountChoiceOther: "Saisir un ID de compte",
  s3UrlPerRole: "Une URL S3 par ensemble d'autorisations",
  s3UrlPerRoleNote:
    "La première ligne qui correspond à un ensemble d'autorisations attribué est utilisée.",
  s3UrlRowAdd: "Ajouter un ensemble d'autorisations",
  s3UrlsDiffer:
    "Toutes les URL S3 doivent utiliser le même compartiment et la même région.",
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
    "Choisissez la [sso-session] du fichier de configuration pour un IAM Identity Center pas encore ajouté.",
  identityCenterMethod: "Méthode de connexion",
  identityCenterMethodHelp:
    "La session du portail est utilisée par défaut ; OIDC sert quand l'API du portail ne fonctionne pas.",
  identityCenterMethodPortal: "Session du portail (par défaut)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Seul OIDC fonctionne avec cette URL de démarrage. Pour la session du portail, mettez sso_start_url sous la forme app.aws.",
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
    "Propose d'ajouter un portail IAM Identity Center ouvert dans un onglet mais pas encore configuré.",
  providerCacheMaxAgeLabel: "Minutes avant de récupérer à nouveau la liste",
  providerCacheManual: "Manuel uniquement",
  providerCacheMaxAgeHelp:
    "À l'ouverture du pop-up ou de cette page, un Provider récupéré il y a plus longtemps que cela est récupéré de nouveau.",
  portalTabDialogTitle: "Ajouter le portail",
  portalTabDialogMessage: (startUrl: string) =>
    `Ajouter ce portail IAM Identity Center comme Provider et s'y connecter ? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `${updated} Provider(s) mis à jour depuis le fichier de configuration.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) utilisent une sso-session qui n'est plus dans le fichier de configuration. Rien n'a été supprimé. Rajoutez la session ou retirez le Provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} Provider(s) n'ont plus de [sso-session] dans le fichier de configuration. Ils sont conservés, et l'enregistrement d'un Provider la rajoute.`,
  roleNameHelp:
    "Il peut contenir *, et vous pouvez en indiquer plusieurs séparés par des virgules.",
  signedInAs: "Connecté en tant que",
  keyVariables: "Variables de la clé S3",
  keyVariablesHelp:
    "Utilisables dans la clé S3, par exemple users/{sso_user_name}/roles.ini.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}] : ${problem} Son Provider ne lit pas S3 tant que ce n'est pas corrigé.`,
  iniS3ProblemNames: {
    "key-unknown":
      "Il contient une clé sws_s3_ que l'extension ne connaît pas.",
    "url-invalid": "sws_s3_url n'est pas une URL S3 (s3://bucket/key).",
    "url-count-differs":
      "sws_s3_url doit contenir une seule URL, ou une pour chaque ensemble d'autorisations de sws_s3_role_name.",
    "urls-differ":
      "Les URL de sws_s3_url doivent utiliser le même compartiment et la même région.",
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
  pendingHelp: "Connecter demande l'accès, puis vous connecte.",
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
  loopback: "URL du service local",
  loopbackHelp: "Par exemple http://127.0.0.1:8765/config",
  optionsTitle: "Paramètres de Session Workspace",
  sectionProvider: "Providers",
  providerSettingsTitle: "Paramètres des Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Fichier de configuration",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurer avec l'IA",
  sectionEffective: "Configuration effective",
  sectionTags: "Étiquettes",
  tagsIntro:
    "Pour chaque étiquette, définissez la couleur, le poids de tri et l'affichage de ses profils dans la liste.",
  tagPreferColorLabel:
    "Laisser la couleur des étiquettes l'emporter sur la valeur color d'un profil",
  tagPreferColorHelp:
    "Si activé, la couleur d'une règle l'emporte sur la color propre au profil.",
  tagsDetail:
    "La règle correspondante la plus haute fixe la couleur et le poids de tri d'un profil. Les profils dont une étiquette est sur « Lister seulement lors d'une recherche » n'apparaissent que si vous cherchez ou choisissez l'étiquette.",
  tagRulesTitle: "Règles",
  tagRulesEmpty: "Aucune règle pour l'instant.",
  tagRuleTag: "Étiquette",
  tagRuleActions: "Actions",
  tagRuleListed: "Affichage",
  tagListingNames: {
    always: "Toujours lister",
    search: "Lister seulement lors d'une recherche",
  },
  tagRuleColor: "Couleur",
  tagRuleNoColor: "Aucune couleur",
  tagRuleColorCode: "Code couleur",
  tagRuleColorInvalid: "Saisissez un code couleur comme #1a73e8.",
  tagRulePriority: "Poids de tri",
  tagRulePriorityHelp:
    "Écrit dans le fichier de configuration sous sws_priority. Laissez vide pour aucun poids.",
  tagRulePriorityNone: "Aucun",
  tagMatch: "Attribuer si",
  tagMatchNone: "Pas automatiquement",
  tagMatchProvider: "D'après le nom du Provider",
  tagFromProvider: (names: string) =>
    `D'après le nom du Provider « ${names} ».`,
  tagMatchHint:
    "Les rôles qui remplissent la condition reçoivent l'étiquette automatiquement. Exemple : Account(`*prod*`) && Role(`*Admin*`). * représente n'importe quel texte, && signifie et, || ou, ! non.",
  tagMatchCount: (count: number) => `Rôles correspondants : ${count}`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `Vérifiez autour du caractère ${position}. Exemple : Account(\`*prod*\`)`,
    function: (position: number) =>
      `Le nom au caractère ${position} n'est pas disponible. Utilisez Account ou Role.`,
    limit: () =>
      "La condition est trop longue ou comporte trop de parenthèses imbriquées.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${control} de ${tag}`,
  tagRulePriorityInvalid: (limit: number) =>
    `Saisissez un nombre entier de -${limit} à ${limit}.`,
  tagRuleMoveUpFor: (tag: string) => `Monter la règle ${tag}`,
  tagRuleMoveDownFor: (tag: string) => `Descendre la règle ${tag}`,
  tagRuleDelete: "Supprimer",
  tagRuleDeleteFor: (tag: string) => `Supprimer la règle ${tag}`,
  tagRuleReorderFor: (tag: string) => `Réordonner la règle ${tag}`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `Règle ${tag} déplacée en position ${position}.`,
  tagAddLabel: "Nom de l'étiquette",
  tagAddHelp:
    "Minuscules, chiffres, « . », « _ » et « - », 32 caractères au plus.",
  tagAddButton: "Ajouter la règle",
  tagAddInvalid:
    "Un nom d'étiquette se compose de lettres minuscules, de chiffres, de « . », « _ » et « - », jusqu'à 32 caractères.",
  tagAddDuplicate: (tag: string) => `Il existe déjà une règle pour ${tag}.`,
  tagAddFull: (limit: number) =>
    `Il ne peut y avoir que ${limit} règles au maximum.`,
  tagProfileCount: "Profils",
  tagProfileCountHelp:
    "Nombre de profils de la configuration effective qui ont cette étiquette.",
  tagAddRuleFor: (tag: string) => `Ajouter une règle pour ${tag}`,
  optionsMenu: "Sections des paramètres",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Proposition en attente",
  sectionAppearance: "Général",
  appearanceTitle: "Affichage",
  sectionSession: "Sessions",
  sectionDiagnostics: "Diagnostic",
  sessionDetailsIntro:
    "Ouvre la liste des sessions ouvertes dans une fenêtre séparée.",
  sessionDetailsOpen: "Ouvrir",
  sectionConsole: "Console AWS",
  stateReportTitle: "Partager l'état de cette extension",
  stateReportIntro:
    "Lorsque vous signalez un problème, partagez ce texte. Les noms de profils, de comptes, de rôles et d'utilisateurs sont remplacés par des noms provisoires comme profile-1 ; un même nom reçoit toujours le même nom provisoire. Il ne contient aucun identifiant de connexion ni jeton.",
  stateReportNames: "Inclure les vrais noms",
  stateReportNamesHint:
    "Les noms de profils, les ID de compte, les noms de rôles et les noms ou adresses e-mail des utilisateurs sont inclus. Ne le publiez pas dans un espace public.",
  stateReportCopy: "Copier",
  stateReportRefresh: "Actualiser",
  stateReportSave: "Enregistrer dans un fichier",
  stateReportProblem: "Signaler un problème",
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
    "Permet à l'extension de se déconnecter, de reprendre les sessions expirées et d'agir sur les sessions de la liste.",
  helpButtonLabel: (name: string) => `À propos de « ${name} »`,
  featureHelp: {
    sameAccountRole:
      "Choisir un autre rôle du même compte vous demande s'il faut l'ouvrir à côté de la session actuelle ou la remplacer.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Les rôles d'autres comptes s'ouvrent dans des sessions distinctes, pour en garder plusieurs ouvertes. Tant que « ${tabGroupingName} » est activé, chaque compte a son propre groupe d'onglets.`,
    tagFilter:
      "Appuyez sur des étiquettes en bas de la colonne de gauche du pop-up pour ne lister que les profils qui les portent toutes.",
  },
  consoleEnhancementNames: {
    headerTint: "Colorer l'en-tête avec la couleur du profil",
    quietSignOut: "Garder l'onglet actuel lors de la déconnexion",
    japaneseMenuFit: "Ajuster le menu de compte en japonais",
    tabGrouping: "Regrouper les onglets de la Console par compte",
    sessionChooserNames:
      "Afficher les noms de profil dans le sélecteur de sessions d'AWS",
    askBeforeSoleSession:
      "Afficher le sélecteur de sessions pour les liens sans compte, même avec une seule session",
    signedOutDialogGuard:
      "Ne pas passer à une autre session quand la boîte de dialogue de session expirée est fermée",
    resumePrompt: "Afficher un bouton de reprise sur les pages expirées",
  },
  consoleEnhancementHelp: {
    headerTint: "Colore l'en-tête de la console avec la couleur du profil.",
    quietSignOut:
      "Ouvre le sélecteur de sessions d'AWS dans un onglet en arrière-plan après la déconnexion, pour garder votre page.",
    japaneseMenuFit:
      "Élargit le menu du compte AWS en japonais pour qu'il tienne son contenu.",
    tabGrouping:
      "Regroupe les onglets de la console par compte ; les groupes que vous avez créés restent intacts.",
    sessionChooserNames:
      "Ajoute le nom du profil à chaque carte du sélecteur de sessions d'AWS.",
    askBeforeSoleSession:
      "Lors de l'ouverture d'un lien Console sans compte, AWS affiche le sélecteur de sessions même s'il n'y a qu'une seule session, au lieu d'y entrer directement.",
    signedOutDialogGuard:
      "Cliquer hors de la boîte de dialogue de session expirée ou appuyer sur Échap ne vous fait plus changer de session.",
    resumePrompt:
      "Une page expirée affiche un bouton pour reprendre le rôle ; rien ne se passe tant que vous n'appuyez pas dessus.",
  },
  sameAccountSwitchingLabel:
    "Basculer depuis une session ouverte dans le même compte",
  sameAccountSwitchingHelp:
    "Sans session source_profile ouverte, le changement se fait depuis la session ouverte du même compte.",
  sameAccountEntryLegend: "Quand vous choisissez un autre rôle du même compte",
  sameAccountEntryNames: {
    ask: "Demander à chaque fois",
    add: "Ajouter une session (comme auparavant)",
    replace: "Remplacer la session",
  },
  sameAccountEntryHelps: {
    add: "Ouvre chaque rôle dans sa propre session.",
    replace: "Ferme la session actuelle, change de rôle et rouvre votre page.",
  },
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} jour` : `${days} jours`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
