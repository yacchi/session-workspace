import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyPtBR: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutos antes da expiração para renovar",
  renewBeforeMinutesHelp:
    "Quantos minutos antes da expiração definida pela AWS renovar.",
  effectiveIntro:
    "Os perfis em uso agora: os providers ativados e o arquivo de configuração, processados pelo script. Um perfil que não aparece aqui não é usado.",
  effectiveRefresh: "Atualizar",
  effectiveEmpty:
    "Nenhuma configuração está ativa ainda. Busque dados de um provider ou ative o arquivo de configuração.",
  effectiveRevision: (revision: string) =>
    `Revisão da configuração ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} de ${total} perfis alternáveis`,
  effectiveNotSwitchable:
    "Não há nenhum perfil para o qual alternar, então esta configuração não permite alternar funções.",
  effectiveFilter: "Filtrar perfis",
  effectiveColumnsSummary: "Colunas exibidas",
  effectiveFilterPlaceholder: "Nome, conta, função, provider, tags",
  effectiveFilterEmpty: "Nenhum perfil corresponde ao filtro.",
  effectiveNoProfiles:
    "O script não retornou nenhum perfil. Verifique o que foi buscado ou como o script filtra os perfis.",
  columnProfile: "Perfil",
  columnDisplay: "Nome de exibição",
  columnAccountRole: "Conta / função",
  columnAccountName: "Nome da conta",
  columnColor: "color",
  columnTags: "Tags",
  columnOrigin: "Origem",
  columnRenew: "Renovação automática",
  columnUses: "Usos",
  columnUsesHelp: "Número de alternâncias feitas pelo pop-up neste dispositivo",
  columnUsable: "Utilizável",
  effectiveOriginManual: "Arquivo de configuração",
  effectiveOriginDerived: "Gerado pelo script",
  effectiveOriginMultiple: (names: string) => `Vários providers: ${names}`,
  effectiveOriginUnknown: (id: string) => `Provider desconhecido (${id})`,
  effectiveRenewOn: "Ativada",
  effectiveRenewOff: "Desativada",
  effectiveUsable: "Utilizável",
  effectiveUnusable: "Não utilizável",
  effectiveBase: "Perfil base (não é alvo de alternância)",
  effectiveSortBy: (column: string) => `Ordenar por ${column}`,
  effectiveResizeColumn: (column: string) => `Largura da coluna ${column}`,
  effectiveResetWidths: "Restaurar a largura automática das colunas",
  effectiveShowAll: (shown: string, total: string) =>
    `Exibindo ${shown}. Mostrar todos os ${total}`,
  effectiveNoColor: "Nenhuma cor definida",
  effectiveColorOwn: "definida no perfil",
  effectiveFromTag: (tag: string) => `da tag ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, da tag ${tag}`,
  effectiveNoAccountName: "Sem nome de conta",
  effectiveNoDisplayName: "Sem nome de exibição",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnósticos não ligados a um perfil",
  effectiveFailed: "Não foi possível ler a configuração efetiva.",
  scriptSavedWithProvider:
    "JavaScript que monta os perfis a partir do que é obtido e do arquivo de configuração, e decide o que o pop-up mostra. Cores, filtros e nomes exibidos são alterados aqui.",
  manualIntro:
    "As configurações alteradas em relação ao padrão, os providers do IAM Identity Center e as regras de tags, escritos em INI.",
  manualHelp:
    "Escrito em INI (o formato AESR também funciona); ao ativar, os outros painéis ficam em sincronia.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Ativar configuração",
  manualDiagnosticLine: (line: string) => `Linha ${line}:`,
  manualValidating: "Validando a configuração…",
  manualActivated: "Configuração ativada.",
  saveRefusedUpdateRequired:
    "A sincronização contém configurações gravadas por uma versão mais recente da extensão, então não é possível salvar. Atualize a extensão.",
  manualRejected: "A configuração tem erros e não foi ativada.",
  manualNoUsableProfile:
    "Não há perfil para ativar. Uma seção [sso-session] sozinha não pode ser ativada; adicione uma seção [profile …] que a use.",
  manualFailed: "Falha ao ativar a configuração.",
  fieldInvalid: (label: string) => `O valor de ${label} é inválido.`,
  originsRevoked:
    "Você está conectado, mas a extensão não tem permissão para acessar a AWS. Clique em Conectar para permitir novamente.",
  notConnectedYet:
    "Ainda não conectado. Clique em Conectar, permita o acesso à AWS e faça login.",
  diagnosticsTitle: "Registro de diagnóstico",
  diagnosticsClear: "Limpar diagnósticos",
  diagnosticsRefresh: "Atualizar diagnósticos",
  diagnosticsEmpty: "Nenhum evento de diagnóstico.",
  rejectionTitle: "Detalhes da configuração rejeitada",
  rejectionEmpty: "Nenhuma configuração rejeitada.",
  severityLabel: (severity: string) =>
    ({ error: "erro", warning: "aviso", info: "info" })[
      severity.toLowerCase()
    ] ?? "diagnóstico",
  sectionStorage: "Sincronização da configuração",
  storageIntro:
    "Escolha entre manter a configuração somente neste navegador ou sincronizá-la com seus outros dispositivos pelo Chrome sync.",
  storageMode: "Local de armazenamento",
  storageModeHelp: "Esta escolha não é sincronizada.",
  storageModeNames: {
    local: "Somente este navegador",
    sync: "Chrome sync",
  },
  storageApply: "Alterar local de armazenamento",
  storageSwitchedToSync:
    "Alterado para o Chrome sync; a configuração atual foi sincronizada.",
  storageSwitchedToLocal:
    "Alterado para “Somente este navegador”. A configuração sincronizada foi copiada para este navegador e mantida no Chrome sync para seus outros dispositivos.",
  storageSwitchFailed: "Falha ao alterar o local de armazenamento.",
  storageBudgetTitle: "Uso da sincronização",
  storageBudgetItem: "Item",
  storageBudgetSize: "Tamanho compactado",
  storageBudgetState: "Estado",
  storageBudgetTotal: (used: string, budget: string) =>
    `Total usado: ${used} de ${budget}`,
  storageItemNames: {
    "configuration.manualIni": "Arquivo de configuração",
    "configuration.script": "Script",
  },
  storageStateNames: {
    synced: "Sincronizado",
    "local-mode": "Somente este navegador",
    pending: "Ainda não sincronizado (ainda há espaço de sincronização)",
    "quota-exceeded": "Não sincronizado: sem espaço de sincronização",
    "update-required":
      "Os dados sincronizados foram gravados por uma versão mais recente da extensão. Atualize a extensão.",
    absent: "Não definido",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Não sincronizado porque não há mais espaço de sincronização (total ${used} de ${budget}). O espaço está ocupado por ${filled}.`,
  storageQuotaNothingStored:
    "dados que não são desta extensão (gravados por outras extensões ou dispositivos)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Alguns itens não puderam ser sincronizados e estão guardados somente neste navegador: ${detail}`,
  storageRemoteChanged:
    "A configuração foi alterada em outro dispositivo, então esta página foi atualizada.",
  storageLocalTitle: "Mantido somente nesta máquina",
  storageLocalSource: "Dados de fonte buscados",
  storageLocalCache: "Configuração gerada pelo script (cache)",
  storageLastRun: (when: string) => `Última execução do script: ${when}`,
  storageNeverRun: "O script ainda não foi executado.",
  storageCacheStale: (code: string, when: string) =>
    `O script está falhando desde ${when} (${code}). Está sendo usada a configuração da última execução bem-sucedida.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Salvar",
  scriptUnsaved:
    "Há alterações não salvas. Elas passam a valer quando você salvar.",
  scriptSaveNeedsTrial:
    "Clique primeiro em “Testar sem salvar”. Quando funcionar com os dados deste dispositivo, você poderá salvar.",
  scriptRestoreDefault: "Restaurar o padrão",
  scriptRestoreDefaultHelp: "Descarta suas edições e restaura o script padrão.",
  scriptRestoreConfirm: "Descartar suas edições e restaurar o script padrão?",
  scriptIsDefault: "Este ainda é o script padrão.",
  scriptTypesTitle: "Referência de tipos",
  scriptTypesHelp:
    "Os tipos de entrada e saída do script; copie o arquivo para ter autocompletar no seu editor.",
  scriptTypesFile: (path: string) => `Arquivo incluído: ${path}`,
  assistantEntry: "Escrever com IA",
  assistantTarget: (name: string) => `Pedido sobre: ${name}`,
  aiMessageHelp: "Copie uma solicitação e cole em um agente de IA.",
  aiMessageIncludeValues: "Incluir os valores reais da entrada",
  aiMessageValuesOff:
    "Os valores reais ficam de fora. A mensagem vai para o serviço em que você colar.",
  aiMessageValuesOn:
    "Valores reais, como IDs de conta e nomes de perfis, também vão para o serviço em que você colar.",
  aiMessageCopy: "Copiar mensagem",
  aiMessageCopied: "Mensagem copiada.",
  aiMessageCopyFailed: "Não foi possível copiar a mensagem.",
  aiAgentButton: "Perguntar a um agente de IA",
  aiAgentStop: "Parar",
  aiAgentWaiting:
    "Aguardando. O pedido foi copiado: cole-o em um agente de IA. Erros de conexão no console do navegador são normais até o agente se conectar.",
  aiAgentConnected: (kind: string) => `Conectado. Último pedido: ${kind}.`,
  aiAgentIdle:
    "A conexão com o agente foi perdida. Peça ao agente que verifique a conexão dele e a inicie de novo, se tiver parado.",
  aiAgentKinds: {
    context: "leitura das configurações",
    inspect: "inspeção da entrada",
    preview: "execução de uma prévia",
    refresh: "busca dos providers",
    apply: "adoção de uma proposta",
  },
  aiAgentStopped: "Parado.",
  aiAgentExpired: (minutes: number) =>
    `Parou após ${minutes} minutos sem atividade. Clique em “Retomar escuta” para continuar.`,
  aiAgentReplaced: "Substituído por um novo pedido.",
  aiAgentResume: "Retomar escuta",
  aiAgentResumed: "Escutando novamente.",
  aiAgentReloaded:
    "A página foi recarregada, então parou de escutar. Clique em “Retomar escuta” para continuar com o mesmo pedido; não é preciso colá-lo de novo.",
  aiAgentRefused:
    "O programa nesta porta recusou esta página ou não é o deste pedido. Pode ter sobrado de um pedido anterior ou ser outro programa. Entregue ao agente o novo pedido ou confirme que ele está usando o mais recente.",
  aiAgentCopyFailed:
    "Não foi possível copiar o pedido, então nenhum agente está aguardando.",
  aiAgentPendingTitle: "Uma proposta da IA (ainda não adotada)",
  aiAgentPendingNote:
    "Adotar salva, com as mesmas verificações de quando você salva.",
  aiProposalItems: {
    manualIni: "Arquivo de configuração",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: mudanças em relação ao editor (+ adicionado, - removido)`,
  aiProposalSame: "Igual ao editor.",
  aiEffectiveTitle: "Mudanças na configuração efetiva",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Perfis ${before.profileCount} → ${after.profileCount} (utilizáveis ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "Nenhum perfil é adicionado, removido ou alterado.",
  aiEffectiveUnavailable: "Não foi possível calcular as mudanças.",
  aiAdoptItem: {
    manualIni: "Adotar o arquivo de configuração",
    script: "Adotar o script",
  },
  aiAdoptAll: "Adotar tudo",
  aiAdopting: "Adotando…",
  aiAdopted: (item: string) => `Adoção concluída: ${item}.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `Falha na adoção de ${item}: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `A adoção de ${item} não foi feita porque o arquivo de configuração não pôde ser adotado.`,
  aiAgentDiscard: "Descartar",
  aiSignInRequest: (name: string) =>
    `A IA está aguardando você fazer login em “${name}” para buscar de novo.`,
  aiSignInButton: "Fazer login",
  aiDelegateLabel: "Deixar a IA adotar",
  aiDelegateNote:
    "Enquanto estiver ligado, a IA adota sem perguntar. Desliga quando a conexão termina e não é salvo.",
  aiAgentActed: (message: string) => `Feito pela IA: ${message}`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `A IA buscou os providers de novo (${succeeded} de ${total} tiveram sucesso).`,
  previewRun: "Testar sem salvar",
  previewResultsTitle: "Execução de teste",
  previewNoProfiles:
    "Esta execução não gerou nenhum perfil. Verifique a filtragem do script ou os dados buscados.",
  previewRunning: "Executando a prévia…",
  previewNotSaved:
    "Isto é uma prévia. O script não foi salvo, e a configuração ativa, o cache e o estado da busca não mudaram.",
  previewSucceeded: "Prévia concluída. Nada foi salvo.",
  previewFailed: "A prévia falhou. Nada foi salvo.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Informado pelo sandbox: ${detail}`,
  previewNoDetail: "O sandbox não deu mais detalhes.",
  previewSources: (names: string) => `Fontes usadas: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "É necessária uma ação sua.",
    SCRIPT_SYNTAX_INVALID:
      "Não foi possível carregar o script (erro de sintaxe).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "Scripts não podem usar import, eval nem Function.",
    SCRIPT_INPUT_OVERSIZED: "A entrada excede o limite de tamanho.",
    SCRIPT_OUTPUT_INVALID:
      "O script devolveu um resultado em um formato inválido.",
    SCRIPT_OUTPUT_OVERSIZED: "O script devolveu um resultado grande demais.",
    SCRIPT_NONDETERMINISTIC:
      "A mesma entrada deu resultados diferentes. Um script precisa devolver o mesmo resultado todas as vezes.",
    SCRIPT_TIMEOUT:
      "O script rodou por mais de 2 segundos e foi interrompido. Procure um loop infinito ou processamento pesado.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "Não foi possível preparar o sandbox, então o script não foi executado.",
    SCRIPT_HOST_UNAVAILABLE:
      "Não foi possível preparar uma página para executar o script, então ele não foi executado.",
    SCRIPT_MESSAGE_INVALID: "Uma mensagem inválida foi recebida do sandbox.",
    SCRIPT_CONTRACT_MISMATCH:
      "O primeiro argumento é a lista de fontes; leia sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "A execução com a entrada de exemplo falhou.",
    SCRIPT_RESULT_INVALID:
      "O script lançou uma exceção, ou o resultado não pôde ser lido como uma configuração.",
    CONFIGURATION_CHANGED:
      "A configuração ativa mudou enquanto o script era executado.",
    CONFIRMATION_REQUIRED: "É necessária uma confirmação.",
    SCRIPT_SOURCE_MISSING:
      "Nada foi buscado neste dispositivo ainda. Busque dados de um provider primeiro.",
  } as Record<string, string>,
  save: "Salvar provider",
  connect: "Conectar",
  reconnect: "Reconectar",
  fetch: "Buscar / atualizar",
  disconnect: "Desconectar",
  retryStatus: "Tentar novamente",
  script: "Script",
  preview: "Pré-visualizar amostra sanitizada",
  confirm: "Confirmar e salvar",
  loading: "Processando…",
  success: "Concluído.",
  empty: "Nenhuma alteração.",
  cancelled: "Cancelado.",
  failure: "A operação falhou.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "Não foi possível confirmar o login no portal de acesso da AWS. Faça login e tente novamente.",
    PORTAL_WINDOW_REFUSED:
      "Não foi possível abrir a janela do portal de acesso da AWS.",
    PORTAL_API_BROKEN:
      "O portal de acesso da AWS devolveu uma resposta inesperada, possivelmente porque a AWS o mudou. Por enquanto, você pode mudar para o método OIDC na página de configurações.",
  },
};
