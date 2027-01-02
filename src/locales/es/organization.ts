import type { OrganizationCopy } from "../en/organization";

export const organizationCopyEs: OrganizationCopy = {
  title: "Organización",
  intro: "Ajustes que distribuye el administrador de tu organización.",
  setupCodeSummary: "Si no se abre un enlace de configuración",
  setupCodeLabel: "Pega el enlace que te dio tu administrador",
  setupCodeContinue: "Continuar",
  fromSetup: (accountId: string, startUrl: string) =>
    `Se lee de la cuenta ${accountId} después de iniciar sesión en ${startUrl}`,
  fromPolicy: "Desde la política del navegador",
  policyOffer:
    "La política del navegador indica dónde están los ajustes de tu organización.",
  iniOffer: (sessionName: string) =>
    `La sección [sso-session ${sessionName}] del archivo de configuración indica dónde están los ajustes de tu organización.`,
  discoveredOffer:
    "Tu administrador te ha asignado el conjunto de permisos que proporciona los ajustes de tu organización.",
  permissionSets: (patterns: string) => `Conjunto de permisos: ${patterns}`,
  setUp: "Configurar",
  connectFirst: (sessionName: string) =>
    `Conecta primero el Provider ${sessionName} y después configura tu organización.`,
  status: {
    "waiting-for-sign-in":
      "Inicia sesión en el Provider para leer los ajustes de tu organización.",
    "not-assigned":
      "La cuenta de ajustes no está asignada a ti, así que sus ajustes no se leen.",
    "permission-set-ambiguous":
      "Más de uno de tus conjuntos de permisos en la cuenta de ajustes coincide, así que sus ajustes no se leen.",
    unreadable: "No se pudieron leer los ajustes de tu organización.",
    "no-document": "Tu organización no ha publicado ajustes.",
    "document-invalid":
      "Los ajustes de tu organización no tienen un formato válido. No se aplicó nada.",
    "document-newer":
      "Para usar los ajustes de tu organización, actualiza esta extensión a una versión más reciente.",
    "awaiting-review":
      "Los ajustes de tu organización están esperando tu revisión.",
    applied: "Aplicado.",
  },
  checkedAt: (time: string) => `Última comprobación ${time}`,
  refresh: "Volver a comprobar",
  forget: "Dejar de usar",
  forgetHelp: "El Provider y los valores ya aplicados se conservan.",
  reviewIntro:
    "Los valores «Fijo» no se pueden cambiar mientras están aplicados; los «Recomendado» se pueden cambiar después.",
  apply: "Aplicar",
  notConnected:
    "Algunos providers de su organización no están conectados. Conéctelos desde la lista de providers en la configuración.",
  fixed: "Fijo",
  recommended: "Recomendado",
  settingsHeading: "Ajustes",
  tagRulesHeading: "Reglas de etiquetas",
  providersHeading: "Providers",
  scriptHeading: "Script",
  scriptOffered:
    "Tu organización ofrece este script. Solo se ejecuta después de que lo adoptes en el editor de scripts.",
  scriptAdopted: "Tu script es el que ofrece tu organización.",
  openScript: "Abrir en el editor de scripts",
  skipped: (count: number) =>
    `${count} elementos superaban el límite y no se añadieron.`,
  administered: "Establecido por tu administrador",
  fromOrganization: "De tu organización",
  popupReview: "Los ajustes de la organización están esperando tu revisión",
  popupDiscovered: "Tu organización ofrece ajustes para esta extensión",
  setup: {
    title: "Configura tu organización",
    intro:
      "Así la extensión puede leer los ajustes que distribuye tu organización. No cambia nada hasta que lo apruebes.",
    details: "Detalles",
    startUrl: "URL de inicio",
    region: "Región",
    account: "Cuenta de ajustes",
    role: "Conjunto de permisos",
    bucket: "Bucket",
    adding: "Se añadirá un Provider para esta URL de inicio.",
    existing: "Ya existe un Provider para esta URL de inicio y se usará.",
    approve: "Aprobar e iniciar sesión",
    cancel: "Cancelar",
    invalid: "Este enlace de configuración no es válido.",
    newer:
      "Para usar este enlace de configuración, actualiza esta extensión a una versión más reciente.",
    permissionDenied: "Se rechazó el permiso. No se añadió nada.",
    full: "La lista de Providers está llena. Quita un Provider y vuelve a abrir el enlace de configuración.",
    disabled:
      "El Provider de esta URL de inicio está desactivado. Actívalo en la página de configuración y vuelve a abrir el enlace de configuración.",
    failed: "No se pudo añadir el Provider.",
    signingIn: "Inicia sesión en la ventana que se ha abierto.",
    signInAgain: "Volver a iniciar sesión",
    reading: "Leyendo los ajustes de tu organización…",
    portalIntro:
      "Esto añade el portal de abajo a la extensión. No cambia nada hasta que apruebe.",
    portalAdding:
      "Se añadirá el portal. Después de aprobar, inicie sesión en él.",
    portalExisting:
      "El portal ya está añadido y se usará. Después de aprobar, inicie sesión en él.",
    portalAdded:
      "Se ha añadido el portal. Inicia sesión en la ventana que se abrió.",
    portalConnected: "Conectado al portal.",
  },
  check: {
    title: "Comprobar el enlace",
    intro:
      "Comprueba si este enlace permite leer los ajustes. No se guarda ni se aplica nada.",
    portalOnly:
      "Este enlace solo añade el portal, así que no hay nada que comprobar.",
    needsPortal:
      "Añade primero el portal e inicia sesión en él. Hasta entonces no se comprueba nada.",
    addPortal: "Añadir el portal",
    button: "Comprobar",
    checking: "Comprobando…",
    notSignedIn: "Inicia sesión primero en el portal y vuelve a comprobar.",
    assignmentsUnreadable:
      "No se pudieron leer los conjuntos de permisos asignados a ti. Vuelve a comprobar.",
    refused:
      "El Provider conectado no corresponde al portal de este enlace, así que no se leyó nada.",
    failed: "No se pudo completar la comprobación.",
    patternsHeading: "Conjuntos de permisos del enlace",
    notAssigned: "No asignado a ti, así que no se comprueba.",
    ambiguousPattern:
      "Más de un conjunto de permisos coincide con este patrón. Un miembro que tenga los mismos se detiene aquí.",
    readsHeading: "Conjuntos de permisos comprobados",
    readable: "Se puede leer.",
    truncated: (max: number) =>
      `Solo se comprobaron los primeros ${max} conjuntos de permisos.`,
    selectedUsed: (roleName: string) => `En tu caso se usa ${roleName}.`,
    selectedNone:
      "Ninguno de los conjuntos de permisos del enlace está asignado a ti.",
    selectedAmbiguous:
      "Más de uno de tus conjuntos de permisos coincide, así que te detendrías aquí.",
    success: "Con este enlace se pueden leer los ajustes.",
    warning:
      "Algunos conjuntos de permisos no pueden leer los ajustes. Consulta los detalles más abajo.",
    closing:
      "Esta comprobación no puede saber si a cada miembro se le asigna uno de estos conjuntos de permisos.",
  },
  site: {
    shareTitle: "Entregar tus ajustes",
    shareIntro: (site: string) =>
      `La página de configuración de ${site} solicita tus ajustes. Si pulsas «Entregar», todo lo que se muestra abajo se envía a esa página. La página los usa solo en este navegador y no los envía ni los guarda en ningún sitio.`,
    shareParts: "Qué entregar",
    shareLeftOut: (count: number) =>
      `Providers no incluidos: ${count} (desactivados o de un tipo que una organización no puede distribuir)`,
    shareContent: "Datos que se entregan",
    shareApprove: "Entregar",
    shareApproved: "Ajustes entregados. Vuelve a la página anterior.",
    shareDeclined: "No se ha entregado nada. Vuelve a la página anterior.",
    previewTitle: "Vista previa del borrador",
    previewIntro:
      "Muestra cómo vería tus roles un miembro que solo usa este borrador, en comparación con tu lista actual. No se guarda ni se aplica nada.",
    previewRoles: "Tus roles",
    previewChanged: (count: number) => `Roles que cambian: ${count}`,
    previewUnchanged: (count: number) => `Roles que no cambian: ${count}`,
    previewTagsAdded: (names: string) => `Etiquetas que se añaden: ${names}`,
    previewTagsRemoved: (names: string) => `Etiquetas que se quitan: ${names}`,
    previewUnknown: (names: string) =>
      `Los roles de estos Providers aún no se han cargado, así que no se muestran aquí: ${names}`,
    previewRenamed: (names: string) =>
      `Estos Providers cambian de nombre. Las etiquetas que salen del nombre no se actualizan aquí: ${names}`,
    previewNoScript:
      "El script del borrador no se ejecuta, así que la vista previa no lo refleja.",
    previewContent: "Contenido del borrador",
    gone: "Esta solicitud ha caducado o no es válida. Empieza de nuevo desde la página anterior.",
    unreadable: "No se pudieron leer tus ajustes.",
  },
};
