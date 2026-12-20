import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyFr: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutes avant l'expiration pour renouveler",
  renewBeforeMinutesHelp:
    "Combien de minutes avant l'expiration fixée par AWS renouveler.",
  effectiveIntro:
    "Les profils utilisés actuellement : les Providers activés et le fichier de configuration, passés par le script. Un profil absent d'ici n'est pas utilisé.",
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
  effectiveFilterPlaceholder: "Nom, compte, rôle, Provider, étiquettes",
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
    "JavaScript qui crée les profils à partir de ce qui est récupéré et du fichier de configuration, et décide de ce que montre le pop-up. Les couleurs, le filtrage et les noms affichés se changent ici.",
  manualIntro:
    "Les paramètres modifiés par rapport aux valeurs par défaut, les Providers IAM Identity Center et les règles d'étiquettes, écrits en INI.",
  manualHelp:
    "Écrit en INI (le format AESR fonctionne aussi) ; une fois activé, les autres panneaux restent synchronisés.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activer la configuration",
  manualDiagnosticLine: (line: string) => `Ligne ${line} :`,
  manualValidating: "Validation de la configuration…",
  manualActivated: "Configuration activée.",
  saveRefusedUpdateRequired:
    "La synchronisation contient des paramètres écrits par une version plus récente de l'extension ; impossible d'enregistrer. Mettez à jour l'extension.",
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
  diagnosticsTitle: "Journal de diagnostic",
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
    "Choisissez de garder les paramètres dans ce navigateur uniquement ou de les synchroniser sur vos autres appareils avec Chrome sync.",
  storageMode: "Emplacement de stockage",
  storageModeHelp: "Ce choix lui-même n'est pas synchronisé.",
  storageModeNames: {
    local: "Ce navigateur uniquement",
    sync: "Chrome sync",
  },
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
  storageBudgetTotal: (used: string, budget: string) =>
    `Total : ${used} sur ${budget} utilisés`,
  storageItemNames: {
    "configuration.manualIni": "Fichier de configuration",
    "configuration.script": "Script",
  },
  storageStateNames: {
    synced: "Synchronisé",
    "local-mode": "Ce navigateur uniquement",
    pending:
      "Pas encore synchronisé (l'espace de synchronisation n'est pas plein)",
    "quota-exceeded": "Non synchronisé : plus d'espace de synchronisation",
    "update-required":
      "Les données synchronisées ont été écrites par une version plus récente de l'extension. Mettez à jour l'extension.",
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
    "Les types d'entrée et de sortie du script ; copiez le fichier pour avoir la complétion dans votre éditeur.",
  scriptTypesFile: (path: string) => `Fichier fourni : ${path}`,
  assistantEntry: "Rédiger avec l'IA",
  assistantTarget: (name: string) => `Demande concernant : ${name}`,
  aiMessageHelp: "Copiez une demande et collez-la dans un agent IA.",
  aiMessageIncludeValues: "Inclure les valeurs réelles des données d'entrée",
  aiMessageValuesOff:
    "Les valeurs réelles sont exclues. Le message va au service dans lequel vous le collez.",
  aiMessageValuesOn:
    "Les valeurs réelles, comme les ID de compte et les noms de profils, vont aussi au service où vous collez.",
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
    "Adopter l'enregistre, avec les mêmes vérifications que si vous l'enregistriez vous-même.",
  aiProposalItems: {
    manualIni: "Fichier de configuration",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item} : modifications par rapport à l'éditeur (+ ajouté, - supprimé)`,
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
    "Tant que c'est activé, l'IA adopte sans demander. Cela se désactive à la fin de la connexion et n'est pas enregistré.",
  aiAgentActed: (message: string) => `Fait par l'IA : ${message}`,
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
