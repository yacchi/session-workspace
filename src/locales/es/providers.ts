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
  sourceKindHelp: {
    "identity-center":
      "Lee las cuentas y los roles que tienes asignados en este IAM Identity Center. No tiene ajustes.",
    s3: "Lee un objeto de configuración de S3. Indica su URL de S3 más abajo.",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "No se puede acceder a AWS",
    expired: "Caducado",
    "not-connected": "No conectado",
  },
  providersIntro:
    "Los Providers obtienen la configuración para el script. Cada Provider activado se pasa al script como un origen. El archivo de configuración no es un Provider y tiene su propia entrada en el menú.",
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
  refreshAllHelp:
    "Obtiene de todos los Providers activados y vuelve a ejecutar el script. Cada fila muestra su propio resultado.",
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
  providerTooLarge:
    "La lista de Providers es demasiado grande para sincronizarse. Acorta los nombres, las claves de S3 o las URL de inicio, o quita un Provider.",
  columnName: "Nombre",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticación",
  columnSources: "Orígenes de datos",
  providerSources: "Orígenes de datos",
  providerSourcesHelp:
    "Lo que se obtiene de esta conexión. Si eliges ambos, el script recibe dos orígenes de este Provider.",
  providerSourcesRequired:
    "Elige al menos un origen de datos. Sin ninguno, este Provider no obtiene nada.",
  providerSourcesNone: "Ninguno",
  providerTags: "Etiquetas",
  providerTagsHelp:
    "Separadas por comas. Todos los perfiles de este Provider reciben estas etiquetas. Las reglas de la sección Etiquetas deciden qué hacen.",
  providerTagsTooMany: (max: number) =>
    `Un Provider puede tener como máximo ${max} etiquetas.`,
  editorAddTitle: "Añadir un Provider",
  detailsTitle: "Detalles del Provider",
  detailsSettingsTitle: "Configuración",
  providerName: "Nombre",
  providerNameHelp:
    "El nombre que se muestra en la lista. Al cambiarlo se conservan el inicio de sesión y los datos obtenidos.",
  providerKind: "Tipo",
  providerKindHelp:
    "S3 inicia sesión con IAM Identity Center. Un servicio local es un endpoint HTTP en 127.0.0.1.",
  projectKindHelp:
    "Lee los Proyectos de AWS (Builder ID) en los que este navegador ha iniciado sesión. No se guarda ningún token. Un navegador solo puede tener uno, y siempre se llama «Proyectos de AWS». Obtiene una vez al guardarlo.",
  providerEnabled: "Activado",
  providerEnabledHelp:
    "Un Provider desactivado conserva sus ajustes, pero no se obtiene ni se pasa al script.",
  cancel: "Cancelar",
  stateDisabled: "Desactivado",
  stateSignedOut: "Sin sesión iniciada",
  stateNotFetched: "Aún sin obtener",
  uri: "URL de S3 (s3://bucket/key)",
  uriHelp:
    "El objeto de configuración, como s3://<bucket>/<key> o https://<bucket>.s3.<region>.amazonaws.com/<key>. Al guardar, solo se pide acceso al host regional de ese bucket.",
  s3Region: "Región del bucket",
  s3RegionHelp:
    "La región en la que está el bucket. De forma predeterminada, el sso_region del sso-session. Con una URL https://<bucket>.s3.<region>.amazonaws.com/<key>, se usa la región de la URL.",
  bucketRegionElsewhere: (region: string) =>
    `El bucket está en ${region}. Corrige la región y vuelve a guardar.`,
  bucketRegionUnverified:
    "No se pudo confirmar la región del bucket. Revisa el nombre del bucket y la región, y vuelve a guardar.",
  startUrl: "URL de inicio de IAM Identity Center",
  startUrlHelp: "Por ejemplo https://example.awsapps.com/start",
  oidcRegion: "Región de OIDC",
  oidcRegionHelp:
    "Región de la instancia de IAM Identity Center, por ejemplo ap-northeast-1.",
  accountId: "ID de cuenta de AWS (12 dígitos)",
  accountIdHelp: "La cuenta que contiene el rol que lee el objeto.",
  roleName: "Nombre del rol",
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
    "Elige entre las secciones [sso-session …] del archivo de configuración. No se muestran las sesiones cuyo IAM Identity Center ya se ha añadido.",
  identityCenterMethod: "Método de conexión",
  identityCenterMethodHelp:
    "La sesión del portal usa el inicio de sesión de tu navegador en el portal de acceso de AWS; la extensión no guarda ningún token. OIDC también usa el inicio de sesión de tu navegador en IAM Identity Center y solo guarda el registro del cliente y un token de acceso de una hora, sin token de actualización. Cuando el token caduca, tu siguiente acción vuelve a abrir la ventana de aprobación, que se cierra sola mientras sigas con la sesión iniciada. Si la API del portal deja de funcionar, puedes cambiar temporalmente a OIDC.",
  identityCenterMethodPortal: "Sesión del portal (predeterminado)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Esta URL de inicio tiene la forma awsapps.com, así que solo está disponible OIDC. Para usar la sesión del portal, cambia sso_start_url en el archivo de configuración a la forma app.aws (https://ssoins-….portal.<region>.app.aws). Encontrarás esa URL en sso_start_url de ~/.aws/config o en los ajustes de la consola de IAM Identity Center.",
  identityCenterPortalUnavailable:
    "La sesión del portal necesita una URL de inicio de la forma app.aws (https://ssoins-….portal.<region>.app.aws).",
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
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `Un ajuste anterior usa directamente la cuenta ${accountId} y el rol ${roleName}. Al elegir un perfil, se sustituye.`,
  providersRefreshed: (updated: string) =>
    `Se actualizaron ${updated} Provider(s) desde el archivo de configuración.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) usan un sso-session que ya no está en el archivo de configuración. No se borró nada. Vuelve a añadir la sesión o quita el Provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} Provider(s) ya no tienen un [sso-session] en el archivo de configuración. Se conservan, y al guardar uno se vuelve a añadir.`,
  fetchProfile: "Perfil desde el que leer",
  fetchProfileHelp:
    "El nombre de un [profile …] del archivo de configuración. El perfil puede usar un rol que no sea un conjunto de permisos. Es obligatorio para leer de S3. Mientras esté vacío, un Provider cuya cuenta y rol se definieron con una versión anterior sigue usándolos.",
  roleNameHelp:
    "Nombre del conjunto de permisos de IAM Identity Center. Necesita acceso de lectura al objeto.",
  signedInAs: "Sesión iniciada como",
  keyVariables: "Variables para la clave de S3",
  keyVariablesHelp:
    "Úsalas en la clave de la URL de S3, por ejemplo users/{sso_user_name}/roles.ini. Cada obtención las sustituye por los valores del usuario que ha iniciado sesión.",
  copyAsIni: "Copiar como INI",
  copyAllAsIni: "Copiar todo como INI",
  iniCopied:
    "Copiado como INI. Pégalo en el archivo de configuración y actívalo. Las reglas de etiquetas y los ajustes se aplican al activarlo; un Provider nuevo espera hasta que pulses Conectar.",
  iniCopyFailed: "No se pudo escribir en el portapapeles.",
  iniNothingToCopy: "Nada de aquí se puede escribir como INI.",
  iniPasteCaution:
    "Pega esto en el archivo de configuración de esta extensión, no en ~/.aws/config. Allí, herramientas como AWS Extend Switch Roles y el AWS SDK for Java pueden leer sus secciones [sws-…] como perfiles, o avisar o fallar.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: solo los Providers de IAM Identity Center se pueden escribir como INI, así que se omitió.`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: su objeto S3 se lee con una cuenta y un rol, no con un perfil, así que no se escribe sws_s3_profile. Añádelo a [sso-session ${session}] antes de pegar.`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: el método de conexión no se escribe. Un Provider añadido desde [sso-session ${session}] empieza con el método predeterminado.`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: se escribe como [sso-session ${session}], así que un Provider añadido desde él se llama ${session}.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Su Provider no lee S3 hasta que se corrija.`,
  iniS3ProblemNames: {
    "key-unknown": "Tiene una clave sws_s3_ que la extensión no conoce.",
    "url-invalid": "sws_s3_url no es una URL de S3 (s3://bucket/key).",
    "region-invalid":
      "La región de S3 no es una desde la que la extensión pueda leer.",
    "profile-missing": "Falta sws_s3_profile.",
    "profile-unresolved":
      "sws_s3_profile no nombra ningún perfil que llegue a un conjunto de permisos.",
  },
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
  pendingHelp:
    "Conectar pide acceso a su IAM Identity Center y a su bucket de S3, y después inicia sesión. No se guarda ni se obtiene nada hasta que lo permitas.",
  pendingHelpIdentityCenter:
    "Conectar pide acceso a su IAM Identity Center y después inicia sesión. No se guarda ni se obtiene nada hasta que lo permitas.",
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
  lastFetchLocal: "Registrado solo en este navegador. No se sincroniza.",
  loopback: "URL del servicio local",
  loopbackHelp: "Por ejemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configuración de Session Workspace",
  optionsIntro:
    "Gestiona aquí los Providers, el archivo de configuración y el registro de diagnóstico. La ventana emergente solo muestra el estado de la conexión y las acciones.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Archivo de configuración",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar con IA",
  sectionEffective: "Configuración efectiva",
  sectionTags: "Etiquetas",
  tagsIntro:
    "Las reglas se aplican de arriba abajo. Entre las reglas que coinciden con las etiquetas de un perfil, la que está más arriba define su color y su peso de orden. Los valores color y sws_priority propios de un perfil prevalecen sobre todas las reglas.",
  tagRulesTitle: "Reglas",
  tagRulesEmpty:
    "Todavía no hay reglas. Elige una etiqueta de la lista de abajo o escribe un nombre de etiqueta para añadir una.",
  tagRuleListed: "Aparición en la lista",
  tagListingNames: {
    always: "Mostrar siempre",
    search: "Mostrar solo al buscar",
  },
  tagRuleListedSearchHint:
    "Los perfiles con esta etiqueta no aparecen en la lista de la ventana emergente hasta que busques o elijas la etiqueta en la ventana emergente.",
  tagRuleColor: "Color",
  tagRuleNoColor: "Sin color",
  tagRulePriority: "Peso de orden (sws_priority)",
  tagRulePriorityHelp: "Déjalo vacío para no asignar peso.",
  tagRulePriorityInvalid: (limit: number) =>
    `Introduce un número entero de -${limit} a ${limit}.`,
  tagRuleMoveUp: "Subir",
  tagRuleMoveUpFor: (tag: string) => `Subir la regla ${tag}`,
  tagRuleMoveDown: "Bajar",
  tagRuleMoveDownFor: (tag: string) => `Bajar la regla ${tag}`,
  tagRuleDelete: "Eliminar",
  tagRuleDeleteFor: (tag: string) => `Eliminar la regla ${tag}`,
  tagAddLabel: "Nombre de la etiqueta",
  tagAddHelp:
    "Letras minúsculas, dígitos, «.», «_» y «-», hasta 32 caracteres. Una regla nueva empieza como «Mostrar siempre».",
  tagAddButton: "Añadir regla",
  tagAddInvalid:
    "El nombre de una etiqueta usa letras minúsculas, dígitos, «.», «_» y «-», hasta 32 caracteres.",
  tagAddDuplicate: (tag: string) => `Ya existe una regla para ${tag}.`,
  tagAddFull: (limit: number) => `Puede haber como máximo ${limit} reglas.`,
  tagsInConfigTitle: "Etiquetas presentes en la configuración",
  tagsInConfigHelp:
    "Las etiquetas de los perfiles de la configuración efectiva, con el número de perfiles que tiene cada una. Puedes añadir una regla para cualquier etiqueta.",
  tagsInConfigEmpty:
    "Todavía no hay etiquetas en la configuración. Escríbelas en el sws_tags de un perfil y aparecerán aquí.",
  tagCount: (count: number) =>
    `${count} ${count === 1 ? "perfil" : "perfiles"}`,
  tagHasRule: "Tiene regla",
  tagAddRuleFor: (tag: string) => `Añadir una regla para ${tag}`,
  optionsMenu: "Secciones de configuración",
  optionsProposalMark: "Propuesta pendiente",
  sectionAppearance: "General",
  appearanceTitle: "Visualización",
  appearanceIntro:
    "Aspecto de esta página de configuración y de la ventana emergente.",
  sectionSession: "Sesiones",
  sessionIntro: "Cómo se crean y se mantienen las sesiones al cambiar de rol.",
  sectionConsole: "Consola de AWS",
  stateReportTitle: "Compartir el estado de esta extensión",
  stateReportIntro:
    "Pégalo al informar de un problema. Incluye tal cual los nombres de los perfiles, los ID de cuenta y los nombres de rol. No incluye credenciales ni tokens.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Actualizar",
  stateReportSave: "Guardar en un archivo",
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
    "Mantiene automáticamente la sesión de un rol cambiado y la renueva antes de que caduque. Si está desactivado, las sesiones solo se renuevan y se mantienen cuando lo pides.",
  detailsSummary: "Más detalles",
  consoleEnhancementsLabel: "Cambios en la Consola de AWS",
  consoleEnhancementsHelp:
    "Cambios que esta extensión hace en las páginas de la Consola de AWS. Puedes desactivar cada uno.",
  consoleEnhancementNames: {
    headerTint: "Teñir la cabecera con el color del perfil",
    quietSignOut: "Conservar la pestaña actual al cerrar sesión",
    renewalNotice:
      "Mostrar un aviso cuando una sesión se renueve en segundo plano",
    japaneseMenuFit:
      "Ajustar el menú de cuenta en japonés (soluciona un fallo de AWS)",
    tabGrouping: "Agrupar las pestañas de la Consola por cuenta",
    sessionChooserNames:
      "Mostrar los nombres de perfil en el selector de sesiones de AWS",
    signedOutDialogGuard:
      "Permanecer en la sesión al cerrar el diálogo de sesión caducada",
    resumePrompt: "Mostrar un botón para reanudar en las páginas caducadas",
  },
  consoleEnhancementHelp: {
    headerTint: "Si el perfil tiene color, la cabecera de la Consola lo usa.",
    quietSignOut:
      "AWS abre su selector de sesiones después de cada cierre de sesión. Si está activado, esto ocurre en una pestaña en segundo plano y la página en la que estás sigue abierta.",
    renewalNotice:
      "La renovación de una sesión no cambia nada en la página. Si está activado, la página muestra un aviso de que la sesión se ha renovado.",
    japaneseMenuFit:
      "En japonés, el menú de cuenta de AWS es más ancho que su recuadro, así que los botones del borde no se pueden alcanzar sin desplazarse. Si está activado, el menú se ensancha para que quepa.",
    tabGrouping:
      "Agrupa las pestañas de la Consola por cuenta, con el nombre de aws_account_name o, si no existe, con el alias de cuenta de AWS. Las cuentas que no tienen ninguno de los dos no se agrupan.",
    sessionChooserNames:
      "El selector de sesiones de AWS muestra las sesiones por ID de cuenta y rol. Esto añade el nombre del perfil al principio de cada tarjeta y no cambia nada más.",
    signedOutDialogGuard:
      "Cuando una sesión caduca, AWS muestra un diálogo. Hacer clic fuera de él o pulsar Esc pasa la pestaña a otra sesión abierta sin preguntar. Si está activado, eso no hace nada. El botón de inicio de sesión del diálogo recarga la misma página.",
    resumePrompt:
      "Muestra el botón «Reanudar este rol» en una página cuya sesión ha caducado. Si está desactivado, puedes reanudar igualmente desde la ventana emergente.",
  },
  consoleEnhancementDetail: {
    renewalNotice: "El aviso está para que recuerdes que las sesiones caducan.",
    japaneseMenuFit:
      "Desactivado por defecto porque cambia el menú de la propia AWS, no algo que haya añadido esta extensión.",
    tabGrouping: "Las pestañas de los grupos que creaste tú no se mueven.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Cambiar desde una sesión abierta de la misma cuenta",
  sameAccountSwitchingHelp:
    "Si la sesión de source_profile no está abierta, pero hay exactamente una sesión abierta en la misma cuenta, el cambio se hace desde esa.",
  sameAccountSwitchingDetail:
    "~/.aws/config indica que a un role_arn se llega desde su source_profile, y por defecto el cambio se envía desde ahí. Esto no concede nada: la petición es la misma que haría la página de cambio de rol de la Consola, y la política de confianza decide igual. Solo cambia cuál de tus sesiones la envía.",
  sameAccountEntryLegend: "Cuando eliges otro rol de la misma cuenta",
  sameAccountEntryHelp:
    "Qué pasa cuando eliges un rol de la misma cuenta que la pestaña actual. Elegir un rol de otra cuenta sigue añadiendo una sesión.",
  sameAccountEntryNames: {
    ask: "Preguntar cada vez",
    add: "Añadir una sesión (como siempre)",
    replace: "Reemplazar la sesión",
  },
  sameAccountEntryHelps: {
    ask: "Elige entre añadir y reemplazar cada vez. Es el predeterminado.",
    add: "Lo predeterminado en AWS. Cada rol se abre como una sesión propia con su propia URL, así que tienes una sesión más.",
    replace:
      "Cierra la sesión actual, cambia y abre la misma página en la nueva sesión. La ruta se conserva y el número de sesiones no cambia.",
  },
  sameAccountEntryDetail: {
    ask: "Reemplazar cierra una sesión, así que no debería ocurrir sin preguntar.",
    replace:
      "El cambio sigue partiendo de la sesión de origen, así que los roles no necesitan confiar entre sí.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days === 1 ? "1 día" : `${days} días`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
