import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyPtBR: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutos antes da expiração para renovar",
  renewBeforeMinutesHelp:
    "A AWS define quando uma sessão expira. Escolha quantos minutos antes disso ela é renovada.",
  renewalNoticeSecondsLabel: "Segundos de exibição",
  renewalNoticeSecondsHelp: "0 mantém o aviso na tela até você fechá-lo.",
  autoRefreshLabel: "Intervalo da busca automática",
  autoRefreshHelp:
    "Quanto tempo esperar antes de buscar de novo. Vale para todos os providers.",
  autoRefreshDetail:
    "Só são buscados os providers cujo intervalo já passou, quando você abre uma guia do AWS Console, o pop-up ou a página de configurações. Nada é buscado enquanto nenhum deles estiver aberto.",
  autoRefreshNames: {
    "0": "Desativado",
    "15": "15 minutos",
    "60": "1 hora",
    "360": "6 horas",
    "1440": "24 horas",
  },
  effectiveIntro:
    "Os perfis em uso agora: cada provider ativado e o arquivo de configuração, passados pelo script. Um perfil que não aparece aqui não é usado.",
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
  effectiveFilterHelp:
    "Filtra por nome do perfil, conta, função, provider e tags. Separe as palavras com espaços para mostrar só os perfis que correspondem a todas elas.",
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
    "JavaScript que cria os perfis de alternância de função a partir do que foi buscado e do arquivo de configuração, e define o que o pop-up mostra. É aqui que você altera cores, filtros e nomes de exibição. Um único script é compartilhado por todos os providers. No início, é o script padrão.",
  manualHelp:
    "Configurações alteradas em relação ao padrão, providers do IAM Identity Center e regras de tags, escritos como INI. Ativá-lo atualiza os outros painéis, e as alterações feitas neles são escritas aqui. Um INI em formato AESR funciona como está. Ele passa pelo script junto com cada provider ativado.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Ativar configuração",
  manualDiagnosticLine: (line: string) => `Linha ${line}:`,
  manualValidating: "Validando a configuração…",
  manualActivated: "Configuração ativada.",
  manualRejected: "A configuração tem erros e não foi ativada.",
  manualNoUsableProfile:
    "Não há perfil para ativar. Uma seção [sso-session] sozinha não pode ser ativada; adicione uma seção [profile …] que a use.",
  manualFailed: "Falha ao ativar a configuração.",
  fieldInvalid: (label: string) => `O valor de ${label} é inválido.`,
  originsRevoked:
    "Você está conectado, mas a extensão não tem permissão para acessar a AWS. Clique em Conectar para permitir novamente.",
  notConnectedYet:
    "Ainda não conectado. Clique em Conectar, permita o acesso à AWS e faça login.",
  diagnosticsTitle: "Diagnósticos",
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
    "Escolha se a configuração fica somente neste navegador ou é sincronizada com seus outros dispositivos pelo Chrome sync. Esta escolha não é sincronizada.",
  storageSynced:
    "Sincronizado: definições dos providers, configurações de exibição, o arquivo de configuração e o script.",
  storageNotSynced:
    "Não sincronizado: as credenciais (o token de acesso, o segredo do cliente OIDC, as credenciais temporárias da AWS), os diagnósticos, a lista de sessões, as alternâncias em andamento, o estado da renovação automática, a posição da janela de aprovação, a última seção aberta na página de configurações e a configuração buscada do S3 (ela pode ser buscada de novo a partir da definição do provider).",
  storageMode: "Local de armazenamento",
  storageModeNames: {
    local: "Somente este navegador",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Com “Chrome sync”, a configuração é sincronizada com seus outros dispositivos conectados ao mesmo perfil do Chrome.",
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
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total usado: ${used} de ${budget} (limite do Chrome sync ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Arquivo de configuração",
    "configuration.script": "Script",
    "configuration.provider.settings": "Definições dos providers",
    "settings.ui": "Configurações de exibição",
  },
  storageStateNames: {
    synced: "Sincronizado",
    "local-mode": "Somente este navegador",
    pending: "Ainda não sincronizado (ainda há espaço de sincronização)",
    "too-large": "Grande demais para sincronizar; mantido localmente",
    "quota-exceeded": "Não sincronizado: sem espaço de sincronização",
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
    "Os tipos das fontes que o seu script recebe e dos perfis que ele retorna. Copie este arquivo ao lado do seu script para ter autocompletar no seu editor.",
  scriptTypesFile: (path: string) => `Arquivo incluído: ${path}`,
  assistantEntry: "Escrever com IA",
  assistantTarget: (name: string) => `Pedido sobre: ${name}`,
  aiMessageHelp:
    "Clique em “Perguntar a um agente de IA” para copiar um pedido e cole-o em um agente de IA; esta página responde ao agente enquanto ele trabalha. O agente lê as configurações atuais e pergunta a você, com exemplos, o que deseja mudar. Responda a ele lá. Ele pode verificar e executar prévias de configurações manuais e scripts, mostrar as propostas dele e buscar os providers de novo. Ele só adota as próprias propostas enquanto “Deixar a IA adotar” estiver ativado; caso contrário, nada é salvo nem ativado até que você adote. “Copiar mensagem” copia uma mensagem com os tipos, o script atual e o formato da sua entrada, para colar em uma IA como o Claude Code ou o claude.ai.",
  aiMessageIncludeValues: "Incluir os valores reais da entrada",
  aiMessageValuesOff:
    "A mensagem inclui somente os tipos e as quantidades das fontes, e o formato e as quantidades do arquivo de configuração e da configuração efetiva. Os nomes de chaves entram apenas para chaves conhecidas (as chaves de configuração da AWS e as chaves desta extensão); as demais chaves são apenas contadas. Nomes de perfis, valores, detalhes de falhas de prévia e mensagens de diagnóstico ficam de fora, e o mesmo vale para os resultados das prévias e o contexto que o agente recebe. O script atual entra como foi escrito. A mensagem e o que o agente recebe vão para o serviço externo em que você os colar.",
  aiMessageValuesOn:
    "Valores reais, como IDs de conta, nomes de função, URLs de início, nomes de perfis e o texto do arquivo de configuração, entram na mensagem e no que o agente recebe. Ambos vão para o serviço externo em que você os colar.",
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
    "Adotar ativa o arquivo de configuração e salva as configurações, os providers e o script, com as mesmas verificações de quando você os salva. Adotar providers pode pedir permissão para acessar as fontes deles. “Adotar tudo” adota nesta ordem: arquivo de configuração, configurações, providers, script.",
  aiProposalItems: {
    manualIni: "Arquivo de configuração",
    settings: "Configurações",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: mudanças em relação ao editor (+ adicionado, - removido)`,
  aiPlanDiff: (item: string) =>
    `${item}: mudanças em relação aos valores atuais (+ adicionado, ~ alterado, - removido)`,
  aiSettingsNone: "Nenhuma configuração muda.",
  aiProvidersNone: "Nenhum provider é adicionado, removido ou alterado.",
  aiProvidersEffect:
    "A configuração efetiva só muda depois que os providers forem buscados de novo. Adotar não os busca.",
  aiPlanFailed: (code: string) => `Não passou nas verificações: ${code}`,
  aiPlanUnavailable:
    "Não foi possível calcular as mudanças em relação aos valores atuais.",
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
    settings: "Adotar as configurações",
    providers: "Adotar os providers",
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
    "Enquanto isto estiver ativado, a IA pode adotar as propostas dela sem perguntar a você. Ela não adota um provider que precise de uma permissão que você não concedeu, a adição ou exclusão de um provider, nem uma mudança de onde um provider lê (o tipo, as fontes, a URL do S3, a instância do IAM Identity Center ou o endpoint); isso fica pendente até que você adote. Esta opção é desativada quando a conexão termina ou cai, e não é salva.",
  aiAgentActed: (message: string) => `Feito pela IA: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} precisa de um acesso que você ainda não concedeu, então ficou pendente. Clique em “Adotar os providers” para continuar.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} adiciona ou exclui um provider, ou muda de onde um provider lê, então a IA deixou isso para você. Clique em “Adotar os providers” para adotar.`,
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
