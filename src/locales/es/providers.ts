import type { ProvidersCopy } from "../en/providers";

export const providersCopyEs: ProvidersCopy = {
  select: "Provider sobre el que actuar",
  selectHelp: "El Provider al que se aplican Conectar, Obtener y Desconectar.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Servicio local nativo",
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
      "Lee las cuentas y los roles asignados en el IAM Identity Center a través del que esta conexión se autoriza. No tiene ajustes propios.",
    s3: "Lee un objeto de configuración de S3. La dirección que lee se indica más abajo.",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "No se puede acceder a AWS",
    expired: "Caducado",
    "not-connected": "No conectado",
  },
  providersIntro:
    "Los Providers de configuración definidos. Cada Provider activado aporta exactamente un origen de datos al script. La configuración manual tiene su propia entrada en el menú.",
  providersEmpty: "Todavía no hay Providers configurados.",
  providersUnreadable:
    "No se pudo leer la lista de Providers. No se ha borrado nada.",
  providersNone: "No hay ningún Provider configurado.",
  providerAdd: "Añadir Provider",
  providerRemove: "Quitar",
  providerRemoveTitle: "Quitar Provider",
  providerRemoveConfirm: (name: string) =>
    `¿Quitar el Provider «${name}»? Su autorización y los datos obtenidos se quitan con él.`,
  rowDetails: "Detalles",
  rowEnable: "Activar",
  rowRunning: "En curso",
  rowSignIn: "Iniciar sesión",
  listStatusScope: "Lista de Providers:",
  refreshAll: "Obtener todos",
  refreshAllHelp:
    "Obtiene todos los Providers activados y vuelve a ejecutar el script. Cada Provider indica su propio resultado en su fila.",
  refreshRunning: "Obteniendo…",
  refreshSkipped: "Omitido: desactivado.",
  refreshNone:
    "No hay ningún Provider activado que actualizar. Activa primero uno.",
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
      parts.push(
        `Fallidos: ${result.failed} — cada fallo se indica en su propia fila.`,
      );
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
    "Esta edición tiene cambios sin guardar. ¿Descartarlos y volver a los detalles?",
  discardKeep: "Seguir editando",
  discardConfirm: "Descartar cambios",
  providerTooLarge:
    "La lista de Providers superaría el tamaño que se puede sincronizar. Acorta los nombres, las claves de S3 o las URL de inicio, o quita un Provider.",
  columnName: "Nombre",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticación",
  columnSources: "Orígenes de datos",
  providerSources: "Orígenes de datos",
  providerSourcesHelp:
    "Lo que lee esta conexión. Cada origen que actives aporta una entrada al script, así que una conexión con ambos aporta dos.",
  providerSourcesRequired:
    "Elige al menos un origen de datos. Una conexión que no lee nada no obtiene nada.",
  providerSourcesNone: "Ninguno",
  editorAddTitle: "Añadir un Provider",
  detailsTitle: "Detalles del Provider",
  detailsSettingsTitle: "Configuración",
  providerName: "Nombre",
  providerNameHelp:
    "El nombre que se muestra en la lista. Cambiar el nombre de un Provider nunca le quita su autorización ni sus datos obtenidos.",
  providerKind: "Tipo",
  providerKindHelp:
    "S3 se autoriza mediante IAM Identity Center. Un servicio local nativo es un endpoint HTTP en 127.0.0.1.",
  projectKindHelp:
    "Lee los Proyectos de AWS (Builder ID) en los que este navegador ha iniciado sesión. No guarda ningún token. El navegador admite como máximo uno, con el nombre fijo «Proyectos de AWS». Al guardarlo se obtiene la configuración de inmediato.",
  providerEnabled: "Activado",
  providerEnabledHelp:
    "Un Provider desactivado conserva su definición, pero nunca se obtiene su configuración ni llega al script.",
  cancel: "Cancelar",
  stateDisabled: "Desactivado",
  stateSignedOut: "Sin sesión iniciada",
  stateNotFetched: "Aún sin obtener",
  uri: "URI de S3 (s3://bucket/key)",
  uriHelp:
    "La ubicación exacta del objeto de configuración, como s3://<bucket>/<key> o https://<bucket>.s3.<region>.amazonaws.com/<key>. Al guardar, solo se pide permiso para el host regional del bucket.",
  s3Region: "Región del bucket",
  s3RegionHelp:
    "La región en la que está el bucket. Empieza con el sso_region del sso-session. Cuando la ubicación de S3 se da como https://<bucket>.s3.<region>.amazonaws.com/<key>, se usa la región de esa URL.",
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
    `[sso-session ${sessionName}] de la configuración manual. Se conecta a ${startUrl} (${region}). Cámbialo allí.`,
  identityCenterSessionHelp:
    "Se elige entre las secciones [sso-session …] de la configuración manual. No se muestran las sesiones cuyo IAM Identity Center ya se ha añadido.",
  identityCenterMethod: "Método de conexión",
  identityCenterMethodHelp:
    "La sesión del portal toma prestada la sesión del portal de acceso de AWS que tu navegador ya tiene; la extensión no guarda ningún token. OIDC también toma prestado el inicio de sesión de IAM Identity Center del navegador. Solo guarda el registro del cliente y un token de acceso de una hora, y ningún token de actualización. Cuando el token ha caducado, tu siguiente acción vuelve a abrir la ventana de aprobación, que se cierra sola mientras dure ese inicio de sesión. Si la API del portal deja de funcionar, puedes cambiar temporalmente a OIDC.",
  identityCenterMethodPortal: "Sesión del portal (predeterminado)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Esta URL de inicio tiene la forma awsapps.com, así que solo está disponible OIDC. Para usar la sesión del portal, pon en sso_start_url de la configuración manual la forma app.aws (https://ssoins-….portal.<region>.app.aws). Puedes comprobar esa URL en sso_start_url de ~/.aws/config o en los ajustes de la consola de IAM Identity Center.",
  identityCenterPortalUnavailable:
    "La sesión del portal funciona con una URL de inicio de la forma app.aws (https://ssoins-….portal.<region>.app.aws).",
  portalAwaitingSignIn:
    "Se ha abierto el portal de acceso de AWS en una ventana aparte. Cuando inicies sesión, la ventana se cierra sola y la operación continúa.",
  portalSessionRemaining: "Tiempo restante de la sesión del portal",
  portalBroken:
    "La API del portal de acceso de AWS devolvió una respuesta distinta de la esperada. Puede que haya dejado de funcionar tras un cambio en AWS. Puedes cambiar temporalmente al método OIDC.",
  portalSwitchToOidc: "Cambiar temporalmente a OIDC",
  portalSwitchedToOidc:
    "Se ha cambiado al método OIDC. Inicia sesión con Conectar. Para volver a la sesión del portal, elige de nuevo «Método de conexión» en la edición de detalles.",
  identityCenterNoSession:
    "No queda ningún sso-session que añadir. Escribe uno en la configuración manual y actívalo primero.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `Un ajuste anterior apunta directamente a la cuenta ${accountId} y al rol ${roleName}. Al elegir un perfil, se sustituye.`,
  providersRefreshed: (updated: string) =>
    `Se actualizaron ${updated} Provider(s) desde la configuración manual.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} Provider(s) indican un sso-session que la configuración manual ya no tiene. No se borró nada: vuelve a poner la sesión o quita el Provider.`,
  fetchProfile: "Perfil desde el que leer",
  fetchProfileHelp:
    "El nombre de un [profile …] de la configuración manual. Un rol que no es un conjunto de permisos se alcanza por la cadena que describe ese perfil. Es obligatorio para leer S3. Un Provider cuya cuenta y rol se definieron con una versión anterior sigue usándolos mientras este campo esté vacío.",
  roleNameHelp:
    "Nombre del conjunto de permisos de IAM Identity Center; necesita permiso de lectura sobre el objeto.",
  signedInAs: "Sesión iniciada como",
  keyVariables: "Variables para la clave de S3",
  keyVariablesHelp:
    "Escribe una en la clave de la dirección S3, por ejemplo users/{sso_user_name}/roles.ini. Cada obtención la rellena con el valor de esta conexión.",
  resolvedKey: "Clave de S3 que se lee",
  resolvedKeyUnavailable:
    "Aún no se puede completar. Conéctate o revisa las variables de la clave.",
  copyAsIni: "Copiar como INI",
  copyAllAsIni: "Copiar todo como INI",
  iniCopied:
    "Copiado como INI. Pégalo en la configuración manual y actívalo. Nada surte efecto hasta que pulses Conectar o Importar allí.",
  iniCopyFailed: "No se pudo escribir en el portapapeles.",
  iniNothingToCopy: "Nada de aquí se puede escribir como INI.",
  iniPasteCaution:
    "Este texto es para la configuración manual de esta extensión. En ~/.aws/config, algunas herramientas y SDK, como AWS Extend Switch Roles y el AWS SDK for Java, toman sus secciones [sws-…] como perfiles o avisan o fallan con ellas.",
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
      `${provider}: su objeto S3 se lee como cuenta y rol y no como perfil, así que no se escribe sws_s3_profile. Añádelo a [sso-session ${session}] antes de pegar.`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: el método de conexión no se escribe; un Provider añadido desde [sso-session ${session}] empieza con el método predeterminado.`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: un Provider añadido desde [sso-session ${session}] también lee la API de Identity Center.`,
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
    "url-invalid": "sws_s3_url no es una dirección S3 (s3://bucket/key).",
    "region-invalid":
      "La región de S3 no es una región desde la que la extensión pueda leer.",
    "profile-missing": "Falta sws_s3_profile.",
    "profile-unresolved":
      "sws_s3_profile no nombra ningún perfil que llegue a un conjunto de permisos.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contiene ${token}, que no es ninguna de las variables {sso_user_name}, {sso_email} y {sso_attr:<clave>}.`,
  iniS3Declared: (session: string) =>
    `Definido por [sso-session ${session}] en la configuración manual. Cámbialo allí.`,
  pendingState: "Esperando para conectar",
  pendingFromManual: (session: string) =>
    `Desde [sso-session ${session}] en la configuración manual.`,
  pendingHelp:
    "Conectar pide acceso a su IAM Identity Center y a su bucket de S3, y después inicia sesión. No se guarda ni se obtiene nada antes de que lo permitas.",
  settingsImportTitle:
    "Reglas de etiquetas y ajustes en la configuración manual",
  settingsImportIntro:
    "La configuración manual tiene reglas de etiquetas o ajustes distintos de los tuyos. No cambia nada hasta que los importes.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} → ${after}`,
  settingsImportNone: "Sin definir",
  settingsImportAction: "Importar",
  settingsImportProblem: (where: string) =>
    `${where} no se importa: la extensión no conoce este nombre o este valor.`,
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
      "se denegó el acceso; comprueba que el rol pueda leer el objeto (s3:GetObject). Sin s3:ListBucket, S3 también responde así cuando falta el objeto",
    CONTENT_TYPE_REJECTED:
      "el Content-Type no es de los que se leen como texto (por ejemplo text/plain)",
    CONTENT_LENGTH_REJECTED:
      "el cuerpo es demasiado grande, está comprimido o no tiene la longitud que declaró",
    UTF8_REJECTED: "el cuerpo no es texto UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `El último éxito fue ${when}.`,
  lastFetchLocal: "Registrado solo en este navegador; no se sincroniza.",
  loopback: "URL del servicio local",
  loopbackHelp: "Por ejemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configuración de Session Workspace",
  optionsIntro:
    "Gestiona aquí el Provider de configuración, la configuración manual y el registro de diagnóstico. La ventana emergente solo muestra el estado de la conexión y las acciones.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Configuración manual",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar con IA",
  sectionEffective: "Configuración efectiva",
  sectionTags: "Etiquetas",
  tagsIntro:
    "Ajustes de las etiquetas. Las reglas se leen de arriba abajo: entre las reglas que coinciden con las etiquetas de un perfil, la que está más arriba en la lista define su color y su peso de orden. El color propio de un perfil (color) y su sws_priority prevalecen sobre todas las reglas.",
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
    "Las etiquetas que llevan los perfiles de la configuración efectiva, con el número de perfiles que lleva cada una. Una etiqueta sin regla todavía puede recibir una.",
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
  sessionIntro: "Cómo se crea y se mantiene una sesión al cambiar de rol.",
  sectionConsole: "Consola de AWS",
  stateReportTitle: "Compartir el estado de esta extensión",
  stateReportIntro:
    "Pégalo al informar de un fallo. Incluye tal cual los nombres de tus perfiles, los números de cuenta y los nombres de rol. No incluye credenciales ni tokens.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Volver a leer",
  stateReportSave: "Guardar en un archivo",
  stateReportSaved: (name: string) => `Guardado en tus descargas como ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Guardado en tus descargas como ${name}. El nombre está en el portapapeles.`,
  stateReportCopied: "Copiado.",
  stateReportCopyFailed:
    "No se pudo escribir en el portapapeles. Cópialo a mano desde el cuadro de abajo.",
  stateReportFailed: "No se pudo leer el estado.",
  themeLabel: "Apariencia",
  themeNames: {
    system: "Según el navegador",
    light: "Claro",
    dark: "Oscuro",
  },
  localeLabel: "Idioma",
  localeSystem: "Igual que el navegador",
  lifecycleAutomationLabel: "Automatización de sesiones",
  lifecycleAutomationHelp:
    "Mantiene por sí sola la sesión de un rol cambiado y la renueva antes de que caduque. Si está desactivado, la renovación y la continuidad de la sesión solo se hacen cuando lo pides.",
  detailsSummary: "Más detalles",
  consoleEnhancementsLabel: "Cambios en la Consola de AWS",
  consoleEnhancementsHelp:
    "Cambios que esta extensión hace en las propias páginas de la Consola de AWS. Cada uno se puede desactivar por separado.",
  consoleEnhancementNames: {
    headerTint: "Teñir la cabecera con el color del perfil",
    quietSignOut: "Cerrar sesión sin quitar la pestaña que estás leyendo",
    renewalNotice: "Avisar cuando una sesión se haya renovado en segundo plano",
    japaneseMenuFit:
      "Permitir que el menú de cuenta se ajuste a su contenido con la Consola en japonés (evita un fallo de AWS)",
    tabGrouping:
      "Agrupar las pestañas de la Consola en los grupos de pestañas de Chrome",
    sessionChooserNames:
      "Mostrar el nombre del perfil en el selector de sesiones de AWS",
    signedOutDialogGuard:
      "No cambiar la pestaña a otra sesión al cerrar el diálogo de sesión caducada",
    resumePrompt: "Mostrar un botón para reanudar en las páginas caducadas",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Si el perfil de destino tiene color, tiñe con él la cabecera de la Consola.",
    quietSignOut:
      "AWS termina cada cierre de sesión en su selector de sesiones. Con esto activado, eso ocurre en una pestaña en segundo plano y la página que leías se queda donde está.",
    renewalNotice:
      "La renovación en sí no se ve: nada cambia en la página y la pestaña ya está en la nueva sesión.",
    japaneseMenuFit:
      "Con la Consola en japonés, el menú de cuenta de AWS se sale de su propio ancho y los botones de su borde no se pueden alcanzar sin desplazarlo. Activando esto, ese elemento puede crecer hasta el ancho de su contenido.",
    tabGrouping:
      "Con varias sesiones abiertas, la barra de pestañas no indica qué pestaña es de qué cuenta. Esto las agrupa por cuenta, con el nombre de aws_account_name o, si no existe, con el alias de cuenta de AWS. Una cuenta sin ninguno no se agrupa. Desactivado por defecto.",
    sessionChooserNames:
      "El selector de AWS muestra las sesiones por número de cuenta, en grupos de cuatro, y por rol. El nombre con el que las recuerdas es el del perfil, así que se añade al principio de cada tarjeta. No se cambia nada de lo que puso AWS.",
    signedOutDialogGuard:
      "Cuando una sesión caduca, AWS muestra un diálogo; si lo cierras haciendo clic fuera o pulsando Esc, la pestaña pasa a otra sesión activa sin preguntar. Con esto activado, esos cierres no hacen nada. El botón de inicio de sesión del diálogo recarga la página, así que el selector de sesiones de AWS decide.",
    resumePrompt:
      "Muestra un botón para reanudar en una página cuya sesión ha caducado. Si está desactivado, la caducidad se sigue registrando, así que la ventana emergente de la extensión puede reanudar la sesión.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Ser invisible es el motivo para avisar: en silencio, uno acabaría creyendo que las consolas de AWS no caducan, y lo descubriría en el primer navegador sin esta extensión.",
    japaneseMenuFit:
      "Está desactivado por defecto porque lo que corrige es el propio marcado de AWS: todo lo demás de esta lista solo toca lo que esta extensión ha puesto en la página. El desbordamiento se midió sin ninguna extensión instalada. No da ningún tamaño, solo relaja un límite, así que el día que AWS corrija el diseño, esto deja de importar en lugar de empezar a interferir.",
    tabGrouping:
      "Está desactivado por defecto porque aquello a lo que accede es el navegador y no una página. La barra de pestañas es un espacio propio de quien la usa, ordenado por esa persona y compartido con todas las demás pestañas abiertas, y reordenarla para alguien que no lo pidió es una licencia mayor que cualquier otra cosa de aquí. El nombre se decide siempre por cuenta, lo que impide que el número de grupos supere nunca el de cuentas abiertas. Cuando dos perfiles de una misma cuenta no coinciden en el nombre, no se elige ninguno y la cuenta no se agrupa. Una pestaña dentro de un grupo que creó esa persona no se mueve. Una pestaña en un grupo que nombró esta función se vuelve a colocar cuando su sesión pasa a otra cuenta: si se quedara a medio colocar, la barra de pestañas empezaría a decir algo falso sobre ella. Una pestaña arrastrada a otra ventana se vuelve a poner en su grupo, porque Chrome la sacó del grupo al moverla.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Cambiar desde una sesión abierta de la misma cuenta",
  sameAccountSwitchingHelp:
    "Cuando el source_profile declarado no está abierto y hay exactamente una sesión abierta en la cuenta del destino, el cambio se envía desde esa. Así, pasar de ReadOnly a Admin dentro de una cuenta funciona tal como cabría esperar.",
  sameAccountSwitchingDetail:
    "~/.aws/config indica que a un role_arn se llega desde su source_profile, y por defecto el cambio se envía desde ahí. Esto no concede nada: la petición es la misma que haría la página de cambio de rol de la Consola, y la política de confianza decide igual. Solo cambia cuál de tus sesiones la envía.",
  sameAccountEntryLegend: "Elegir un rol de la cuenta que ya está en pantalla",
  sameAccountEntryHelp:
    "Qué pasa cuando el rol que eliges pertenece a la misma cuenta que la pestaña que tienes delante. Elegir otra cuenta siempre añade una sesión, como antes.",
  sameAccountEntryNames: {
    ask: "Preguntar cada vez",
    add: "Añadir una sesión (como antes)",
    replace: "Reemplazar la sesión",
  },
  sameAccountEntryHelps: {
    ask: "Elige entre añadir o reemplazar en el momento en que importa. Es el predeterminado.",
    add: "Lo que hace prism por sí solo. Cada rol recibe una ranura propia, así que el nombre de host cambia y tienes una sesión más abierta.",
    replace:
      "Cierra la sesión que estás viendo, cambia y lleva la página abierta al host de la nueva sesión. La ruta se conserva y el número de sesiones no aumenta.",
  },
  sameAccountEntryDetail: {
    ask: "Reemplazar cierra una sesión, y eso no debería pasar sin avisar; y si se dejara desactivado, nadie llegaría a encontrarlo nunca.",
    replace:
      "El cambio se sigue haciendo desde la base, así que ningún rol tiene que confiar en otro, y eso es lo que lo hace manejable cuando hay cientos de cuentas.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days === 1 ? "1 día" : `${days} días`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
