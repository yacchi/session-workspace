import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyEs: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutos antes de que caduque para renovar",
  renewBeforeMinutesHelp:
    "AWS decide cuánto dura una sesión. Aquí decides con cuánta antelación antes de que termine se renueva.",
  renewalNoticeSecondsLabel: "Segundos de visualización",
  renewalNoticeSecondsHelp: "Con 0 se mantiene hasta que lo cierres.",
  autoRefreshLabel: "Intervalo de obtención automática",
  autoRefreshHelp:
    "Cuánto puede quedar desactualizada la configuración, para todos los Providers.",
  autoRefreshDetail:
    "La obtención en sí ocurre cuando se va a usar la extensión: al abrir una pestaña de la Consola de AWS, al abrir la ventana emergente o al abrir la página de configuración, y solo para un Provider cuyo plazo ya venció. No se obtiene nada mientras nadie la usa.",
  autoRefreshNames: {
    "0": "Desactivado",
    "15": "15 minutos",
    "60": "1 hora",
    "360": "6 horas",
    "1440": "24 horas",
  },
  effectiveIntro:
    "Los perfiles que realmente se usan: cada Provider activado y la configuración manual, pasados por el script. Un perfil que no aparece aquí no se usa en ningún sitio.",
  effectiveRefresh: "Actualizar",
  effectiveEmpty:
    "Todavía no hay ninguna configuración activa. Pulsa Obtener en un Provider o activa la configuración manual.",
  effectiveRevision: (revision: string) =>
    `Revisión de la configuración ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} de ${total} perfiles utilizables para cambiar de rol`,
  effectiveNotSwitchable:
    "No hay ningún perfil utilizable para cambiar de rol: con esta configuración no se puede cambiar a ninguno.",
  effectiveFilter: "Filtrar perfiles",
  effectiveColumnsSummary: "Columnas mostradas",
  effectiveFilterHelp:
    "Coincide con el nombre del perfil, la cuenta, el rol, el origen y las etiquetas. Separa las palabras con espacios para exigir todas.",
  effectiveFilterEmpty: "Ningún perfil coincide con el filtro.",
  effectiveNoProfiles:
    "El script no dejó ningún perfil. Revisa lo que se obtuvo o el filtrado que hace el script.",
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
  effectiveOriginManual: "Configuración manual",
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
  effectiveColorOwn: "propio",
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
    "JavaScript que convierte lo obtenido —y lo que escribiste tú mismo— en perfiles para cambiar de rol, y que también decide la forma de la ventana emergente. Su pipeline hace la conversión: cada Source pasa por él, así que el color, el filtrado y los nombres visibles se deciden ahí. Los controls y visibleProfiles opcionales eligen los controles de la ventana emergente y los perfiles que lista. Pertenece a la definición del Provider y lo comparten todos los Providers; nunca se guarda por Provider. Se instala uno predeterminado para ti.",
  manualHelp:
    "Pega un INI y actívalo. Un INI en formato AESR se puede pegar tal cual. Esto no es uno de los Providers: está junto a ellos y siempre disponible. Lo que pegues aquí pasa por el script junto con todos los Providers activados y forma parte de la configuración efectiva.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activar configuración",
  manualDiagnosticLine: (line: string) => `Línea ${line}:`,
  manualValidating: "Validando la configuración…",
  manualActivated: "Configuración activada.",
  manualRejected: "La configuración fue rechazada.",
  manualNoUsableProfile:
    "No hay ningún perfil que activar. Una sección [sso-session] por sí sola no se puede activar; añade una sección [profile …] que la use.",
  manualFailed: "No se pudo activar la configuración.",
  fieldInvalid: (label: string) => `El valor de ${label} no es válido.`,
  originsRevoked:
    "Has iniciado sesión, pero esta conexión no tiene permiso para acceder a AWS. Pulsa Conectar para volver a permitirlo.",
  notConnectedYet:
    "Todavía no estás conectado. Al pulsar Conectar se pedirá permiso para acceder a AWS y para iniciar sesión.",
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
    "Elige si la configuración se queda solo en este navegador o te acompaña a tus otros dispositivos mediante Chrome sync. La elección pertenece a este navegador y nunca se sincroniza.",
  storageSynced:
    "Sincronizado: definiciones de los Providers, ajustes de visualización, la configuración manual (INI) y el script.",
  storageNotSynced:
    "No se sincroniza nunca: el estado de autorización (el token de acceso, el secreto de cliente OIDC, las credenciales temporales de AWS), los diagnósticos, el registro de sesiones, las transiciones pendientes, el estado de la renovación automática, la posición de la ventana de aprobación, la sección de la página de configuración abierta por última vez y la configuración obtenida de S3 (se vuelve a obtener a partir de su definición).",
  storageMode: "Ubicación del almacenamiento",
  storageModeNames: {
    local: "Solo este navegador",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Con Chrome sync, los ajustes de arriba siguen a todos los dispositivos que hayan iniciado sesión con el mismo perfil de Chrome.",
  storageApply: "Cambiar la ubicación del almacenamiento",
  storageSwitchedToSync:
    "Cambiado a Chrome sync. La configuración actual se subió.",
  storageSwitchedToLocal:
    "Cambiado a solo este navegador. Los valores sincronizados se copiaron aquí y ya no se escribe nada en la sincronización. La copia sincronizada se dejó en su sitio para que tus otros dispositivos sigan funcionando.",
  storageSwitchFailed: "No se pudo cambiar la ubicación del almacenamiento.",
  storageBudgetTitle: "Uso de la sincronización",
  storageBudgetItem: "Elemento",
  storageBudgetSize: "Tamaño comprimido",
  storageBudgetState: "Estado",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total usado: ${used} de ${budget} (límite de Chrome sync ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Configuración manual (INI)",
    "configuration.script": "Script",
    "configuration.provider.settings": "Definiciones de los Providers",
    "settings.ui": "Ajustes de visualización",
  },
  storageStateNames: {
    synced: "Sincronizado",
    "local-mode": "Solo este navegador",
    pending:
      "Todavía no escrito en la sincronización (no es un problema de espacio)",
    "too-large": "Demasiado grande para sincronizar; se guarda localmente",
    "quota-exceeded":
      "No queda espacio de sincronización; se guarda localmente",
    absent: "Sin definir",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Se guarda localmente porque el área sincronizada está llena (total ${used} de ${budget}). La ocupa: ${filled}.`,
  storageQuotaNothingStored:
    "ningún elemento de esta extensión (otra cosa está usando el área sincronizada)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Algunos elementos no se pudieron sincronizar y se guardan solo en este navegador: ${detail}`,
  storageRemoteChanged:
    "La configuración cambió en otro dispositivo; esta página se actualizó.",
  storageLocalTitle: "Guardado solo en este dispositivo",
  storageLocalSource: "Datos de Source obtenidos",
  storageLocalCache: "Configuración resultante del script (caché)",
  storageLastRun: (when: string) => `Última ejecución del script: ${when}`,
  storageNeverRun: "El script todavía no se ha ejecutado.",
  storageCacheStale: (code: string, when: string) =>
    `El script falla desde ${when} (${code}). La configuración en uso es la última que funcionó.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Guardar",
  scriptUnsaved:
    "Cambios sin guardar. Nada de aquí se ejecuta hasta que lo guardes.",
  scriptSaveNeedsTrial:
    "Pulsa primero «Probar sin guardar». Un script se instala cuando se ha comprobado que funciona con tus Sources reales.",
  scriptRestoreDefault: "Restaurar el predeterminado",
  scriptRestoreDefaultHelp:
    "Descarta tus cambios y vuelve a poner el script que trae la extensión.",
  scriptRestoreConfirm:
    "¿Descartar el script del editor y restaurar el predeterminado?",
  scriptIsDefault: "Sigue siendo el script predeterminado.",
  scriptTypesTitle: "Referencia de tipos",
  scriptTypesHelp:
    "Las Sources que recibe tu script y los perfiles que devuelve. Es el archivo que trae la extensión, tal cual, así que una copia junto a tu script da a tu editor los mismos tipos.",
  scriptTypesFile: (path: string) => `Incluido como ${path}`,
  assistantEntry: "Escribir con IA",
  assistantTarget: (name: string) => `Solicitud sobre: ${name}`,
  aiMessageHelp:
    "Al pulsar «Pedírselo a un agente de IA» se copia una solicitud para que la pegues en el agente, y esta página responde al agente. El agente lee la configuración actual y te pregunta qué quieres, con ejemplos concretos; respóndele allí. El agente puede comprobar y previsualizar las configuraciones manuales y los scripts propuestos con tu entrada real, mostrar lo que propone y volver a obtener los Providers. Solo mientras «Dejar que la IA adopte» esté activado también puede adoptar sus propias propuestas; si no, una propuesta nunca se guarda ni se activa hasta que la adoptes tú. «Copiar mensaje» crea un mensaje al que se adjuntan los tipos, el script actual y la forma de la entrada, para una IA como Claude Code o claude.ai.",
  aiMessageIncludeValues: "Incluir los valores reales de la entrada",
  aiMessageValuesOff:
    "Solo se incluyen los tipos y la cantidad de las Sources, y la forma y la cantidad de la configuración manual y de la efectiva. Los nombres de las claves solo se incluyen para las claves conocidas (las claves de configuración de AWS y las claves propias de esta extensión); las demás claves se cuentan sin su nombre. No se incluyen los nombres ni los valores de los perfiles, los detalles de un fallo de previsualización ni el texto de los diagnósticos. Los resultados de la previsualización y el contexto que recibe el agente siguen la misma regla. El script actual se incluye tal como está escrito. El mensaje copiado y lo que recibe el agente se envían al servicio externo en el que lo pegues.",
  aiMessageValuesOn:
    "Los valores reales, como los IDs de cuenta, los nombres de rol, las URL de inicio y los nombres de perfiles, y el texto de la configuración manual, se incluyen en el mensaje y en los resultados que recibe el agente. El mensaje copiado y esos resultados se envían al servicio externo en el que los pegues.",
  aiMessageCopy: "Copiar mensaje",
  aiMessageCopied: "Mensaje copiado.",
  aiMessageCopyFailed: "No se pudo copiar el mensaje.",
  aiAgentButton: "Pedírselo a un agente de IA",
  aiAgentStop: "Detener",
  aiAgentWaiting:
    "En espera: la solicitud se copió. Pégala en un agente de IA. (Los fallos de conexión en la consola antes de que la IA inicie el puente (serve) son normales.)",
  aiAgentConnected: (kind: string) => `Conectado. Última solicitud: ${kind}.`,
  aiAgentIdle:
    "Se perdió la conexión con el puente (serve). Pide a la IA que compruebe que serve está en marcha y que lo vuelva a iniciar si se detuvo.",
  aiAgentKinds: {
    context: "leer el contexto",
    inspect: "una inspección de la entrada",
    preview: "una ejecución de prueba",
    refresh: "volver a obtener un Provider",
    apply: "una adopción",
  },
  aiAgentStopped: "Detenido.",
  aiAgentExpired: (minutes: number) =>
    `Terminó tras ${minutes} minutos sin actividad. Pulsa «Reanudar la escucha» para continuar.`,
  aiAgentReplaced: "Sustituido por una solicitud nueva.",
  aiAgentResume: "Reanudar la escucha",
  aiAgentResumed: "Escuchando de nuevo.",
  aiAgentReloaded:
    "La página se recargó, así que ahora no está escuchando. Pulsa «Reanudar la escucha» para continuar con la misma solicitud; no hace falta pegar una solicitud nueva.",
  aiAgentRefused:
    "El programa que responde en el puerto rechazó esta página, o no pudo demostrar que es el puente de esta solicitud. Puede ser el puente de una solicitud antigua u otro programa. Da a la IA la solicitud nueva, o comprueba que la que usa la IA es la más reciente.",
  aiAgentCopyFailed:
    "No se pudo copiar la solicitud, así que ningún agente está esperando.",
  aiAgentPendingTitle: "Una propuesta de la IA (todavía no adoptada)",
  aiAgentPendingNote:
    "Al adoptar se activa la configuración manual, se guardan los ajustes y los Providers, y se guarda el script, con las mismas comprobaciones que si lo guardaras tú. Al adoptar un Provider puede pedirse permiso para acceder a su Source. Adoptar todo hace primero la configuración manual y luego los ajustes, los Providers y el script.",
  aiProposalItems: {
    manualIni: "Configuración manual",
    settings: "Ajustes",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: diferencias con el editor (+ añadido, - eliminado)`,
  aiPlanDiff: (item: string) =>
    `${item}: diferencias con los valores actuales (+ añadido, ~ cambiado, - eliminado)`,
  aiSettingsNone: "Ningún ajuste cambiaría.",
  aiProvidersNone: "No se añade, elimina ni cambia ningún Provider.",
  aiProvidersEffect:
    "La configuración efectiva no cambia hasta que los Providers se vuelvan a obtener tras la adopción. Adoptar no obtiene nada.",
  aiPlanFailed: (code: string) => `No pasó las comprobaciones: ${code}`,
  aiPlanUnavailable:
    "No se pudo calcular la diferencia con los valores actuales.",
  aiProposalSame: "Igual que el editor.",
  aiEffectiveTitle: "Cómo cambia la configuración efectiva",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Perfiles ${before.profileCount} → ${after.profileCount} (utilizables ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "No se añade, elimina ni cambia ningún perfil.",
  aiEffectiveUnavailable: "No se pudo calcular el cambio.",
  aiAdoptItem: {
    manualIni: "Adoptar la configuración manual",
    settings: "Adoptar los ajustes",
    providers: "Adoptar los Providers",
    script: "Adoptar el script",
  },
  aiAdoptAll: "Adoptar ambos",
  aiAdopting: "Adoptando…",
  aiAdopted: (item: string) => `Se adoptó: ${item}.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `No se adoptó ${item}: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `No se adoptó ${item}, porque no se pudo adoptar la configuración manual.`,
  aiAgentDiscard: "Descartar",
  aiSignInRequest: (name: string) =>
    `La IA espera a que inicies sesión en «${name}» para volver a obtenerlo.`,
  aiSignInButton: "Iniciar sesión",
  aiDelegateLabel: "Dejar que la IA adopte",
  aiDelegateNote:
    "Mientras esté activado, la IA puede adoptar propuestas sin preguntarme. Un Provider que necesite un permiso que yo no he concedido queda pendiente. La IA nunca adopta la adición ni la eliminación de un Provider, ni el cambio del origen de lectura de un Provider (su tipo, Sources, ubicación en S3, despliegue de IAM Identity Center o endpoint): quedan pendientes hasta que yo los adopte. Se desactiva cuando termina o se corta la conexión, y no se guarda.",
  aiAgentActed: (message: string) => `Hecho por la IA: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} necesita un acceso que todavía no has concedido, así que quedó pendiente. Pulsa «Adoptar los Providers» para continuar.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: añadir, eliminar o cambiar el origen de lectura de un Provider requiere tu propia adopción, así que quedó pendiente. Pulsa «Adoptar los Providers» para continuar.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `La IA volvió a obtener los Providers (${succeeded} de ${total} correctos).`,
  previewRun: "Probar sin guardar",
  previewResultsTitle: "Ejecución de prueba",
  previewNoProfiles:
    "Esta ejecución no generó ningún perfil. Revisa el filtrado del script o lo que contienen realmente las Sources.",
  previewRunning: "Ejecutando la previsualización…",
  previewNotSaved:
    "Esto es una previsualización. El script no se instaló, y la configuración activa, la caché y el estado de la obtención no se tocaron.",
  previewSucceeded: "Previsualización ejecutada. No se guardó nada.",
  previewFailed: "La previsualización falló. No se guardó nada.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Informado por el sandbox: ${detail}`,
  previewNoDetail: "El sandbox no devolvió nada más allá del código.",
  previewSources: (names: string) => `Sources usadas: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "Se requiere una acción explícita del usuario.",
    SCRIPT_SYNTAX_INVALID:
      "No se pudo compilar el script como función (error de sintaxis).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval y Function no están disponibles para un script.",
    SCRIPT_INPUT_OVERSIZED: "La entrada supera el límite de tamaño.",
    SCRIPT_OUTPUT_INVALID: "El resultado devuelto no tiene una forma válida.",
    SCRIPT_OUTPUT_OVERSIZED: "El resultado devuelto es demasiado grande.",
    SCRIPT_NONDETERMINISTIC:
      "La misma entrada produjo dos resultados distintos; un script tiene que ser reproducible.",
    SCRIPT_TIMEOUT:
      "La ejecución superó el límite de dos segundos y se detuvo. Busca un bucle sin fin o un trabajo pesado.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "No se pudo preparar el sandbox, así que la ejecución nunca empezó.",
    SCRIPT_HOST_UNAVAILABLE:
      "No se pudo preparar una página para ejecutar el script, así que la ejecución nunca empezó.",
    SCRIPT_MESSAGE_INVALID: "El intercambio con el sandbox no fue válido.",
    SCRIPT_CONTRACT_MISMATCH:
      "El primer argumento es la colección de Sources; lee sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "La ejecución con la entrada de ejemplo falló.",
    SCRIPT_RESULT_INVALID:
      "El script lanzó una excepción, o su resultado no se pudo leer como configuración.",
    CONFIGURATION_CHANGED:
      "La configuración activa cambió durante la ejecución.",
    CONFIRMATION_REQUIRED: "Se requiere confirmación.",
    SCRIPT_SOURCE_MISSING:
      "Este dispositivo todavía no tiene datos obtenidos. Primero obtén los datos desde un Provider.",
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
      "No se pudo confirmar el inicio de sesión en el portal de acceso de AWS. Inicia sesión y vuelve a pulsar.",
    PORTAL_WINDOW_REFUSED:
      "No se pudo abrir la ventana del portal de acceso de AWS.",
    PORTAL_API_BROKEN:
      "La API del portal de acceso de AWS devolvió una respuesta distinta de la esperada (posiblemente un cambio en el lado de AWS). Puedes cambiar temporalmente al método OIDC en la página de configuración.",
  },
};
