import type { ProvidersCopy } from "../en/providers";

export const providersCopyEs: ProvidersCopy = {
  select: "Provider sobre el que actuar",
  selectHelp: "El Provider al que se aplican Conectar, Obtener y Desconectar.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Servicio local",
    project: "Proyectos de AWS (Builder ID)",
  },
  projectProviderName: "Proyectos de AWS",
  sourceKindNames: {
    "identity-center": "API de Identity Center (cuentas y roles)",
    s3: "Objeto de S3",
    loopback: "Servicio local",
    project: "Lista de proyectos",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "No se puede acceder a AWS",
    expired: "Caducado",
    "not-connected": "No conectado",
  },
  providersIntro: "Los Providers de los que se obtiene la configuración.",
  providersHelp: "Cada Provider activado se pasa al script como un origen.",
  providersEmpty: "Todavía no hay Providers configurados.",
  providersUnreadable:
    "No se pudo leer la lista de Providers. No se ha borrado nada.",
  providersNone: "No hay ningún Provider configurado.",
  providerAdd: "Añadir Provider",
  providerRemove: "Quitar",
  providerRemoveTitle: "Quitar Provider",
  providerRemoveConfirm: (name: string) =>
    `¿Quitar el Provider «${name}»? También se quitan su inicio de sesión y los datos obtenidos.`,
  providerRemoveSession: (session: string) =>
    `También se quita su sección [sso-session ${session}] del archivo de configuración.`,
  rowDetails: "Detalles",
  rowEnable: "Activar",
  rowRunning: "En curso",
  rowSignIn: "Iniciar sesión",
  listStatusScope: "Lista de Providers:",
  refreshAll: "Obtener todos",
  refreshRunning: "Obteniendo…",
  refreshSkipped: "Omitido: desactivado.",
  refreshNone: "No hay ningún Provider activado. Activa uno primero.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `Actualizados: ${result.ok} de ${attempted} ${attempted === 1 ? "Provider activado" : "Providers activados"}.`,
    ];
    if (result.failed > 0)
      parts.push(`Fallidos: ${result.failed}. Cada fila indica el motivo.`);
    if (result.skipped > 0)
      parts.push(
        `Omitidos: ${result.skipped} ${result.skipped === 1 ? "Provider desactivado" : "Providers desactivados"}.`,
      );
    return parts.join(" ");
  },
  detailsEdit: "Editar ajustes",
  detailsClose: "Cerrar",
  discardTitle: "Descartar cambios",
  discardMessage:
    "Tienes cambios sin guardar. ¿Descartarlos y volver a los detalles?",
  discardKeep: "Seguir editando",
  discardConfirm: "Descartar cambios",
  providerListFull: (limit: number) =>
    `Puede haber como máximo ${limit} Providers. Quita primero un Provider.`,
  columnName: "Nombre",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticación",
  columnSources: "Orígenes de datos",
  providerSources: "Orígenes de datos",
  providerSourcesHelp:
    "Elige qué leer; cada elección llega al script como un origen.",
  providerSourcesRequired:
    "Elige al menos un origen de datos. Sin ninguno, este Provider no obtiene nada.",
  providerSourcesNone: "Ninguno",
  providerTags: "Etiquetas",
  editorAddTitle: "Añadir un Provider",
  detailsTitle: "Detalles del Provider",
  detailsSettingsTitle: "Configuración",
  providerName: "Nombre",
  providerNameHelp: "El nombre que se muestra en la lista.",
  providerNameFromSession:
    "El nombre del [sso-session]. Cámbialo en el archivo de configuración.",
  saveAndConnect: "Guardar y conectar",
  s3ListAfterConnect:
    "Después de conectar, puedes elegir la cuenta y el conjunto de permisos de una lista.",
  providerKind: "Tipo",
  projectKindHelp:
    "Lee los proyectos de AWS (Builder ID) en los que este navegador ha iniciado sesión.",
  providerEnabled: "Activado",
  providerEnabledHelp:
    "Mientras está desactivado, no se obtiene ni se pasa al script.",
  cancel: "Cancelar",
  stateDisabled: "Desactivado",
  stateSignedOut: "Sin sesión iniciada",
  stateNotFetched: "Aún sin obtener",
  uri: "URL de S3 (s3://bucket/key)",
  uriHelp:
    "Escribe s3://<bucket>/<clave> (también vale https://<bucket>.s3.<region>.amazonaws.com/<clave>).",
  s3Region: "Región del bucket",
  s3RegionHelp: "La región del bucket. De forma predeterminada, sso_region.",
  s3RegionDefaultChoice: (region: string) => `Predeterminada (${region})`,
  s3RegionOther: "Introducir una región",
  s3RegionTyped: "Región",
  bucketRegionElsewhere: (region: string) =>
    `El bucket está en ${region}. Corrige la región y vuelve a guardar.`,
  bucketRegionUnverified:
    "No se pudo confirmar la región del bucket. Revisa el nombre del bucket y la región, y vuelve a guardar.",
  startUrl: "URL de inicio de IAM Identity Center",
  oidcRegion: "Región de OIDC",
  accountId: "ID de cuenta de AWS (12 dígitos)",
  accountIdHelp: "La cuenta que contiene el rol que lee el objeto.",
  roleNameNote: "El conjunto de permisos que lee el objeto.",
  roleName: "Conjunto de permisos",
  accountChoice: "Cuenta de AWS",
  accountChoicePlaceholder: "Elegir una cuenta",
  accountChoiceOther: "Introducir un ID de cuenta",
  s3UrlPerRole: "Usar una URL de S3 para cada conjunto de permisos",
  s3UrlPerRoleNote:
    "Se usa la primera fila que coincide con un conjunto de permisos asignado.",
  s3UrlRowAdd: "Añadir un conjunto de permisos",
  s3UrlsDiffer:
    "Todas las URL de S3 deben usar el mismo bucket y la misma región.",
  roleChoice: "Conjuntos de permisos asignados",
  roleChoicePlaceholder: "Elegir para rellenar el campo de abajo",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Se conecta a ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] del archivo de configuración. Se conecta a ${startUrl} (${region}). Cámbialo allí.`,
  identityCenterSessionHelp:
    "Elige el [sso-session] del archivo de configuración para un IAM Identity Center que aún no se ha añadido.",
  identityCenterMethod: "Método de conexión",
  identityCenterMethodHelp:
    "La sesión del portal es la predeterminada; OIDC sirve para cuando la API del portal no funciona.",
  identityCenterMethodPortal: "Sesión del portal (predeterminado)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Con esta URL de inicio solo funciona OIDC. Para usar la sesión del portal, cambia sso_start_url a la forma app.aws.",
  portalAwaitingSignIn:
    "El portal de acceso de AWS se ha abierto en una ventana nueva. Cuando inicies sesión, la ventana se cierra y la operación continúa.",
  portalSessionRemaining: "Tiempo restante de la sesión del portal",
  portalBroken:
    "La API del portal de acceso de AWS devolvió una respuesta inesperada. Puede que AWS la haya cambiado. Puedes cambiar temporalmente a OIDC.",
  portalSwitchToOidc: "Cambiar temporalmente a OIDC",
  portalSwitchedToOidc:
    "Se ha cambiado a OIDC. Inicia sesión con Conectar. Para volver a la sesión del portal, cambia «Método de conexión» en «Editar ajustes».",
  identityCenterNoSession:
    "No queda ningún sso-session que añadir. Añade primero una sección [sso-session …] al archivo de configuración y actívala.",
  portalTabNotice: (startUrl: string) =>
    `Puedes añadir el portal de IAM Identity Center que tienes abierto (${startUrl}).`,
  portalTabAdd: "Añadir",
  portalTabDismiss: "No añadir",
  portalTabStop: "No volver a mostrar",
  detectOpenPortalsLabel: "Detectar portales de IAM Identity Center abiertos",
  detectOpenPortalsHelp:
    "Ofrece añadir un portal de IAM Identity Center abierto en una pestaña que aún no está configurado.",
  providerCacheMaxAgeLabel: "Minutos hasta volver a obtener la lista",
  providerCacheManual: "Solo manual",
  providerCacheMaxAgeHelp:
    "Al abrir la ventana emergente o esta página, se vuelve a obtener un Provider obtenido hace más tiempo que este.",
  portalTabDialogTitle: "Añadir el portal",
  portalTabDialogMessage: (startUrl: string) =>
    `¿Añadir este portal de IAM Identity Center como Provider y conectarse? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `Se actualizaron ${updated} Provider(s) desde el archivo de configuración.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) usan un sso-session que ya no está en el archivo de configuración. No se borró nada. Vuelve a añadir la sesión o quita el Provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} Provider(s) ya no tienen un [sso-session] en el archivo de configuración. Se conservan, y al guardar uno se vuelve a añadir.`,
  roleNameHelp:
    "Puede contener *, y puedes indicar varios separados por comas.",
  signedInAs: "Sesión iniciada como",
  keyVariables: "Variables para la clave de S3",
  keyVariablesHelp:
    "Se pueden usar en la clave de S3, por ejemplo users/{sso_user_name}/roles.ini.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Su Provider no lee S3 hasta que se corrija.`,
  iniS3ProblemNames: {
    "key-unknown": "Tiene una clave sws_s3_ que la extensión no conoce.",
    "url-invalid": "sws_s3_url no es una URL de S3 (s3://bucket/key).",
    "url-count-differs":
      "sws_s3_url debe tener una sola URL, o una por cada conjunto de permisos de sws_s3_role_name.",
    "urls-differ":
      "Las URL de sws_s3_url deben usar el mismo bucket y la misma región.",
    "region-invalid":
      "La región de S3 no es una desde la que la extensión pueda leer.",
    "profile-retired":
      "sws_s3_profile ya no se lee. Use sws_s3_account_id y sws_s3_role_name en su lugar.",
    "pattern-incomplete":
      "sws_s3_account_id y sws_s3_role_name deben definirse juntos.",
    "pattern-invalid":
      "sws_s3_account_id no es un ID de cuenta de 12 dígitos, o sws_s3_role_name no es una lista separada por comas de hasta 8 nombres de conjuntos de permisos que pueden contener *.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (coincide con ${pattern})`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `Ningún conjunto de permisos asignado coincide con ${patterns}. Asignados: ${candidates}. No se obtiene el objeto de S3.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} coincide con varios conjuntos de permisos: ${candidates}. No se obtiene el objeto de S3.`,
  fetchNoneAssigned: "ninguno",
  fetchNotSet:
    "Sin definir. Edite el proveedor y defina la cuenta y el conjunto de permisos. Hasta entonces no se obtiene el objeto de S3.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contiene ${token}, que no es ninguna de las variables {sso_user_name}, {sso_email} y {sso_attr:<clave>}.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} sws_sources no se usa hasta que se corrija.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources está vacío.",
    "sources-s3-without-url": "sws_sources tiene s3, pero no hay sws_s3_url.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources contiene ${token}, que no es identity-center ni s3.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags contiene ${token}, que no es una etiqueta (letras minúsculas, dígitos, «.», «_» y «-», hasta 32 caracteres). Se ignora.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags tiene más de ${max} etiquetas. El resto se ignora.`,
  iniS3Declared: (session: string) =>
    `Definido por [sso-session ${session}] en el archivo de configuración. Cámbialo allí.`,
  iniWriteBack: (session: string) =>
    `Vinculado a [sso-session ${session}] en el archivo de configuración. Al guardar, también se actualiza allí.`,
  iniWriteBackRefused: (session: string) =>
    `Este cambio no se puede escribir en [sso-session ${session}] del archivo de configuración, así que no se guardó nada.`,
  iniWriteBackFailed: (session: string) =>
    `El cambio se guardó, pero no se pudo actualizar [sso-session ${session}] en el archivo de configuración.`,
  iniSessionNameTaken: (name: string) =>
    `El archivo de configuración ya tiene [sso-session ${name}]. Elige otro nombre.`,
  iniSessionNameUnusable:
    "Este nombre no se puede usar para un [sso-session] en el archivo de configuración. No uses ], # ni ;.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `El archivo de configuración tiene [sso-session ${session}] para otro IAM Identity Center, así que no está vinculado a este Provider.`,
  iniNoticeNameDiffers: (session: string) =>
    `[sso-session ${session}] en el archivo de configuración es para este IAM Identity Center, pero no se usa porque su nombre es distinto.`,
  pendingState: "Esperando para conectar",
  pendingFromManual: (session: string) =>
    `Desde [sso-session ${session}] en el archivo de configuración.`,
  pendingHelp: "Conectar pide acceso y después inicia sesión.",
  iniSettingsWriteBackRefused: (section: string) =>
    `Este cambio no se puede escribir en [${section}] del archivo de configuración, así que no se guardó nada.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `El cambio se guardó, pero no se pudo actualizar [${section}] en el archivo de configuración.`,
  iniSettingsUpdated: (count: number) =>
    `Se actualizaron ${count} regla(s) de etiquetas o ajuste(s) desde el archivo de configuración.`,
  iniTagRulesFull: (count: number, max: number) =>
    `No se añadieron ${count} regla(s) de etiquetas del archivo de configuración porque ya hay ${max} reglas.`,
  iniSettingsProblem: (where: string) =>
    `${where} del archivo de configuración no se usa porque no se reconoce este nombre o este valor.`,
  configFileFilled: (count: number) =>
    `Se añadieron ${count} Provider(s), regla(s) de etiquetas o ajuste(s) al archivo de configuración.`,
  configFileSyncedMark: "Sincronizado",
  configFilePasteKept: (count: number) =>
    `Se conservaron ${count} sección(es) sincronizada(s) al final.`,
  configFilePasteUndo: "Deshacer",
  sessionRemaining: "Tiempo restante de la sesión",
  lastFetch: "Última obtención",
  lastFetchNever: "Nunca se ha obtenido.",
  lastFetchOk: (when: string) => `Correcto ${when}.`,
  lastFetchFailed: (when: string, code: string) => `Fallido ${when} (${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `Fallido ${when}: ${reason} (${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "el servidor respondió con un estado de error; en S3, comprueba que exista un objeto en ese bucket y esa clave",
    ACCESS_DENIED:
      "se denegó el acceso; comprueba que el rol tenga el permiso s3:GetObject. Sin s3:ListBucket, S3 también responde así cuando falta el objeto",
    CONTENT_TYPE_REJECTED:
      "el Content-Type no es de los que se leen como texto (por ejemplo text/plain)",
    CONTENT_LENGTH_REJECTED:
      "el cuerpo es demasiado grande, está comprimido o su tamaño no coincide con Content-Length",
    UTF8_REJECTED: "el cuerpo no es texto UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `El último éxito fue ${when}.`,
  loopback: "URL del servicio local",
  loopbackHelp: "Por ejemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configuración de Session Workspace",
  sectionProvider: "Providers",
  providerSettingsTitle: "Configuración de Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Archivo de configuración",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar con IA",
  sectionEffective: "Configuración efectiva",
  sectionTags: "Etiquetas",
  tagsIntro:
    "Para cada etiqueta, define el color, el peso de orden y cómo aparecen sus perfiles en la lista.",
  tagPreferColorLabel:
    "Que el color de las etiquetas prevalezca sobre el color propio del perfil",
  tagPreferColorHelp:
    "Si está activado, el color de una regla prevalece sobre el color propio del perfil.",
  tagsDetail:
    "La regla coincidente más alta fija el color y el peso de orden de un perfil. Los perfiles con una etiqueta en «Mostrar solo al buscar» aparecen solo al buscar o elegir la etiqueta.",
  tagRulesTitle: "Reglas",
  tagRulesEmpty: "Aún no hay reglas.",
  tagRuleTag: "Etiqueta",
  tagRuleActions: "Acciones",
  tagRuleListed: "Aparición en la lista",
  tagListingNames: {
    always: "Mostrar siempre",
    search: "Mostrar solo al buscar",
  },
  tagRuleColor: "Color",
  tagRuleNoColor: "Sin color",
  tagRuleColorCode: "Código de color",
  tagRuleColorInvalid: "Introduce un código de color como #1a73e8.",
  tagRulePriority: "Peso de orden",
  tagRulePriorityHelp:
    "Se escribe en el archivo de configuración como sws_priority. Déjalo vacío para no asignar peso.",
  tagRulePriorityNone: "Ninguno",
  tagMatch: "Asignar si",
  tagMatchNone: "No automáticamente",
  tagMatchProvider: "Por el nombre del Provider",
  tagFromProvider: (names: string) => `Por el nombre del Provider «${names}».`,
  tagMatchHint:
    "Los roles que cumplen la condición reciben la etiqueta automáticamente. Ejemplo: Account(`*prod*`) && Role(`*Admin*`). * representa cualquier texto, && es y, || es o, ! es no.",
  tagMatchCount: (count: number) => `Roles coincidentes: ${count}`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `Revisa cerca del carácter ${position}. Ejemplo: Account(\`*prod*\`)`,
    function: (position: number) =>
      `El nombre en el carácter ${position} no está disponible. Usa Account o Role.`,
    limit: () =>
      "La condición es demasiado larga o tiene demasiados paréntesis anidados.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${control} de ${tag}`,
  tagRulePriorityInvalid: (limit: number) =>
    `Introduce un número entero de -${limit} a ${limit}.`,
  tagRuleMoveUpFor: (tag: string) => `Subir la regla ${tag}`,
  tagRuleMoveDownFor: (tag: string) => `Bajar la regla ${tag}`,
  tagRuleDelete: "Eliminar",
  tagRuleDeleteFor: (tag: string) => `Eliminar la regla ${tag}`,
  tagRuleReorderFor: (tag: string) => `Reordenar la regla ${tag}`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `Regla ${tag} movida a la posición ${position}.`,
  tagAddLabel: "Nombre de la etiqueta",
  tagAddHelp: "Minúsculas, dígitos, '.', '_' y '-', hasta 32 caracteres.",
  tagAddButton: "Añadir regla",
  tagAddInvalid:
    "El nombre de una etiqueta usa letras minúsculas, dígitos, «.», «_» y «-», hasta 32 caracteres.",
  tagAddDuplicate: (tag: string) => `Ya existe una regla para ${tag}.`,
  tagAddFull: (limit: number) => `Puede haber como máximo ${limit} reglas.`,
  tagProfileCount: "Perfiles",
  tagProfileCountHelp:
    "Cuántos perfiles de la configuración efectiva tienen esta etiqueta.",
  tagAddRuleFor: (tag: string) => `Añadir una regla para ${tag}`,
  optionsMenu: "Secciones de configuración",
  optionsVersion: (version: string) => `Versión ${version}`,
  optionsProposalMark: "Propuesta pendiente",
  sectionAppearance: "General",
  appearanceTitle: "Visualización",
  sectionSession: "Sesiones",
  sectionDiagnostics: "Diagnóstico",
  sessionDetailsIntro:
    "Abre la lista de sesiones abiertas en una ventana aparte.",
  sessionDetailsOpen: "Abrir",
  sectionConsole: "Consola de AWS",
  stateReportTitle: "Compartir el estado de esta extensión",
  stateReportIntro:
    "Al informar de un problema, comparte este texto. Los nombres de perfiles, cuentas, roles y usuarios se sustituyen por nombres provisionales como profile-1, y a un mismo nombre le corresponde siempre el mismo nombre provisional. No incluye credenciales ni tokens.",
  stateReportNames: "Incluir los nombres reales",
  stateReportNamesHint:
    "Incluye nombres de perfiles, ID de cuenta, nombres de roles, y los nombres o correos electrónicos de los usuarios. No lo publiques en un lugar público.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Actualizar",
  stateReportSave: "Guardar en un archivo",
  stateReportProblem: "Informar de un problema",
  stateReportSaved: (name: string) => `Guardado en tus descargas como ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Guardado en tus descargas como ${name}. El nombre está en el portapapeles.`,
  stateReportCopied: "Copiado.",
  stateReportCopyFailed:
    "No se pudo escribir en el portapapeles. Copia el texto del cuadro de abajo.",
  stateReportFailed: "No se pudo leer el estado.",
  themeLabel: "Apariencia",
  themeNames: {
    system: "Igual que el navegador",
    light: "Claro",
    dark: "Oscuro",
  },
  localeLabel: "Idioma",
  localeSystem: "Igual que el navegador",
  lifecycleAutomationLabel: "Automatización de sesiones",
  lifecycleAutomationHelp:
    "Permite que la extensión cierre sesión, reanude las sesiones caducadas y actúe sobre las sesiones de la lista.",
  helpButtonLabel: (name: string) => `Acerca de «${name}»`,
  featureHelp: {
    sameAccountRole:
      "Al elegir otro rol de la misma cuenta, se pregunta si abrirlo junto a la sesión actual o reemplazarla.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Los roles de otras cuentas se abren como sesiones aparte, así que puedes tener varias abiertas. Mientras «${tabGroupingName}» está activado, cada cuenta tiene su propio grupo de pestañas.`,
    tagFilter:
      "Pulsa etiquetas en la parte inferior de la columna izquierda de la ventana emergente para ver solo los perfiles que las tienen todas.",
  },
  consoleEnhancementNames: {
    headerTint: "Teñir la cabecera con el color del perfil",
    quietSignOut: "Conservar la pestaña actual al cerrar sesión",
    japaneseMenuFit:
      "Ajustar el menú de cuenta en japonés (soluciona un fallo de AWS)",
    tabGrouping: "Agrupar las pestañas de la Consola por cuenta",
    sessionChooserNames:
      "Mostrar los nombres de perfil en el selector de sesiones de AWS",
    askBeforeSoleSession:
      "Mostrar el selector de sesiones para los enlaces sin cuenta, aunque solo haya una sesión",
    signedOutDialogGuard:
      "Permanecer en la sesión al cerrar el diálogo de sesión caducada",
    resumePrompt: "Mostrar un botón para reanudar en las páginas caducadas",
  },
  consoleEnhancementHelp: {
    headerTint: "Colorea la cabecera de la consola con el color del perfil.",
    quietSignOut:
      "Abre el selector de sesiones de AWS en una pestaña en segundo plano al cerrar sesión, para que tu página siga abierta.",
    japaneseMenuFit:
      "Ensancha el menú de cuenta de AWS en japonés para que quepa su contenido.",
    tabGrouping:
      "Agrupa las pestañas de la consola por cuenta; los grupos que creaste tú no se tocan.",
    sessionChooserNames:
      "Añade el nombre del perfil a cada tarjeta del selector de sesiones de AWS.",
    askBeforeSoleSession:
      "Al abrir un enlace de la Console sin cuenta, AWS muestra el selector de sesiones aunque solo haya una sesión, en lugar de entrar directamente en ella.",
    signedOutDialogGuard:
      "Hacer clic fuera del diálogo de sesión caducada o pulsar Esc ya no te lleva a otra sesión.",
    resumePrompt:
      "Una página caducada muestra un botón para reanudar el rol; no pasa nada hasta que lo pulsas.",
  },
  sameAccountSwitchingLabel:
    "Cambiar desde una sesión abierta de la misma cuenta",
  sameAccountSwitchingHelp:
    "Sin una sesión de source_profile abierta, el cambio se hace desde la sesión abierta de la misma cuenta.",
  sameAccountEntryLegend: "Cuando eliges otro rol de la misma cuenta",
  sameAccountEntryNames: {
    ask: "Preguntar cada vez",
    add: "Añadir una sesión (como siempre)",
    replace: "Reemplazar la sesión",
  },
  sameAccountEntryHelps: {
    add: "Abre cada rol como su propia sesión.",
    replace: "Cierra la sesión actual, cambia y vuelve a abrir tu página.",
  },
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days === 1 ? "1 día" : `${days} días`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
