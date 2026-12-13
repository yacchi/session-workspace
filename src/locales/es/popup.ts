import type { PopupCopy } from "../en/popup";

export const popupCopyEs: PopupCopy = {
  openSettings: "Abrir la página de configuración",
  statusConnectedFor: (span: string) => `Conectado (quedan ${span})`,
  statusPortalBroken:
    "La API del portal no está disponible (cámbiala en la configuración)",
  statusConnecting: "Conectando…",
  statusAuth: "La autorización caducó: al pulsar un rol, vuelve a aprobarla",
  statusAuthPortal:
    "Hace falta iniciar sesión: al pulsar un rol, inicia sesión",
  statusNotConnected:
    "Sin conexión: pulsa Connect en la página de configuración",
  statusFetchFailed: "No se pudo obtener la configuración",
  statusProjectSignedOut: "No has iniciado sesión en los proyectos",
  statusUnreadable: "Estado no disponible",
  searchProfiles: "Buscar Profiles utilizables",
  searchPlaceholder: "Profile, rol o cuenta",
  profileOrderLabel: "Orden",
  profileOrderNames: {
    name: "Por nombre",
    usage: "Más usados",
    priority: "Por sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Filtrar por etiqueta",
  initialSelection: "Selección inicial",
  sessionDetails: "Detalles de la sesión",
  sessionWorkspace: "Espacio de trabajo de sesiones",
  refreshSessions: "Actualizar las observaciones de sesión",
  nativeMultiSession: "Abrir los controles nativos de multisesión",
  lifecycleTitle: "Ciclo de vida de la sesión",
  noActiveConfiguration: "No hay ninguna configuración activa",
  pasteConfiguration:
    "No hay ninguna configuración activa. Pega un archivo INI en la página de configuración u obténlo de un Provider con Fetch.",
  noMatchingProfiles: "No hay ningún Profile utilizable que coincida.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 Profile aparece al buscar."
      : `${count} Profiles aparecen al buscar.`,
  currentAccountGroup: (account: string) => `Esta cuenta (${account})`,
  otherAccountsGroup: "Otras cuentas",
  switchProfile: (name: string) => `Cambiar de rol a ${name}`,
  enterSession: (name: string) => `Ir a la sesión ${name}`,
  switchAlreadyStarting: (name: string) =>
    `Ya se está iniciando un cambio a ${name}. Espera a que termine.`,
  sessionRemaining: (span: string) => `Quedan ${span}`,
  sessionParentClosed: "La sesión desde la que se llegó a esta no está abierta",
  sessionInferredProfile: "inferido",
  sessionInferredProfileHelp:
    "Este Profile es el único de la configuración vigente que corresponde a esta identidad. No lo confirmó un cambio registrado.",
  runningSessionsGroup: "Sesiones abiertas",
  nativeFallback: (code: string) =>
    `Se requiere el flujo nativo o manual: ${code}.`,
  manualSwitchRole:
    "Abre Switch Role de AWS manualmente y verifica la Source, la cuenta y el rol de IAM.",
  switchSubmitted: "El cambio de rol se envió en AWS Console.",
  switchSubmittedInNewTab:
    "No había ninguna pestaña de AWS Console abierta, así que se abrió una y el cambio se envió allí.",
  noConsoleTab:
    "No se pudo abrir ninguna página de AWS Console. Abre la Console e inténtalo de nuevo.",
  noSourceSession:
    "La sesión desde la que se hace este cambio no está abierta. Con multisesión, la Console solo responde a un cambio desde esa sesión, así que abre su pestaña e inténtalo de nuevo.",
  identityCenterUnavailable:
    "Identity Center no pudo emitir esta sesión. Comprueba la conexión con Identity Center e inténtalo de nuevo.",
  noConnection:
    "El sso-session de este Profile no tiene conexión (Provider). Añade una en Providers, en la página de configuración.",
  projectListUnreadable:
    "No se pudo leer la lista de tus proyectos de AWS. Inicia sesión en AWS y vuelve a pulsar.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center necesita que inicies sesión, así que se abrió una ventana de aprobación. Apruébala allí y después se abrirá ${name}.`,
  sessionLimitReached:
    "AWS ha alcanzado su límite de sesiones simultáneas (cinco, contando la que usaste para iniciar sesión). Cierra una y luego cambia de rol.",
  switchUnauthorized:
    "AWS respondió que la sesión desde la que se hizo este cambio puede no asumir ese rol. Revisa el source_profile del Profile o abre una sesión que pueda asumirlo.",
  endpointUnanswered:
    "AWS nunca respondió a este cambio. No es un rechazo — los rechazos llegan pronto y con palabras — así que revisa la conexión e inténtalo de nuevo.",
  multiSessionRequiredNotice:
    "Esta AWS Console tiene la multisesión desactivada. Esta extensión la requiere, así que no se puede cambiar de rol hasta activarla.",
  multiSessionRequired:
    "Esta AWS Console tiene la multisesión desactivada. Esta extensión la requiere, así que el cambio no se hizo. Abre los controles de AWS desde «Detalles de la sesión» en la página de configuración y actívala.",
  nativeFormFailure:
    "No se pudo enviar el cambio de rol. Usa el flujo nativo de AWS.",
  observationsLoaded: "Observaciones de sesión cargadas.",
  noObservedSessions: "No se observó ninguna sesión.",
  unknown: "desconocido",
  unmatchedIdentity: "Identidad de AWS sin coincidencia o ambigua",
  sessionHere: "La pestaña en la que estás",
  shareConsoleUrl: "Copiar URL para compartir",
  shareConsoleUrlCopied:
    "Se copió la URL sin su ranura. AWS envía a quien la abra a su propia sesión.",
  shareConsoleUrlFailure: (url: string) =>
    `No se pudo escribir en el portapapeles. Copia esta URL a mano: ${url}`,
  deadEndChooseRole: "Elige un rol a la derecha para abrir este enlace",
  returnToBasis: "Volver a la base",
  returnToBasisHelp:
    "Sale del rol y vuelve a la identidad desde la que se asumió.",
  returnToBasisFailure:
    "No se pudo volver a la base. Usa el cambio de vuelta de la propia AWS Console.",
  sessionMatchConfidence: {
    confirmed: "Confirmado",
    "unique-inferred": "Inferido de forma única",
  },
  sessionLoading: "Cargando las observaciones de sesión…",
  sessionFailure:
    "No se pudieron obtener las observaciones de sesión; usa el menú nativo de AWS.",
  sessionFallback:
    "El flujo manual está disponible en una pestaña compatible de AWS Console.",
  nativeEnableGuidance:
    "Usa el control nativo de AWS para activar la multisesión y luego actualiza.",
  nativeEnableFallback:
    "Abre el menú nativo de la cuenta de AWS y activa la multisesión manualmente.",
  verifyingNative: "Verificando la superficie nativa de AWS…",
  configurationLoading: "Cargando la configuración…",
  configurationLoaded: "Configuración cargada.",
  configurationUnreadable:
    "No se pudo leer la configuración guardada. Vuelve a abrir esta ventana en un momento; no se ha borrado nada.",
  configurationUnable: "No se puede cargar la configuración.",
  activeRevision: (revision: number, mode: string) =>
    `Revisión activa ${revision} · modo ${mode}`,
  noActiveRevision: "No hay ninguna revisión activa",
  sameAccountDialogTitle: "Otro rol de la cuenta en la que estás",
  sameAccountDialogMessage:
    "¿Cerrar la sesión que estás viendo e ir allí? Las páginas abiertas se llevan a la nueva sesión y el número de sesiones no aumenta. Si añades, se abre junto a esta, como antes.",
  sameAccountDialogRemember: "Recordar esta elección",
  sameAccountDialogRememberHelp:
    "Puedes cambiarla más tarde en la página de configuración.",
  sameAccountDialogAdd: "Abrir junto a esta",
  sameAccountDialogMove: "Cerrar e ir allí",
};
