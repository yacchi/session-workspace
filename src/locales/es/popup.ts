import type { PopupCopy } from "../en/popup";

export const popupCopyEs: PopupCopy = {
  openSettings: "Abrir la página de configuración",
  statusConnectedFor: (span: string) => `Conectado (quedan ${span})`,
  statusPortalBroken:
    "Portal de acceso de AWS no disponible (cambia a OIDC en la configuración)",
  statusConnecting: "Conectando…",
  statusAuth:
    "Inicio de sesión caducado (elige un rol para volver a iniciar sesión)",
  statusAuthPortal:
    "Hace falta iniciar sesión (elige un rol para iniciar sesión)",
  statusNotConnected:
    "No conectado (pulsa «Conectar» en la página de configuración)",
  statusFetchFailed: "No se pudo obtener la configuración",
  statusProjectSignedOut: "No has iniciado sesión en los proyectos",
  statusUnreadable: "Estado no disponible",
  statusUpdateRequired:
    "Datos sincronizados de una versión más reciente. Actualiza la extensión.",
  portalOfferAdd: "Puedes añadir este portal como Provider",
  searchProfiles: "Buscar perfiles utilizables",
  searchPlaceholder: "Perfil, rol o cuenta",
  profileOrderLabel: "Orden",
  profileOrderNames: {
    name: "Por nombre",
    usage: "Más usados",
    priority: "Por sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Filtrar por etiqueta",
  initialSelection: "Selección inicial",
  sessionDetails: "Detalles de la sesión",
  sessionWorkspace: "Sesiones de la Consola de AWS",
  refreshSessions: "Actualizar sesiones",
  nativeMultiSession: "Abrir los ajustes de multisesión de AWS",
  lifecycleTitle: "Ciclo de vida de la sesión",
  noActiveConfiguration: "No hay ninguna configuración activa",
  pasteConfiguration:
    "No hay ninguna configuración activa. Pega un archivo INI en la página de configuración u obtenla de un Provider.",
  noMatchingProfiles: "No hay ningún perfil utilizable que coincida.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 perfil aparece al buscar."
      : `${count} perfiles aparecen al buscar.`,
  noProfileWithAllTags:
    "Ningún perfil tiene todas las etiquetas seleccionadas.",
  matchesOutsideTags: (count: number) =>
    count === 1
      ? "1 perfil coincide fuera de las etiquetas seleccionadas."
      : `${count} perfiles coinciden fuera de las etiquetas seleccionadas.`,
  currentAccountGroup: (account: string) => `Esta cuenta (${account})`,
  otherAccountsGroup: "Otras cuentas",
  switchProfile: (name: string) => `Cambiar de rol a ${name}`,
  enterSession: (name: string) => `Ir a la sesión ${name}`,
  switchAlreadyStarting: (name: string) =>
    `Ya se está iniciando un cambio a ${name}. Espera a que termine.`,
  sessionRemaining: (span: string) => `Quedan ${span}`,
  sessionParentClosed: "La sesión desde la que cambiaste no está abierta",
  sessionInferredProfile: "inferido",
  sessionInferredProfileHelp:
    "Es el único perfil de la configuración actual que corresponde a esta sesión. No lo confirma un cambio registrado.",
  runningSessionsGroup: "Sesiones abiertas",
  nativeFallback: (code: string) =>
    `No se pudo cambiar aquí. Usa la página de cambio de rol de la Consola de AWS (${code}).`,
  manualSwitchRole:
    "Abre la página de cambio de rol de la Consola de AWS, comprueba la Source, la cuenta y el rol de IAM, y luego cambia de rol.",
  switchSubmitted: "El cambio de rol se envió en la Consola de AWS.",
  switchSubmittedInNewTab:
    "No había ninguna pestaña de la Consola de AWS abierta, así que se abrió una nueva para el cambio.",
  noConsoleTab:
    "No se pudo abrir la Consola de AWS. Ábrela e inténtalo de nuevo.",
  noSourceSession:
    "La sesión desde la que cambias no está abierta. Abre su pestaña e inténtalo de nuevo.",
  identityCenterUnavailable:
    "No se pudieron obtener credenciales de IAM Identity Center. Comprueba su conexión en la página de configuración e inténtalo de nuevo.",
  noConnection:
    "El sso-session de este perfil no tiene Provider. Añade uno en Providers, en la página de configuración.",
  projectListUnreadable:
    "No se pudieron leer tus proyectos de AWS. Inicia sesión en AWS e inténtalo de nuevo.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Se abrió una ventana para iniciar sesión en IAM Identity Center. Apruébalo allí y se abrirá ${name}.`,
  sessionLimitReached:
    "AWS permite cinco sesiones a la vez, incluida la que usaste para iniciar sesión. Cierra la sesión en una y luego cambia de rol.",
  switchUnauthorized:
    "AWS indica que la sesión desde la que cambias no puede asumir este rol. Revisa el source_profile del perfil o abre una sesión que pueda asumirlo.",
  endpointUnanswered:
    "AWS no respondió al cambio. Revisa tu conexión de red e inténtalo de nuevo.",
  multiSessionRequiredNotice:
    "La multisesión está desactivada en esta Consola de AWS. Actívala para cambiar de rol.",
  multiSessionRequired:
    "La multisesión está desactivada en esta Consola de AWS, así que no se cambió de rol. En la página de configuración, abre «Detalles de la sesión» y activa la multisesión.",
  nativeFormFailure:
    "No se pudo enviar el cambio de rol. Usa la página de cambio de rol de la Consola de AWS.",
  observationsLoaded: "Sesiones cargadas.",
  noObservedSessions: "No hay sesiones abiertas.",
  unknown: "desconocido",
  unmatchedIdentity: "Ningún perfil coincide",
  sessionHere: "La pestaña en la que estás",
  shareConsoleUrl: "Copiar URL para compartir",
  shareConsoleUrlCopied:
    "URL copiada. Quien la abra entrará en su propia sesión.",
  shareConsoleUrlFailure: (url: string) =>
    `No se pudo copiar en el portapapeles. Copia esta URL a mano: ${url}`,
  deadEndChooseRole: "Elige un rol a la derecha para abrir este enlace",
  returnToBasis: "Salir del rol",
  returnToBasisHelp:
    "Sale de este rol y vuelve al usuario o rol con el que iniciaste sesión.",
  returnToBasisFailure:
    "No se pudo salir del rol. Vuelve desde el menú de cuenta de la Consola de AWS.",
  sessionMatchConfidence: {
    confirmed: "Confirmado",
    "unique-inferred": "Inferido",
  },
  sessionLoading: "Cargando sesiones…",
  sessionFailure:
    "No se pudieron cargar las sesiones. Usa el menú de cuenta de la Consola de AWS.",
  sessionFallback:
    "Puedes cambiar de rol a mano en una pestaña de la Consola de AWS.",
  nativeEnableGuidance:
    "Activa la multisesión en la Consola de AWS y luego actualiza.",
  nativeEnableFallback:
    "Abre el menú de cuenta de la Consola de AWS y activa allí la multisesión.",
  verifyingNative: "Comprobando la Consola de AWS…",
  configurationLoading: "Cargando la configuración…",
  configurationLoaded: "Configuración cargada.",
  configurationUnreadable:
    "No se pudo leer la configuración guardada. Vuelve a abrir esta ventana en un momento. No se ha borrado nada.",
  configurationUnable: "No se puede cargar la configuración.",
  activeRevision: (revision: number, mode: string) =>
    `Revisión activa ${revision} · modo ${mode}`,
  noActiveRevision: "No hay ninguna revisión activa",
  sameAccountDialogTitle: "Otro rol de esta cuenta",
  sameAccountDialogMessage:
    "¿Cerrar esta sesión y abrir el rol en su lugar? Tus páginas abiertas pasan a la nueva sesión y el número de sesiones no cambia. «Abrir junto a esta» la abre como una sesión más.",
  sameAccountDialogRemember: "Recordar esta elección",
  sameAccountDialogRememberHelp:
    "Puedes cambiarla más tarde en la página de configuración.",
  sameAccountDialogAdd: "Abrir junto a esta",
  sameAccountDialogMove: "Cerrar e ir allí",
};
