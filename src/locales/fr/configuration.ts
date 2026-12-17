import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyFr: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutes avant l'expiration pour renouveler",
  renewBeforeMinutesHelp:
    "AWS fixe la date d'expiration d'une session. Choisissez combien de minutes avant cette échéance la renouveler.",
  renewalNoticeSecondsLabel: "Secondes d'affichage",
  renewalNoticeSecondsHelp:
    "Avec 0, il reste à l'écran jusqu'à ce que vous le fermiez.",
  autoRefreshLabel: "Intervalle de récupération automatique",
  autoRefreshHelp:
    "Délai avant de récupérer à nouveau. S'applique à tous les Providers.",
  autoRefreshDetail:
    "Seuls les Providers dont l'intervalle est écoulé sont récupérés, à l'ouverture d'un onglet de la Console AWS, du pop-up ou de la page des paramètres. Rien n'est récupéré tant qu'aucun d'eux n'est ouvert.",
  autoRefreshNames: {
    "0": "Désactivé",
    "15": "15 minutes",
    "60": "1 heure",
    "360": "6 heures",
    "1440": "24 heures",
  },
  effectiveIntro:
    "Les profils utilisés actuellement : chaque Provider activé et le fichier de configuration, passés par le script. Un profil absent de cette liste n'est pas utilisé.",
  effectiveRefresh: "Actualiser",
  effectiveEmpty:
    "Aucune configuration n'est encore active. Récupérez la configuration depuis un Provider, ou activez le fichier de configuration.",
  effectiveRevision: (revision: string) =>
    `Révision de la configuration ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `Profils permettant un changement de rôle : ${usable} sur ${total}`,
  effectiveNotSwitchable:
    "Aucun profil vers lequel changer de rôle : cette configuration ne permet pas de changer de rôle.",
  effectiveFilter: "Filtrer les profils",
  effectiveColumnsSummary: "Colonnes affichées",
  effectiveFilterHelp:
    "Filtre sur le nom du profil, le compte, le rôle, le Provider et les étiquettes. Séparez les mots par des espaces pour n'afficher que les profils qui les contiennent tous.",
  effectiveFilterEmpty: "Aucun profil ne correspond au filtre.",
  effectiveNoProfiles:
    "Le script n'a renvoyé aucun profil. Vérifiez ce qui a été récupéré, ou la façon dont le script filtre les profils.",
  columnProfile: "Profil",
  columnDisplay: "Nom d'affichage",
  columnAccountRole: "Compte / rôle",
  columnAccountName: "Nom du compte",
  columnColor: "color",
  columnTags: "Étiquettes",
  columnOrigin: "Origine",
  columnRenew: "Renouvellement automatique",
  columnUses: "Utilisations",
  columnUsesHelp:
    "Nombre de changements de rôle effectués depuis le pop-up sur cet appareil",
  columnUsable: "Utilisable",
  effectiveOriginManual: "Fichier de configuration",
  effectiveOriginDerived: "Produit par le script",
  effectiveOriginMultiple: (names: string) => `Plusieurs Providers : ${names}`,
  effectiveOriginUnknown: (id: string) => `Provider inconnu (${id})`,
  effectiveRenewOn: "Activé",
  effectiveRenewOff: "Désactivé",
  effectiveUsable: "Utilisable",
  effectiveUnusable: "Non utilisable",
  effectiveBase: "Profil de base (pas une cible de changement de rôle)",
  effectiveSortBy: (column: string) => `Trier par ${column}`,
  effectiveResizeColumn: (column: string) => `Largeur de la colonne ${column}`,
  effectiveResetWidths: "Rétablir la largeur automatique des colonnes",
  effectiveShowAll: (shown: string, total: string) =>
    `Affichage de ${shown}. Afficher les ${total}`,
  effectiveNoColor: "Aucune couleur définie",
  effectiveColorOwn: "définie dans le profil",
  effectiveFromTag: (tag: string) => `depuis l'étiquette ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, depuis l'étiquette ${tag}`,
  effectiveNoAccountName: "Aucun nom de compte",
  effectiveNoDisplayName: "Aucun nom d'affichage",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnostics non liés à un profil",
  effectiveFailed: "La configuration effective n'a pas pu être lue.",
  scriptSavedWithProvider:
    "JavaScript qui construit les profils de changement de rôle à partir de ce qui est récupéré et du fichier de configuration, et qui décide de ce qu'affiche le pop-up. C'est ici que se règlent les couleurs, le filtrage et les noms d'affichage. Un seul script est partagé par tous les Providers. Au départ, c'est le script par défaut.",
  manualHelp:
    "Paramètres modifiés par rapport aux valeurs par défaut, Providers IAM Identity Center et règles de tags, écrits en INI. L'activer met à jour les autres sections, et les modifications faites dans celles-ci y sont écrites. Un INI au format AESR fonctionne tel quel. Il passe par le script avec tous les Providers activés.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activer la configuration",
  manualDiagnosticLine: (line: string) => `Ligne ${line} :`,
  manualValidating: "Validation de la configuration…",
  manualActivated: "Configuration activée.",
  manualRejected:
    "La configuration contient des erreurs et n'a pas été activée.",
  manualNoUsableProfile:
    "Aucun profil ne peut être activé. Une section [sso-session] seule ne peut pas être activée ; ajoutez une section [profile …] qui utilise cette section.",
  manualFailed: "L'activation de la configuration a échoué.",
  fieldInvalid: (label: string) => `La valeur de ${label} n'est pas valide.`,
  originsRevoked:
    "Connecté, mais l'extension n'est pas autorisée à accéder à AWS. Cliquez sur « Connecter » pour l'autoriser à nouveau.",
  notConnectedYet:
    "Pas encore connecté. Cliquez sur « Connecter », autorisez l'accès à AWS, puis connectez-vous.",
  diagnosticsTitle: "Diagnostics",
  diagnosticsClear: "Effacer les diagnostics",
  diagnosticsRefresh: "Actualiser les diagnostics",
  diagnosticsEmpty: "Aucun événement de diagnostic.",
  rejectionTitle: "Détails de la configuration refusée",
  rejectionEmpty: "Aucune configuration refusée.",
  severityLabel: (severity: string) =>
    ({ error: "erreur", warning: "avertissement", info: "info" })[
      severity.toLowerCase()
    ] ?? "diagnostic",
  sectionStorage: "Synchronisation de la configuration",
  storageIntro:
    "Choisissez de garder les paramètres dans ce navigateur uniquement ou de les synchroniser avec vos autres appareils via Chrome sync. Ce choix lui-même n'est pas synchronisé.",
  storageSynced:
    "Synchronisé : définitions des Providers, paramètres d'affichage, fichier de configuration et script.",
  storageNotSynced:
    "Non synchronisé : les identifiants (le jeton d'accès, le secret client OIDC, les identifiants temporaires AWS), les diagnostics, la liste des sessions, les changements de rôle en cours, l'état du renouvellement automatique, la position de la fenêtre d'approbation, la dernière section ouverte de la page des paramètres, et la configuration récupérée depuis S3 (elle peut être récupérée à nouveau depuis la définition du Provider).",
  storageMode: "Emplacement de stockage",
  storageModeNames: {
    local: "Ce navigateur uniquement",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Avec « Chrome sync », les paramètres sont synchronisés avec vos autres appareils connectés au même profil Chrome.",
  storageApply: "Changer l'emplacement de stockage",
  storageSwitchedToSync:
    "Passé à Chrome sync ; les paramètres actuels ont été synchronisés.",
  storageSwitchedToLocal:
    "Passé à « Ce navigateur uniquement ». Les paramètres synchronisés ont été copiés dans ce navigateur et conservés dans Chrome sync pour vos autres appareils.",
  storageSwitchFailed: "Le changement d'emplacement de stockage a échoué.",
  storageBudgetTitle: "Utilisation de la synchronisation",
  storageBudgetItem: "Élément",
  storageBudgetSize: "Taille compressée",
  storageBudgetState: "État",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total : ${used} sur ${budget} utilisés (limite de Chrome sync : ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Fichier de configuration",
    "configuration.script": "Script",
    "configuration.provider.settings": "Définitions des Providers",
    "settings.ui": "Paramètres d'affichage",
  },
  storageStateNames: {
    synced: "Synchronisé",
    "local-mode": "Ce navigateur uniquement",
    pending:
      "Pas encore synchronisé (l'espace de synchronisation n'est pas plein)",
    "too-large": "Trop volumineux pour être synchronisé ; conservé localement",
    "quota-exceeded": "Non synchronisé : plus d'espace de synchronisation",
    absent: "Non défini",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Non synchronisé, car il n'y a plus d'espace de synchronisation (total : ${used} sur ${budget}). L'espace est occupé par ${filled}.`,
  storageQuotaNothingStored:
    "des données autres que celles de cette extension (écrites par d'autres extensions ou appareils)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Certains éléments n'ont pas pu être synchronisés et sont stockés dans ce navigateur uniquement : ${detail}`,
  storageRemoteChanged:
    "Les paramètres ont changé sur un autre appareil ; cette page a donc été actualisée.",
  storageLocalTitle: "Conservé sur cet appareil uniquement",
  storageLocalSource: "Données Source récupérées",
  storageLocalCache: "Configuration issue du script (cache)",
  storageLastRun: (when: string) => `Dernière exécution du script : ${when}`,
  storageNeverRun: "Le script n'a pas encore été exécuté.",
  storageCacheStale: (code: string, when: string) =>
    `Le script échoue depuis ${when} (${code}). La configuration de sa dernière exécution réussie est utilisée.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent} %)`,
  scriptSave: "Enregistrer",
  scriptUnsaved:
    "Vous avez des modifications non enregistrées. Elles s'appliquent quand vous enregistrez.",
  scriptSaveNeedsTrial:
    "Cliquez d'abord sur « Essayer sans enregistrer ». Une fois que cela fonctionne avec les données de cet appareil, vous pouvez enregistrer.",
  scriptRestoreDefault: "Rétablir le script par défaut",
  scriptRestoreDefaultHelp:
    "Abandonne vos modifications et rétablit le script par défaut.",
  scriptRestoreConfirm:
    "Abandonner vos modifications et rétablir le script par défaut ?",
  scriptIsDefault: "Ceci est toujours le script par défaut.",
  scriptTypesTitle: "Référence des types",
  scriptTypesHelp:
    "Les types des sources que reçoit votre script et des profils qu'il renvoie. Copiez ce fichier à côté de votre script pour bénéficier de l'autocomplétion dans votre éditeur.",
  scriptTypesFile: (path: string) => `Fichier fourni : ${path}`,
  assistantEntry: "Rédiger avec l'IA",
  assistantTarget: (name: string) => `Demande concernant : ${name}`,
  aiMessageHelp:
    "Cliquez sur « Demander à un agent IA » pour copier une demande, puis collez-la dans un agent IA ; cette page répond à l'agent pendant qu'il travaille. L'agent lit les paramètres actuels et vous demande, avec des exemples, ce que vous voulez changer. Répondez-lui là-bas. Il peut vérifier des fichiers de configuration et des scripts et en afficher un aperçu, vous montrer ses propositions et récupérer à nouveau les Providers. Il n'adopte ses propres propositions que si « Laisser l'IA adopter » est activé ; sinon, rien n'est enregistré ni activé tant que vous ne l'adoptez pas. « Copier le message » copie un message contenant les types, le script actuel et la forme de vos entrées, à coller dans une IA comme Claude Code ou claude.ai.",
  aiMessageIncludeValues: "Inclure les valeurs réelles des données d'entrée",
  aiMessageValuesOff:
    "Le message ne contient que les types et le nombre des sources, ainsi que la forme et le nombre d'éléments du fichier de configuration et de la configuration effective. Les noms de clés ne sont inclus que pour les clés connues (les clés de configuration AWS et celles de cette extension) ; les autres clés sont seulement comptées. Les noms de profils, les valeurs, le détail des échecs d'aperçu et les messages de diagnostic ne sont pas inclus, et il en va de même pour les résultats d'aperçu et le contexte que reçoit l'agent. Le script actuel est inclus tel qu'il est écrit. Le message et ce que reçoit l'agent sont envoyés au service externe dans lequel vous les collez.",
  aiMessageValuesOn:
    "Les valeurs réelles, comme les ID de compte, les noms de rôle, les URL de démarrage, les noms de profils et le texte du fichier de configuration, sont incluses dans le message et dans ce que reçoit l'agent. Les deux sont envoyés au service externe dans lequel vous les collez.",
  aiMessageCopy: "Copier le message",
  aiMessageCopied: "Message copié.",
  aiMessageCopyFailed: "Impossible de copier le message.",
  aiAgentButton: "Demander à un agent IA",
  aiAgentStop: "Arrêter",
  aiAgentWaiting:
    "En attente. La demande a été copiée : collez-la dans un agent IA. Les erreurs de connexion dans la console du navigateur sont normales jusqu'à ce que l'agent se connecte.",
  aiAgentConnected: (kind: string) => `Connecté. Dernière demande : ${kind}.`,
  aiAgentIdle:
    "La connexion avec l'agent a été perdue. Demandez à l'agent de vérifier sa connexion et de la relancer si elle s'est arrêtée.",
  aiAgentKinds: {
    context: "lecture des paramètres",
    inspect: "vérification de l'entrée",
    preview: "exécution d'un aperçu",
    refresh: "récupération des Providers",
    apply: "adoption d'une proposition",
  },
  aiAgentStopped: "Arrêté.",
  aiAgentExpired: (minutes: number) =>
    `Arrêté après ${minutes} minutes sans activité. Cliquez sur « Reprendre l'écoute » pour continuer.`,
  aiAgentReplaced: "Remplacé par une nouvelle demande.",
  aiAgentResume: "Reprendre l'écoute",
  aiAgentResumed: "Écoute reprise.",
  aiAgentReloaded:
    "La page a été rechargée, elle n'écoute donc plus. Cliquez sur « Reprendre l'écoute » pour continuer avec la même demande ; inutile de la coller à nouveau.",
  aiAgentRefused:
    "Le programme sur ce port a refusé cette page, ou ce n'est pas celui de cette demande. Il peut rester d'une demande précédente ou être un autre programme. Donnez à l'agent la nouvelle demande, ou vérifiez qu'il utilise la plus récente.",
  aiAgentCopyFailed:
    "La demande n'a pas pu être copiée ; aucun agent n'est en attente.",
  aiAgentPendingTitle: "Proposition de l'IA (pas encore adoptée)",
  aiAgentPendingNote:
    "L'adoption active le fichier de configuration et enregistre les paramètres, les Providers et le script, avec les mêmes vérifications que lorsque vous les enregistrez vous-même. Adopter des Providers peut demander l'autorisation d'accéder à leurs sources. « Tout adopter » les adopte dans cet ordre : fichier de configuration, paramètres, Providers, script.",
  aiProposalItems: {
    manualIni: "Fichier de configuration",
    settings: "Paramètres",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item} : modifications par rapport à l'éditeur (+ ajouté, - supprimé)`,
  aiPlanDiff: (item: string) =>
    `${item} : modifications par rapport aux valeurs actuelles (+ ajouté, ~ modifié, - supprimé)`,
  aiSettingsNone: "Aucun paramètre ne change.",
  aiProvidersNone: "Aucun Provider n'est ajouté, supprimé ou modifié.",
  aiProvidersEffect:
    "La configuration effective ne change qu'une fois les Providers récupérés à nouveau. L'adoption ne les récupère pas.",
  aiPlanFailed: (code: string) => `Échec des vérifications : ${code}`,
  aiPlanUnavailable:
    "Impossible de calculer les modifications par rapport aux valeurs actuelles.",
  aiProposalSame: "Identique à l'éditeur.",
  aiEffectiveTitle: "Modifications de la configuration effective",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profils ${before.profileCount} → ${after.profileCount} (utilisables ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "Aucun profil n'est ajouté, supprimé ou modifié.",
  aiEffectiveUnavailable: "Impossible de calculer les modifications.",
  aiAdoptItem: {
    manualIni: "Adopter le fichier de configuration",
    settings: "Adopter les paramètres",
    providers: "Adopter les Providers",
    script: "Adopter le script",
  },
  aiAdoptAll: "Tout adopter",
  aiAdopting: "Adoption en cours…",
  aiAdopted: (item: string) => `${item} : adoption effectuée.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `Échec de l'adoption pour ${item} : ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} n'a pas été adopté, car le fichier de configuration n'a pas pu être adopté.`,
  aiAgentDiscard: "Abandonner",
  aiSignInRequest: (name: string) =>
    `L'IA attend que vous vous connectiez à « ${name} » pour le récupérer à nouveau.`,
  aiSignInButton: "Se connecter",
  aiDelegateLabel: "Laisser l'IA adopter",
  aiDelegateNote:
    "Tant que cette option est activée, l'IA peut adopter ses propositions sans vous le demander. Elle n'adopte pas un Provider qui exige une autorisation que vous n'avez pas accordée, l'ajout ou la suppression d'un Provider, ni un changement de l'endroit où un Provider lit (son type, ses sources, l'URL S3, l'instance IAM Identity Center ou le point de terminaison) ; ces éléments restent en attente jusqu'à ce que vous les adoptiez. Cette option se désactive quand la connexion se termine ou se coupe, et n'est pas enregistrée.",
  aiAgentActed: (message: string) => `Fait par l'IA : ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} nécessite un accès que vous n'avez pas encore accordé ; il reste donc en attente. Cliquez sur « Adopter les Providers » pour continuer.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} ajoute ou supprime un Provider, ou change l'endroit où il lit ; l'IA vous l'a donc laissé. Cliquez sur « Adopter les Providers » pour l'adopter.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `L'IA a récupéré les Providers à nouveau (réussis : ${succeeded} sur ${total}).`,
  previewRun: "Essayer sans enregistrer",
  previewResultsTitle: "Résultat de l'essai",
  previewNoProfiles:
    "Cette exécution n'a produit aucun profil. Vérifiez le filtrage du script ou les données récupérées.",
  previewRunning: "Exécution de l'aperçu…",
  previewNotSaved:
    "Ceci est un aperçu. Le script n'a pas été enregistré, et la configuration active n'a pas changé.",
  previewSucceeded: "Aperçu terminé. Rien n'a été enregistré.",
  previewFailed: "L'aperçu a échoué. Rien n'a été enregistré.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Signalé par le bac à sable : ${detail}`,
  previewNoDetail: "Aucun détail supplémentaire du bac à sable.",
  previewSources: (names: string) => `Sources utilisées : ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "Une action de votre part est nécessaire.",
    SCRIPT_SYNTAX_INVALID:
      "Le script n'a pas pu être chargé (erreur de syntaxe).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "Les scripts ne peuvent pas utiliser import, eval ni Function.",
    SCRIPT_INPUT_OVERSIZED: "L'entrée dépasse la limite de taille.",
    SCRIPT_OUTPUT_INVALID: "Le script a renvoyé un résultat au mauvais format.",
    SCRIPT_OUTPUT_OVERSIZED: "Le script a renvoyé un résultat trop volumineux.",
    SCRIPT_NONDETERMINISTIC:
      "La même entrée a donné des résultats différents. Un script doit renvoyer le même résultat à chaque fois.",
    SCRIPT_TIMEOUT:
      "Le script a duré plus de 2 secondes et a été arrêté. Recherchez une boucle infinie ou un traitement trop lourd.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "Le bac à sable n'a pas pu être préparé, le script n'a donc pas été exécuté.",
    SCRIPT_HOST_UNAVAILABLE:
      "Aucune page n'a pu être préparée pour exécuter le script ; il n'a donc pas été exécuté.",
    SCRIPT_MESSAGE_INVALID: "Message non valide reçu du bac à sable.",
    SCRIPT_CONTRACT_MISMATCH:
      "Le premier argument est la liste des sources ; lisez sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "L'exécution sur l'entrée d'exemple a échoué.",
    SCRIPT_RESULT_INVALID:
      "Le script a levé une exception, ou son résultat n'a pas pu être lu comme une configuration.",
    CONFIGURATION_CHANGED:
      "La configuration active a changé pendant l'exécution du script.",
    CONFIRMATION_REQUIRED: "Une confirmation est requise.",
    SCRIPT_SOURCE_MISSING:
      "Rien n'a encore été récupéré sur cet appareil. Récupérez d'abord depuis un Provider.",
  } as Record<string, string>,
  save: "Enregistrer le Provider",
  connect: "Connecter",
  reconnect: "Reconnecter",
  fetch: "Récupérer",
  disconnect: "Déconnecter",
  retryStatus: "Réessayer",
  script: "Script",
  preview: "Prévisualiser un échantillon nettoyé",
  confirm: "Confirmer et enregistrer",
  loading: "Traitement…",
  success: "Terminé.",
  empty: "Aucune modification.",
  cancelled: "Annulé.",
  failure: "L'opération a échoué.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "Impossible de confirmer la connexion au portail d'accès AWS. Connectez-vous, puis réessayez.",
    PORTAL_WINDOW_REFUSED:
      "Impossible d'ouvrir la fenêtre du portail d'accès AWS.",
    PORTAL_API_BROKEN:
      "Le portail d'accès AWS a renvoyé une réponse inattendue, peut-être parce qu'AWS l'a modifié. En attendant, vous pouvez passer à la méthode OIDC sur la page des paramètres.",
  },
};
