import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyEs: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutos antes de que caduque para renovar",
  renewBeforeMinutesHelp:
    "AWS decide cuándo caduca una sesión. Elige cuántos minutos antes se renueva.",
  renewalNoticeSecondsLabel: "Segundos de visualización",
  renewalNoticeSecondsHelp: "Con 0 se queda en pantalla hasta que lo cierres.",
  autoRefreshLabel: "Intervalo de obtención automática",
  autoRefreshHelp:
    "Cuánto esperar antes de volver a obtener. Se aplica a todos los Providers.",
  autoRefreshDetail:
    "Solo se obtienen los Providers cuyo intervalo ya pasó, al abrir una pestaña de la Consola de AWS, la ventana emergente o la página de configuración. No se obtiene nada mientras ninguna de ellas esté abierta.",
  autoRefreshNames: {
    "0": "Desactivado",
    "15": "15 minutos",
    "60": "1 hora",
    "360": "6 horas",
    "1440": "24 horas",
  },
  effectiveIntro:
    "Los perfiles que se usan ahora: cada Provider activado y el archivo de configuración, pasados por el script. Un perfil que no aparece aquí no se usa.",
  effectiveRefresh: "Actualizar",
  effectiveEmpty:
    "Todavía no hay ninguna configuración activa. Pulsa Obtener en un Provider o activa el archivo de configuración.",
  effectiveRevision: (revision: string) =>
    `Revisión de la configuración ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} de ${total} perfiles utilizables para cambiar de rol`,
  effectiveNotSwitchable:
    "No hay ningún perfil al que cambiar, así que con esta configuración no se puede cambiar de rol.",
  effectiveFilter: "Filtrar perfiles",
  effectiveColumnsSummary: "Columnas mostradas",
  effectiveFilterHelp:
    "Filtra por nombre del perfil, cuenta, rol, Provider y etiquetas. Separa las palabras con espacios para mostrar solo los perfiles que coincidan con todas.",
  effectiveFilterEmpty: "Ningún perfil coincide con el filtro.",
  effectiveNoProfiles:
    "El script no devolvió ningún perfil. Revisa lo que se obtuvo o cómo filtra los perfiles el script.",
  columnProfile: "Perfil",
  columnDisplay: "Nombre visible",
  columnAccountRole: "Cuenta / rol",
  columnAccountName: "Nombre de la cuenta",
  columnColor: "color",
  columnTags: "Etiquetas",
  columnOrigin: "Origen",
  columnRenew: "Renovación automática",
  columnUses: "Usos",
  columnUsesHelp:
    "Número de cambios hechos desde la ventana emergente en este dispositivo",
  columnUsable: "Utilizable",
  effectiveOriginManual: "Archivo de configuración",
  effectiveOriginDerived: "Generado por el script",
  effectiveOriginMultiple: (names: string) => `Varios Providers: ${names}`,
  effectiveOriginUnknown: (id: string) => `Provider desconocido (${id})`,
  effectiveRenewOn: "Activada",
  effectiveRenewOff: "Desactivada",
  effectiveUsable: "Utilizable",
  effectiveUnusable: "No utilizable",
  effectiveBase: "Perfil base (no es un destino de cambio)",
  effectiveSortBy: (column: string) => `Ordenar por ${column}`,
  effectiveResizeColumn: (column: string) =>
    `Cambiar el ancho de la columna ${column}`,
  effectiveResetWidths: "Restablecer el ancho de las columnas",
  effectiveShowAll: (shown: string, total: string) =>
    `Mostrando ${shown}. Mostrar los ${total}`,
  effectiveNoColor: "Sin color definido",
  effectiveColorOwn: "definido en el perfil",
  effectiveFromTag: (tag: string) => `de la etiqueta ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, de la etiqueta ${tag}`,
  effectiveNoAccountName: "Sin nombre de cuenta",
  effectiveNoDisplayName: "Sin nombre visible",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnósticos no vinculados a un perfil",
  effectiveFailed: "No se pudo leer la configuración efectiva.",
  scriptSavedWithProvider:
    "JavaScript que crea los perfiles para cambiar de rol a partir de lo obtenido y del archivo de configuración, y decide lo que muestra la ventana emergente. Aquí se cambian los colores, el filtrado y los nombres visibles. Todos los Providers comparten un mismo script. Al principio es el script predeterminado.",
  manualHelp:
    "Los ajustes que difieren de los predeterminados, los Providers de IAM Identity Center y las reglas de etiquetas, escritos como INI. Al activarlo se actualizan los demás paneles, y los cambios hechos en ellos se escriben aquí. Un INI en formato AESR funciona tal cual. Pasa por el script junto con todos los Providers activados.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activar configuración",
  manualDiagnosticLine: (line: string) => `Línea ${line}:`,
  manualValidating: "Validando la configuración…",
  manualActivated: "Configuración activada.",
  manualRejected: "La configuración tiene errores y no se activó.",
  manualNoUsableProfile:
    "No hay ningún perfil que activar. Una sección [sso-session] por sí sola no se puede activar; añade una sección [profile …] que la use.",
  manualFailed: "No se pudo activar la configuración.",
  fieldInvalid: (label: string) => `El valor de ${label} no es válido.`,
  originsRevoked:
    "Has iniciado sesión, pero la extensión no tiene permiso para acceder a AWS. Pulsa Conectar para volver a permitirlo.",
  notConnectedYet:
    "Todavía no estás conectado. Pulsa Conectar, permite el acceso a AWS e inicia sesión.",
  diagnosticsTitle: "Diagnósticos",
  diagnosticsClear: "Borrar diagnósticos",
  diagnosticsRefresh: "Actualizar diagnósticos",
  diagnosticsEmpty: "No hay eventos de diagnóstico.",
  rejectionTitle: "Detalles de la configuración rechazada",
  rejectionEmpty: "No hay ninguna configuración rechazada.",
  severityLabel: (severity: string) =>
    ({ error: "Error", warning: "Advertencia", info: "Información" })[
      severity.toLowerCase()
    ] ?? "Diagnóstico",
  sectionStorage: "Sincronización de la configuración",
  storageIntro:
    "Elige si la configuración se queda solo en este navegador o se sincroniza con tus otros dispositivos mediante Chrome sync. Esta elección no se sincroniza.",
  storageSynced:
    "Sincronizado: definiciones de los Providers, ajustes de visualización, el archivo de configuración y el script.",
  storageNotSynced:
    "No se sincroniza: las credenciales (el token de acceso, el secreto de cliente OIDC, las credenciales temporales de AWS), los diagnósticos, la lista de sesiones, los cambios de rol en curso, el estado de la renovación automática, la posición de la ventana de aprobación, la última sección abierta en la página de configuración y la configuración obtenida de S3 (se puede volver a obtener a partir de la definición del Provider).",
  storageMode: "Ubicación del almacenamiento",
  storageModeNames: {
    local: "Solo este navegador",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Con «Chrome sync», la configuración se sincroniza con tus otros dispositivos que hayan iniciado sesión con el mismo perfil de Chrome.",
  storageApply: "Cambiar la ubicación del almacenamiento",
  storageSwitchedToSync:
    "Cambiado a Chrome sync; la configuración actual se sincronizó.",
  storageSwitchedToLocal:
    "Cambiado a «Solo este navegador». La configuración sincronizada se copió a este navegador y se conserva en Chrome sync para tus otros dispositivos.",
  storageSwitchFailed: "No se pudo cambiar la ubicación del almacenamiento.",
  storageBudgetTitle: "Uso de la sincronización",
  storageBudgetItem: "Elemento",
  storageBudgetSize: "Tamaño comprimido",
  storageBudgetState: "Estado",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total usado: ${used} de ${budget} (límite de Chrome sync ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Archivo de configuración",
    "configuration.script": "Script",
    "configuration.provider.settings": "Definiciones de los Providers",
    "settings.ui": "Ajustes de visualización",
  },
  storageStateNames: {
    synced: "Sincronizado",
    "local-mode": "Solo este navegador",
    pending:
      "Todavía no sincronizado (el espacio de sincronización no está lleno)",
    "too-large": "Demasiado grande para sincronizar; se guarda localmente",
    "quota-exceeded": "No sincronizado: no queda espacio de sincronización",
    absent: "Sin definir",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `No se sincronizó porque no queda espacio de sincronización (total ${used} de ${budget}). Lo ocupan: ${filled}.`,
  storageQuotaNothingStored:
    "datos que no son de esta extensión (escritos por otras extensiones o dispositivos)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Algunos elementos no se pudieron sincronizar y se guardan solo en este navegador: ${detail}`,
  storageRemoteChanged:
    "La configuración cambió en otro dispositivo, así que esta página se actualizó.",
  storageLocalTitle: "Guardado solo en este dispositivo",
  storageLocalSource: "Datos de Source obtenidos",
  storageLocalCache: "Configuración resultante del script (caché)",
  storageLastRun: (when: string) => `Última ejecución del script: ${when}`,
  storageNeverRun: "El script todavía no se ha ejecutado.",
  storageCacheStale: (code: string, when: string) =>
    `El script falla desde ${when} (${code}). Se usa la configuración de su última ejecución correcta.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Guardar",
  scriptUnsaved: "Tienes cambios sin guardar. Se aplican cuando guardes.",
  scriptSaveNeedsTrial:
    "Pulsa primero «Probar sin guardar». Cuando funcione con los datos de este dispositivo, podrás guardar.",
  scriptRestoreDefault: "Restaurar el predeterminado",
  scriptRestoreDefaultHelp:
    "Descarta tus cambios y restaura el script predeterminado.",
  scriptRestoreConfirm:
    "¿Descartar tus cambios y restaurar el script predeterminado?",
  scriptIsDefault: "Sigue siendo el script predeterminado.",
  scriptTypesTitle: "Referencia de tipos",
  scriptTypesHelp:
    "Los tipos de las Sources que recibe tu script y de los perfiles que devuelve. Copia este archivo junto a tu script para que tu editor ofrezca autocompletado.",
  scriptTypesFile: (path: string) => `Archivo incluido: ${path}`,
  assistantEntry: "Escribir con IA",
  assistantTarget: (name: string) => `Solicitud sobre: ${name}`,
  aiMessageHelp:
    "Pulsa «Pedírselo a un agente de IA» para copiar una solicitud y pégala en un agente de IA; esta página responde al agente mientras trabaja. El agente lee los ajustes actuales y te pregunta, con ejemplos, qué quieres cambiar. Respóndele allí. Puede comprobar y previsualizar archivos de configuración y scripts, mostrarte sus propuestas y volver a obtener los Providers. Solo adopta sus propias propuestas mientras «Dejar que la IA adopte» esté activado; si no, no se guarda ni se activa nada hasta que lo adoptes tú. «Copiar mensaje» copia un mensaje con los tipos, el script actual y la forma de tu entrada, para pegarlo en una IA como Claude Code o claude.ai.",
  aiMessageIncludeValues: "Incluir los valores reales de la entrada",
  aiMessageValuesOff:
    "El mensaje solo incluye los tipos y la cantidad de las Sources, y la forma y la cantidad del archivo de configuración y de la efectiva. Los nombres de las claves solo se incluyen para las claves conocidas (las claves de configuración de AWS y las de esta extensión); las demás claves solo se cuentan. No se incluyen los nombres de los perfiles, los valores, los detalles de los fallos de previsualización ni los mensajes de diagnóstico, y lo mismo vale para los resultados de la previsualización y el contexto que recibe el agente. El script actual se incluye tal como está escrito. El mensaje y lo que recibe el agente se envían al servicio externo en el que los pegues.",
  aiMessageValuesOn:
    "Los valores reales, como los IDs de cuenta, los nombres de rol, las URL de inicio, los nombres de perfil y el texto del archivo de configuración, se incluyen en el mensaje y en lo que recibe el agente. Ambos se envían al servicio externo en el que los pegues.",
  aiMessageCopy: "Copiar mensaje",
  aiMessageCopied: "Mensaje copiado.",
  aiMessageCopyFailed: "No se pudo copiar el mensaje.",
  aiAgentButton: "Pedírselo a un agente de IA",
  aiAgentStop: "Detener",
  aiAgentWaiting:
    "En espera. Se copió la solicitud: pégala en un agente de IA. Los errores de conexión en la consola del navegador son normales hasta que el agente se conecte.",
  aiAgentConnected: (kind: string) => `Conectado. Última solicitud: ${kind}.`,
  aiAgentIdle:
    "Se perdió la conexión con el agente. Pide al agente que compruebe su conexión y que la vuelva a iniciar si se detuvo.",
  aiAgentKinds: {
    context: "leer los ajustes",
    inspect: "revisar la entrada",
    preview: "ejecutar una previsualización",
    refresh: "obtener los Providers",
    apply: "adoptar una propuesta",
  },
  aiAgentStopped: "Detenido.",
  aiAgentExpired: (minutes: number) =>
    `Se detuvo tras ${minutes} minutos sin actividad. Pulsa «Reanudar la escucha» para continuar.`,
  aiAgentReplaced: "Sustituido por una solicitud nueva.",
  aiAgentResume: "Reanudar la escucha",
  aiAgentResumed: "Escuchando de nuevo.",
  aiAgentReloaded:
    "La página se recargó, así que dejó de escuchar. Pulsa «Reanudar la escucha» para continuar con la misma solicitud; no hace falta volver a pegarla.",
  aiAgentRefused:
    "El programa de este puerto rechazó esta página, o no es el de esta solicitud. Puede haber quedado de una solicitud anterior o ser otro programa. Da al agente la solicitud nueva, o comprueba que está usando la más reciente.",
  aiAgentCopyFailed:
    "No se pudo copiar la solicitud, así que ningún agente está esperando.",
  aiAgentPendingTitle: "Propuesta de la IA (todavía no adoptada)",
  aiAgentPendingNote:
    "Al adoptar se activa el archivo de configuración y se guardan los ajustes, los Providers y el script, con las mismas comprobaciones que cuando los guardas tú. Al adoptar Providers puede pedirse permiso para acceder a sus Sources. «Adoptar todo» los adopta en este orden: archivo de configuración, ajustes, Providers, script.",
  aiProposalItems: {
    manualIni: "Archivo de configuración",
    settings: "Ajustes",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: cambios respecto al editor (+ añadido, - eliminado)`,
  aiPlanDiff: (item: string) =>
    `${item}: cambios respecto a los valores actuales (+ añadido, ~ cambiado, - eliminado)`,
  aiSettingsNone: "No cambia ningún ajuste.",
  aiProvidersNone: "No se añade, elimina ni cambia ningún Provider.",
  aiProvidersEffect:
    "La configuración efectiva solo cambia cuando se vuelven a obtener los Providers. Adoptar no los obtiene.",
  aiPlanFailed: (code: string) => `No pasó las comprobaciones: ${code}`,
  aiPlanUnavailable:
    "No se pudieron calcular los cambios respecto a los valores actuales.",
  aiProposalSame: "Igual que el editor.",
  aiEffectiveTitle: "Cambios en la configuración efectiva",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Perfiles ${before.profileCount} → ${after.profileCount} (utilizables ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "No se añade, elimina ni cambia ningún perfil.",
  aiEffectiveUnavailable: "No se pudieron calcular los cambios.",
  aiAdoptItem: {
    manualIni: "Adoptar el archivo de configuración",
    settings: "Adoptar los ajustes",
    providers: "Adoptar los Providers",
    script: "Adoptar el script",
  },
  aiAdoptAll: "Adoptar todo",
  aiAdopting: "Adoptando…",
  aiAdopted: (item: string) => `Se adoptó: ${item}.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `No se adoptó ${item}: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `No se adoptó ${item}, porque no se pudo adoptar el archivo de configuración.`,
  aiAgentDiscard: "Descartar",
  aiSignInRequest: (name: string) =>
    `La IA espera a que inicies sesión en «${name}» para volver a obtenerlo.`,
  aiSignInButton: "Iniciar sesión",
  aiDelegateLabel: "Dejar que la IA adopte",
  aiDelegateNote:
    "Mientras esté activado, la IA puede adoptar sus propuestas sin preguntarte. No adopta un Provider que necesite un permiso que no has concedido, la adición o eliminación de un Provider, ni un cambio de dónde lee un Provider (su tipo, sus Sources, la URL de S3, la instancia de IAM Identity Center o el endpoint); eso queda pendiente hasta que lo adoptes tú. Se desactiva cuando la conexión termina o se corta, y no se guarda.",
  aiAgentActed: (message: string) => `Hecho por la IA: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} necesita un acceso que todavía no has concedido, así que está pendiente. Pulsa «Adoptar los Providers» para continuar.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} añade o elimina un Provider, o cambia de dónde lee uno, así que la IA lo dejó para ti. Pulsa «Adoptar los Providers» para adoptarlo.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `La IA volvió a obtener los Providers (${succeeded} de ${total} correctos).`,
  previewRun: "Probar sin guardar",
  previewResultsTitle: "Ejecución de prueba",
  previewNoProfiles:
    "Esta ejecución no generó ningún perfil. Revisa el filtrado del script o los datos obtenidos.",
  previewRunning: "Ejecutando la previsualización…",
  previewNotSaved:
    "Esto es una previsualización. El script no se guardó y la configuración activa no cambió.",
  previewSucceeded: "Previsualización terminada. No se guardó nada.",
  previewFailed: "La previsualización falló. No se guardó nada.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Informado por el sandbox: ${detail}`,
  previewNoDetail: "El sandbox no dio más detalles.",
  previewSources: (names: string) => `Sources usadas: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "Hace falta una acción tuya.",
    SCRIPT_SYNTAX_INVALID: "No se pudo cargar el script (error de sintaxis).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "Los scripts no pueden usar import, eval ni Function.",
    SCRIPT_INPUT_OVERSIZED: "La entrada supera el límite de tamaño.",
    SCRIPT_OUTPUT_INVALID:
      "El script devolvió un resultado con un formato incorrecto.",
    SCRIPT_OUTPUT_OVERSIZED:
      "El script devolvió un resultado demasiado grande.",
    SCRIPT_NONDETERMINISTIC:
      "La misma entrada dio resultados distintos. Un script debe devolver el mismo resultado cada vez.",
    SCRIPT_TIMEOUT:
      "El script tardó más de 2 segundos y se detuvo. Busca un bucle sin fin o un procesamiento pesado.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "No se pudo preparar el sandbox, así que el script no se ejecutó.",
    SCRIPT_HOST_UNAVAILABLE:
      "No se pudo preparar una página para ejecutar el script, así que no se ejecutó.",
    SCRIPT_MESSAGE_INVALID: "Se recibió un mensaje no válido del sandbox.",
    SCRIPT_CONTRACT_MISMATCH:
      "El primer argumento es la lista de Sources; lee sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "La ejecución con la entrada de ejemplo falló.",
    SCRIPT_RESULT_INVALID:
      "El script lanzó una excepción, o su resultado no se pudo leer como configuración.",
    CONFIGURATION_CHANGED:
      "La configuración activa cambió mientras se ejecutaba el script.",
    CONFIRMATION_REQUIRED: "Se requiere confirmación.",
    SCRIPT_SOURCE_MISSING:
      "Todavía no se ha obtenido nada en este dispositivo. Primero obtén datos de un Provider.",
  } as Record<string, string>,
  save: "Guardar Provider",
  connect: "Conectar",
  reconnect: "Volver a conectar",
  fetch: "Obtener",
  disconnect: "Desconectar",
  retryStatus: "Reintentar",
  script: "Script",
  preview: "Previsualizar muestra sanitizada",
  confirm: "Confirmar y guardar",
  loading: "Trabajando…",
  success: "Completado.",
  empty: "No hay cambios.",
  cancelled: "Cancelado.",
  failure: "La operación falló.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "No se pudo confirmar el inicio de sesión en el portal de acceso de AWS. Inicia sesión y vuelve a intentarlo.",
    PORTAL_WINDOW_REFUSED:
      "No se pudo abrir la ventana del portal de acceso de AWS.",
    PORTAL_API_BROKEN:
      "El portal de acceso de AWS devolvió una respuesta inesperada, posiblemente porque AWS lo cambió. Por ahora puedes cambiar al método OIDC en la página de configuración.",
  },
};
