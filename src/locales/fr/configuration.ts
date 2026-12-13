import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyFr: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutes avant l'expiration pour renouveler",
  renewBeforeMinutesHelp:
    "AWS décide de la durée d'une session. Ce réglage détermine à quel moment avant sa fin la renouveler.",
  renewalNoticeSecondsLabel: "Secondes d'affichage",
  renewalNoticeSecondsHelp: "0 : reste affiché jusqu'à ce que vous le fermiez.",
  autoRefreshLabel: "Intervalle de Fetch automatique",
  autoRefreshHelp:
    "Âge maximal toléré de la configuration, commun à tous les Providers.",
  autoRefreshDetail:
    "Le Fetch a lieu lorsque l'extension est sur le point d'être utilisée — l'ouverture d'un onglet AWS Console, de la popup ou de la page des paramètres — et seulement pour un Provider en retard. Rien n'est récupéré tant que personne ne l'utilise.",
  autoRefreshNames: {
    "0": "Désactivé",
    "15": "15 minutes",
    "60": "1 heure",
    "360": "6 heures",
    "1440": "24 heures",
  },
  effectiveIntro:
    "Les Profiles réellement utilisés : chaque Provider activé et la configuration manuelle, passés par le script. Un Profile absent de cette liste n'est utilisé nulle part.",
  effectiveRefresh: "Mettre à jour",
  effectiveEmpty:
    "Aucune configuration n'est encore active. Faites un Fetch depuis un Provider, ou activez la configuration manuelle.",
  effectiveRevision: (revision: string) =>
    `Révision de la configuration ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `Profiles commutables : ${usable} sur ${total}`,
  effectiveNotSwitchable:
    "Aucun Profile commutable utilisable : rien ne peut être commuté avec cette configuration.",
  effectiveFilter: "Filtrer les Profiles",
  effectiveColumnsSummary: "Colonnes affichées",
  effectiveFilterHelp:
    "Correspond au nom du Profile, au compte, au rôle, à l'origine et aux étiquettes. Séparez les mots par des espaces pour les exiger tous.",
  effectiveFilterEmpty: "Aucun Profile ne correspond au filtre.",
  effectiveNoProfiles:
    "Le script n'a laissé aucun Profile. Vérifiez ce qui a été récupéré, ou le filtrage effectué par le script.",
  columnProfile: "Profile",
  columnDisplay: "Nom d'affichage",
  columnAccountRole: "Compte / rôle",
  columnAccountName: "Nom du compte",
  columnColor: "color",
  columnTags: "Étiquettes",
  columnOrigin: "Origine",
  columnRenew: "Renouvellement automatique",
  columnUses: "Utilisations",
  columnUsesHelp:
    "Nombre de commutations effectuées depuis la popup sur cet appareil",
  columnUsable: "Utilisable",
  effectiveOriginManual: "Configuration manuelle",
  effectiveOriginDerived: "Produit par le script",
  effectiveOriginMultiple: (names: string) => `Plusieurs Providers : ${names}`,
  effectiveOriginUnknown: (id: string) => `Provider inconnu (${id})`,
  effectiveRenewOn: "Activé",
  effectiveRenewOff: "Désactivé",
  effectiveUsable: "Utilisable",
  effectiveUnusable: "Non utilisable",
  effectiveBase: "Profile de base (pas une cible de commutation)",
  effectiveSortBy: (column: string) => `Trier par ${column}`,
  effectiveResizeColumn: (column: string) => `Largeur de la colonne ${column}`,
  effectiveResetWidths: "Rétablir la largeur automatique des colonnes",
  effectiveShowAll: (shown: string, total: string) =>
    `Affichage de ${shown}. Afficher les ${total}`,
  effectiveNoColor: "Aucune color définie",
  effectiveColorOwn: "propre au Profile",
  effectiveFromTag: (tag: string) => `depuis l'étiquette ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, depuis l'étiquette ${tag}`,
  effectiveNoAccountName: "Aucun nom de compte",
  effectiveNoDisplayName: "Aucun nom d'affichage",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnostics non liés à un Profile",
  effectiveFailed: "La configuration effective n'a pas pu être lue.",
  scriptSavedWithProvider:
    "JavaScript qui transforme ce qui est récupéré — et ce que vous avez saisi vous-même — en Profiles de changement de rôle, et qui définit aussi les commandes de la popup et la liste de ses Profiles. Le pipeline fait la conversion : chaque source y passe, donc la couleur, le filtrage et les noms d'affichage sont tous décidés ici. Les options controls et visibleProfiles choisissent les commandes de la popup et les Profiles qu'elle liste. Il fait partie de la définition du Provider et est partagé par tous les Providers, jamais attaché à un Provider en particulier. Un script par défaut est installé pour vous.",
  manualHelp:
    "Collez un INI puis activez-le. Un INI au format AESR peut être collé tel quel. Ce n'est pas l'un des Providers : il existe à côté d'eux et reste toujours disponible. Ce que vous collez ici passe par le script avec tous les Providers activés et fait partie de la configuration effective.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activer la configuration",
  manualDiagnosticLine: (line: string) => `Ligne ${line} :`,
  manualValidating: "Validation de la configuration…",
  manualActivated: "Configuration activée.",
  manualRejected: "La configuration a été refusée.",
  manualNoUsableProfile:
    "Aucun Profile ne peut être activé. Une section [sso-session] seule ne peut pas être activée ; ajoutez une section [profile …] qui utilise cette section.",
  manualFailed: "L'activation de la configuration a échoué.",
  fieldInvalid: (label: string) => `La valeur de ${label} n'est pas valide.`,
  originsRevoked:
    "Connecté, mais cette connexion n'est pas autorisée à atteindre AWS. Appuyez sur Connect pour l'autoriser à nouveau.",
  notConnectedYet:
    "Pas encore connecté. Appuyer sur Connect demande l'autorisation d'atteindre AWS, puis la connexion.",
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
    "Choisissez si la configuration reste dans ce navigateur uniquement ou vous suit sur vos autres appareils via Chrome sync. Ce choix appartient à ce navigateur et n'est jamais synchronisé.",
  storageSynced:
    "Synchronisé : définitions des Providers, paramètres d'affichage, configuration manuelle (INI) et script.",
  storageNotSynced:
    "Jamais synchronisé : l'état d'autorisation (le jeton d'accès, le secret client OIDC, les identifiants temporaires AWS), les diagnostics, la liste des sessions, les transitions en attente, l'état du renouvellement automatique, la position de la fenêtre d'approbation, la dernière section ouverte de la page des paramètres, et la configuration récupérée depuis S3 (elle est récupérée à nouveau depuis sa définition).",
  storageMode: "Emplacement de stockage",
  storageModeNames: {
    local: "Ce navigateur uniquement",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Avec Chrome sync, les paramètres ci-dessus suivent chaque appareil connecté au même Chrome.",
  storageApply: "Changer l'emplacement de stockage",
  storageSwitchedToSync:
    "Passé à Chrome sync. La configuration actuelle a été envoyée vers la synchronisation.",
  storageSwitchedToLocal:
    "Passé à ce navigateur uniquement. Les valeurs synchronisées ont été recopiées ici et rien n'est plus écrit dans la synchronisation. La copie synchronisée a été conservée pour que vos autres appareils continuent de fonctionner.",
  storageSwitchFailed: "Le changement d'emplacement de stockage a échoué.",
  storageBudgetTitle: "Utilisation de la synchronisation",
  storageBudgetItem: "Élément",
  storageBudgetSize: "Taille compressée",
  storageBudgetState: "État",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total : ${used} sur ${budget} utilisés (limite de Chrome sync : ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Configuration manuelle (INI)",
    "configuration.script": "Script",
    "configuration.provider.settings": "Définitions des Providers",
    "settings.ui": "Paramètres d'affichage",
  },
  storageStateNames: {
    synced: "Synchronisé",
    "local-mode": "Ce navigateur uniquement",
    pending:
      "Pas encore écrit dans la synchronisation (ce n'est pas un problème d'espace)",
    "too-large": "Trop volumineux pour être synchronisé ; conservé localement",
    "quota-exceeded": "Plus d'espace de synchronisation ; conservé localement",
    absent: "Non défini",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Conservé localement, car la zone synchronisée est pleine (total : ${used} sur ${budget}). Elle est occupée par ${filled}.`,
  storageQuotaNothingStored:
    "aucun élément de cette extension (autre chose occupe la zone synchronisée)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Certains éléments n'ont pas pu être synchronisés et sont stockés dans ce navigateur uniquement : ${detail}`,
  storageRemoteChanged:
    "La configuration a changé sur un autre appareil ; cette page a été actualisée.",
  storageLocalTitle: "Conservé sur cet appareil uniquement",
  storageLocalSource: "Données Source récupérées",
  storageLocalCache: "Configuration issue du script (cache)",
  storageLastRun: (when: string) => `Dernière exécution du script : ${when}`,
  storageNeverRun: "Le script n'a pas encore été exécuté.",
  storageCacheStale: (code: string, when: string) =>
    `Le script échoue depuis ${when} (${code}). La configuration utilisée est la dernière qui a fonctionné.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent} %)`,
  scriptSave: "Enregistrer",
  scriptUnsaved:
    "Modifications non enregistrées. Rien ici ne s'exécute tant que vous ne les enregistrez pas.",
  scriptSaveNeedsTrial:
    "Lancez d'abord « Essayer sans enregistrer ». Un script n'est installé qu'une fois qu'il a fait ses preuves sur vos sources réelles.",
  scriptRestoreDefault: "Rétablir le script par défaut",
  scriptRestoreDefaultHelp:
    "Abandonne vos modifications et remet le script fourni avec l'extension.",
  scriptRestoreConfirm:
    "Abandonner le script dans l'éditeur et rétablir le script par défaut ?",
  scriptIsDefault: "Ceci est toujours le script par défaut.",
  scriptTypesTitle: "Référence des types",
  scriptTypesHelp:
    "Les sources que reçoit votre script et les Profiles qu'il renvoie. C'est le fichier fourni tel quel avec l'extension ; une copie à côté de votre script donne à votre éditeur les mêmes types.",
  scriptTypesFile: (path: string) => `Emplacement : ${path}`,
  assistantEntry: "Rédiger avec l'AI",
  assistantTarget: (name: string) => `Demande concernant : ${name}`,
  aiMessageHelp:
    "En appuyant sur « Demander à un agent AI », vous copiez une demande à coller dans l'agent ; cette page répond ensuite à l'agent. L'agent lit les paramètres actuels et vous demande, avec des exemples concrets, ce que vous voulez ; répondez-lui là-bas. L'agent peut vérifier et prévisualiser des configurations manuelles et des scripts proposés sur vos vraies entrées, montrer ce qu'il propose, et récupérer à nouveau les Providers. Ce n'est que lorsque « Laisser l'AI adopter » est activé qu'il peut aussi adopter ses propres propositions ; sinon, une proposition n'est jamais enregistrée ni activée tant que vous ne l'adoptez pas vous-même. « Copier le message » construit un message avec les types, le script actuel et la forme de l'entrée, pour une AI comme Claude Code ou claude.ai.",
  aiMessageIncludeValues: "Inclure les valeurs réelles saisies",
  aiMessageValuesOff:
    "Sont incluses seulement les sortes et le nombre des sources, ainsi que la forme et le nombre de la configuration manuelle et de la configuration effective. Les noms de clés ne sont inclus que pour les clés connues (clés de configuration AWS et clés propres à cette extension) ; les autres clés sont comptées sans leur nom. Les noms de Profiles, les valeurs, le détail des échecs de prévisualisation et le texte des diagnostics ne sont pas inclus. Les résultats de prévisualisation et le contexte reçus par l'agent suivent la même règle. Le script actuel est inclus tel qu'il est écrit. Le message copié et ce que reçoit l'agent sont transmis au service externe dans lequel vous les collez.",
  aiMessageValuesOn:
    "Les valeurs réelles, comme les identifiants de compte, les noms de rôle, les URL de démarrage et les noms de Profiles, ainsi que le texte de la configuration manuelle, sont inclus dans le message et dans les résultats reçus par l'agent. Le message copié et ces résultats sont transmis au service externe dans lequel vous les collez.",
  aiMessageCopy: "Copier le message",
  aiMessageCopied: "Message copié.",
  aiMessageCopyFailed: "Impossible de copier le message.",
  aiAgentButton: "Demander à un agent AI",
  aiAgentStop: "Arrêter",
  aiAgentWaiting:
    "En attente : la demande a été copiée. Collez-la dans un agent AI. (Les échecs de connexion affichés dans la console avant que l'AI ne lance la passerelle (serve) sont normaux.)",
  aiAgentConnected: (kind: string) => `Connecté. Dernière demande : ${kind}.`,
  aiAgentIdle:
    "La connexion à la passerelle (serve) est perdue. Demandez à l'AI de vérifier que serve tourne et de le relancer s'il s'est arrêté.",
  aiAgentKinds: {
    context: "lecture du contexte",
    inspect: "une inspection de l'entrée",
    preview: "un aperçu",
    refresh: "une récupération d'un Provider",
    apply: "une adoption",
  },
  aiAgentStopped: "Arrêté.",
  aiAgentExpired: (minutes: number) =>
    `Arrêté après ${minutes} minutes sans activité. Appuyez sur « Reprendre l'écoute » pour continuer.`,
  aiAgentReplaced: "Remplacé par une nouvelle demande.",
  aiAgentResume: "Reprendre l'écoute",
  aiAgentResumed: "Écoute reprise.",
  aiAgentReloaded:
    "La page a été rechargée, elle n'écoute donc plus. Appuyez sur « Reprendre l'écoute » pour continuer avec la même demande ; il n'y a pas de nouvelle demande à coller.",
  aiAgentRefused:
    "Le programme qui répond sur ce port a refusé cette page, ou n'a pas pu prouver qu'il est la passerelle de cette demande. Il peut s'agir de la passerelle d'une ancienne demande, ou d'un autre programme. Donnez à l'AI la nouvelle demande, ou vérifiez que celle qu'elle utilise est la plus récente.",
  aiAgentCopyFailed:
    "La demande n'a pas pu être copiée ; aucun agent n'est en attente.",
  aiAgentPendingTitle: "Une proposition de l'AI (pas encore adoptée)",
  aiAgentPendingNote:
    "Adopter active la configuration manuelle, enregistre les paramètres et les Providers, et enregistre le script, en passant par les mêmes vérifications que si vous les enregistriez vous-même. Adopter un Provider peut demander l'autorisation d'accéder à sa source. « Tout adopter » traite d'abord la configuration manuelle, puis les paramètres, les Providers et le script.",
  aiProposalItems: {
    manualIni: "Configuration manuelle",
    settings: "Paramètres",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item} : différences avec l'éditeur (+ ajouté, - supprimé)`,
  aiPlanDiff: (item: string) =>
    `${item} : différences avec les valeurs actuelles (+ ajouté, ~ modifié, - supprimé)`,
  aiSettingsNone: "Aucun paramètre ne changerait.",
  aiProvidersNone: "Aucun Provider n'est ajouté, supprimé ou modifié.",
  aiProvidersEffect:
    "La configuration effective ne change pas tant que les Providers ne sont pas récupérés à nouveau après l'adoption. L'adoption ne lance pas de Fetch.",
  aiPlanFailed: (code: string) => `N'a pas passé les vérifications : ${code}`,
  aiPlanUnavailable:
    "La différence avec les valeurs actuelles n'a pas pu être calculée.",
  aiProposalSame: "Identique à l'éditeur.",
  aiEffectiveTitle: "Changement de la configuration effective",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profiles ${before.profileCount} → ${after.profileCount} (utilisables ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "Aucun Profile n'est ajouté, supprimé ou modifié.",
  aiEffectiveUnavailable: "Le changement n'a pas pu être calculé.",
  aiAdoptItem: {
    manualIni: "Adopter la configuration manuelle",
    settings: "Adopter les paramètres",
    providers: "Adopter les Providers",
    script: "Adopter le script",
  },
  aiAdoptAll: "Adopter les deux",
  aiAdopting: "Adoption en cours…",
  aiAdopted: (item: string) => `${item} : adoption effectuée.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `Adoption échouée pour ${item} : ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `Adoption ignorée pour ${item}, car la configuration manuelle n'a pas pu être adoptée.`,
  aiAgentDiscard: "Abandonner",
  aiSignInRequest: (name: string) =>
    `L'AI attend que vous vous connectiez à « ${name} » pour le récupérer à nouveau.`,
  aiSignInButton: "Se connecter",
  aiDelegateLabel: "Laisser l'AI adopter",
  aiDelegateNote:
    "Pendant que cette option est activée, l'AI peut adopter des propositions sans me demander. Un Provider qui exige une autorisation que je n'ai pas accordée reste en attente. L'ajout d'un Provider, la suppression d'un Provider et le changement de l'emplacement de lecture d'un Provider (son type, ses Sources, son emplacement S3, son déploiement IAM Identity Center ou son point de terminaison) ne sont jamais adoptés par l'AI ; ils restent en attente jusqu'à ce que je les adopte. Elle se désactive quand la connexion se termine ou se coupe, et n'est pas enregistrée.",
  aiAgentActed: (message: string) => `Fait par l'AI : ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} : cet élément reste en attente, car l'accès requis n'a pas encore été accordé. Appuyez sur « Adopter les Providers » pour continuer.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} : ajouter, supprimer ou changer l'emplacement de lecture d'un Provider nécessite votre propre adoption ; cet élément reste donc en attente. Appuyez sur « Adopter les Providers » pour continuer.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `L'AI a récupéré les Providers à nouveau (réussis : ${succeeded} sur ${total}).`,
  previewRun: "Essayer sans enregistrer",
  previewResultsTitle: "Résultat de l'essai",
  previewNoProfiles:
    "Cette exécution n'a produit aucun Profile. Vérifiez le filtrage du script, ou ce que contiennent réellement les sources.",
  previewRunning: "Exécution de l'aperçu…",
  previewNotSaved:
    "Ceci est un aperçu. Le script n'a pas été installé, et la configuration active, le cache et l'état de récupération sont restés intacts.",
  previewSucceeded: "Essai exécuté. Rien n'a été enregistré.",
  previewFailed: "L'aperçu a échoué. Rien n'a été enregistré.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Signalé par le bac à sable : ${detail}`,
  previewNoDetail: "Le bac à sable n'a rien signalé au-delà du code.",
  previewSources: (names: string) => `Sources utilisées : ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "Une action explicite de votre part est requise.",
    SCRIPT_SYNTAX_INVALID:
      "Le script n'a pas pu être compilé en fonction (erreur de syntaxe).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval et Function ne sont pas disponibles pour un script.",
    SCRIPT_INPUT_OVERSIZED: "L'entrée dépasse la limite de taille.",
    SCRIPT_OUTPUT_INVALID: "Le résultat renvoyé n'a pas une forme valide.",
    SCRIPT_OUTPUT_OVERSIZED: "Le résultat renvoyé est trop volumineux.",
    SCRIPT_NONDETERMINISTIC:
      "La même entrée a produit deux résultats différents ; un script doit être reproductible.",
    SCRIPT_TIMEOUT:
      "L'exécution a dépassé le budget de deux secondes et a été arrêtée. Recherchez une boucle infinie ou un traitement trop lourd.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "Le bac à sable n'a pas pu être préparé, l'exécution n'a donc jamais démarré.",
    SCRIPT_HOST_UNAVAILABLE:
      "Aucune page n'a pu être préparée pour exécuter le script ; l'exécution n'a donc jamais démarré.",
    SCRIPT_MESSAGE_INVALID: "L'échange avec le bac à sable n'était pas valide.",
    SCRIPT_CONTRACT_MISMATCH:
      "Le premier argument est la collection des sources ; lisez sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "L'exécution sur l'entrée d'exemple a échoué.",
    SCRIPT_RESULT_INVALID:
      "Le script a levé une exception, ou son résultat n'a pas pu être lu comme une configuration.",
    CONFIGURATION_CHANGED:
      "La configuration active a changé pendant l'exécution.",
    CONFIRMATION_REQUIRED: "Une confirmation est requise.",
    SCRIPT_SOURCE_MISSING:
      "Cet appareil ne contient encore aucune donnée récupérée. Faites d'abord un Fetch depuis un Provider.",
  } as Record<string, string>,
  save: "Enregistrer le Provider",
  connect: "Connect",
  reconnect: "Se reconnecter",
  fetch: "Fetch",
  disconnect: "Disconnect",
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
      "Impossible de confirmer la connexion à AWS access portal. Connectez-vous, puis appuyez à nouveau.",
    PORTAL_WINDOW_REFUSED: "Impossible d'ouvrir la fenêtre AWS access portal.",
    PORTAL_API_BROKEN:
      "L'API AWS access portal a renvoyé une réponse autre que celle attendue (cela peut venir d'un changement côté AWS). Vous pouvez passer temporairement à la méthode OIDC sur la page des paramètres.",
  },
};
