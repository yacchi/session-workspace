import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyPtBR: ConfigurationCopy = {
  renewBeforeMinutesLabel: "Minutos antes da expiração para renovar",
  renewBeforeMinutesHelp:
    "A AWS decide por quanto tempo uma sessão dura. Aqui você define com quanto tempo de antecedência do fim ela é renovada.",
  renewalNoticeSecondsLabel: "Segundos de exibição",
  renewalNoticeSecondsHelp: "Zero mantém o aviso até ser dispensado.",
  autoRefreshLabel: "Intervalo da busca automática",
  autoRefreshHelp:
    "Quão desatualizada a configuração pode ficar, para todos os providers.",
  autoRefreshDetail:
    "A busca em si acontece quando a extensão está prestes a ser usada — uma guia do AWS Console sendo aberta, o pop-up sendo aberto, a página de configurações sendo aberta — e somente para um provider atrasado. Nada é buscado enquanto ninguém a usa.",
  autoRefreshNames: {
    "0": "Desativado",
    "15": "15 minutos",
    "60": "1 hora",
    "360": "6 horas",
    "1440": "24 horas",
  },
  effectiveIntro:
    "Os perfis realmente em uso: cada provider ativado e a configuração manual, passados pelo script. Um perfil que não aparece aqui não é usado em lugar nenhum.",
  effectiveRefresh: "Atualizar",
  effectiveEmpty:
    "Nenhuma configuração está ativa ainda. Busque dados de um provider ou ative a configuração manual.",
  effectiveRevision: (revision: string) =>
    `Revisão da configuração ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} de ${total} perfis alternáveis`,
  effectiveNotSwitchable:
    "Nenhum perfil alternável utilizável: não é possível alternar para nenhum perfil com esta configuração.",
  effectiveFilter: "Filtrar perfis",
  effectiveColumnsSummary: "Colunas exibidas",
  effectiveFilterHelp:
    "Compara com o nome do perfil, a conta, a função, a origem e as tags. Separe as palavras com espaços para exigir todas elas.",
  effectiveFilterEmpty: "Nenhum perfil corresponde ao filtro.",
  effectiveNoProfiles:
    "O script não deixou nenhum perfil. Verifique o que foi buscado ou a filtragem feita pelo script.",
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
  effectiveOriginManual: "Configuração manual",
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
  effectiveColorOwn: "próprio",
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
    "JavaScript que transforma o que foi buscado — e o que você digitou — em perfis de alternância de função, e também define o comportamento do pop-up e a lista que ele mostra. A conversão fica com o pipeline: todo o conteúdo passa por ele, então as cores, os filtros e os nomes de exibição são todos definidos ali. Os itens opcionais controls e visibleProfiles escolhem os controles do pop-up e os perfis que ele lista. O script pertence à definição do provider e é compartilhado por todos os providers, nunca mantido por provider. Um script padrão já vem instalado.",
  manualHelp:
    "Cole um INI e ative-o. Um INI em formato AESR pode ser colado como está. Isto não é um dos providers: fica ao lado deles e está sempre disponível. Tudo o que você colar aqui passa pelo script junto com cada provider ativado e participa da configuração efetiva.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Ativar configuração",
  manualDiagnosticLine: (line: string) => `Linha ${line}:`,
  manualValidating: "Validando a configuração…",
  manualActivated: "Configuração ativada.",
  manualRejected: "A configuração foi rejeitada.",
  manualNoUsableProfile:
    "Não há perfil para ativar. Uma seção [sso-session] sozinha não pode ser ativada; adicione uma seção [profile …] que a use.",
  manualFailed: "Falha ao ativar a configuração.",
  fieldInvalid: (label: string) => `O valor de ${label} é inválido.`,
  originsRevoked:
    "Você está conectado, mas esta conexão não tem permissão para acessar a AWS. Clique em Conectar para permitir novamente.",
  notConnectedYet:
    "Ainda não conectado. Clicar em Conectar pede permissão para acessar a AWS e para o login.",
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
    "Escolha se a configuração fica somente neste navegador ou acompanha você nas suas outras máquinas pelo Chrome sync. A escolha pertence a este perfil do Chrome e nunca é sincronizada.",
  storageSynced:
    "Sincronizado: definições dos providers, configurações de exibição, a configuração manual (INI) e o script.",
  storageNotSynced:
    "Nunca sincronizado: o estado de autorização (o token de acesso, o segredo do cliente OIDC, as credenciais temporárias da AWS), os diagnósticos, o registro de sessões, as transições pendentes, o estado da renovação automática, a posição da janela de aprovação, a seção das configurações aberta por último nesta página e a configuração buscada do S3 (ela é buscada de novo a partir da sua definição).",
  storageMode: "Local de armazenamento",
  storageModeNames: {
    local: "Somente este navegador",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "Com o Chrome sync, as configurações acima acompanham cada máquina com login feito no mesmo perfil do Chrome.",
  storageApply: "Alterar local de armazenamento",
  storageSwitchedToSync:
    "Alterado para o Chrome sync. A configuração atual foi enviada.",
  storageSwitchedToLocal:
    "Alterado para somente este navegador. Os valores sincronizados foram copiados para cá e nada mais é gravado no sync. A cópia sincronizada foi mantida para que suas outras máquinas continuem funcionando.",
  storageSwitchFailed: "Falha ao alterar o local de armazenamento.",
  storageBudgetTitle: "Uso da sincronização",
  storageBudgetItem: "Item",
  storageBudgetSize: "Tamanho compactado",
  storageBudgetState: "Estado",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total usado: ${used} de ${budget} (limite do Chrome sync ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Configuração manual (INI)",
    "configuration.script": "Script",
    "configuration.provider.settings": "Definições dos providers",
    "settings.ui": "Configurações de exibição",
  },
  storageStateNames: {
    synced: "Sincronizado",
    "local-mode": "Somente este navegador",
    pending: "Ainda não gravado no sync (não é problema de espaço)",
    "too-large": "Grande demais para sincronizar; mantido localmente",
    "quota-exceeded": "Sem espaço no sync; mantido localmente",
    absent: "Não definido",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Mantido localmente porque a área sincronizada está cheia (total ${used} de ${budget}). Ela está ocupada por ${filled}.`,
  storageQuotaNothingStored:
    "nenhum item desta extensão (outra coisa está usando a área sincronizada)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Alguns itens não puderam ser sincronizados e estão guardados somente neste navegador: ${detail}`,
  storageRemoteChanged:
    "A configuração foi alterada em outra máquina; esta página foi atualizada.",
  storageLocalTitle: "Mantido somente nesta máquina",
  storageLocalSource: "Dados de fonte buscados",
  storageLocalCache: "Configuração gerada pelo script (cache)",
  storageLastRun: (when: string) => `Última execução do script: ${when}`,
  storageNeverRun: "O script ainda não foi executado.",
  storageCacheStale: (code: string, when: string) =>
    `O script está falhando desde ${when} (${code}). A configuração em uso é a última que funcionou.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Salvar",
  scriptUnsaved:
    "Alterações não salvas. Nada aqui é executado até você salvar.",
  scriptSaveNeedsTrial:
    "Execute primeiro “Testar sem salvar”. Um script só é instalado depois de mostrar que funciona com as suas fontes reais.",
  scriptRestoreDefault: "Restaurar o padrão",
  scriptRestoreDefaultHelp:
    "Descarta suas edições e restaura o script que a extensão traz.",
  scriptRestoreConfirm: "Descartar o script no editor e restaurar o padrão?",
  scriptIsDefault: "Este ainda é o script padrão.",
  scriptTypesTitle: "Referência de tipos",
  scriptTypesHelp:
    "As fontes que o seu script recebe e os perfis que ele devolve. Este é o arquivo que a extensão traz, sem alterações, então uma cópia dele ao lado do seu script dá ao seu editor os mesmos tipos.",
  scriptTypesFile: (path: string) => `Incluído como ${path}`,
  assistantEntry: "Escrever com IA",
  assistantTarget: (name: string) => `Pedido sobre: ${name}`,
  aiMessageHelp:
    "Ao clicar em “Perguntar a um agente de IA”, é copiado um pedido para você colar no agente, e esta página responde às perguntas do agente. O agente lê as configurações atuais e pergunta a você o que deseja, com exemplos concretos; responda a ele lá. O agente pode verificar e testar as configurações manuais e os scripts propostos com a sua entrada real, mostrar o que propõe e buscar os providers de novo. Somente enquanto “Deixar a IA adotar” estiver ativado ele também pode adotar as próprias propostas; caso contrário, uma proposta nunca é salva nem ativada até que você mesmo a adote. “Copiar mensagem” monta uma mensagem com os tipos, o script atual e o formato da entrada anexados, para uma IA como o Claude Code ou o claude.ai.",
  aiMessageIncludeValues: "Incluir os valores reais da entrada",
  aiMessageValuesOff:
    "São incluídos somente os tipos e as quantidades das fontes, e o formato e as quantidades da configuração manual e da configuração efetiva. Os nomes de chaves entram apenas para chaves conhecidas (as chaves de configuração da AWS e as chaves desta extensão); as demais chaves são contadas sem o nome. Nomes e valores de perfis, os detalhes de uma falha de prévia e o texto dos diagnósticos não entram. Os resultados das prévias e o contexto que o agente recebe seguem a mesma regra. O script atual entra como foi escrito. A mensagem copiada e o que o agente recebe vão para o serviço externo em que você colar esses dados.",
  aiMessageValuesOn:
    "Valores reais, como IDs de conta, nomes de função, URLs de início e nomes de perfis, além do texto da configuração manual, entram na mensagem e nos resultados que o agente recebe. A mensagem copiada e esses resultados vão para o serviço externo em que você colar esses dados.",
  aiMessageCopy: "Copiar mensagem",
  aiMessageCopied: "Mensagem copiada.",
  aiMessageCopyFailed: "Não foi possível copiar a mensagem.",
  aiAgentButton: "Perguntar a um agente de IA",
  aiAgentStop: "Parar",
  aiAgentWaiting:
    "Aguardando: o pedido foi copiado. Cole-o em um agente de IA. (Falhas de conexão no console antes de a IA iniciar a bridge (serve) são normais.)",
  aiAgentConnected: (kind: string) => `Conectado. Último pedido: ${kind}.`,
  aiAgentIdle:
    "A conexão com a bridge (serve) foi perdida. Peça à IA que verifique se o serve está em execução e que o inicie de novo, se tiver parado.",
  aiAgentKinds: {
    context: "leitura do contexto",
    inspect: "uma inspeção da entrada",
    preview: "uma execução de prévia",
    refresh: "uma nova busca de provider",
    apply: "uma adoção",
  },
  aiAgentStopped: "Parado.",
  aiAgentExpired: (minutes: number) =>
    `Encerrado após ${minutes} minutos sem atividade. Clique em “Retomar escuta” para continuar.`,
  aiAgentReplaced: "Substituído por um novo pedido.",
  aiAgentResume: "Retomar escuta",
  aiAgentResumed: "Escutando novamente.",
  aiAgentReloaded:
    "A página foi recarregada, então agora ela não está escutando. Clique em “Retomar escuta” para continuar com o mesmo pedido; não há um novo pedido para colar.",
  aiAgentRefused:
    "O programa que respondeu na porta recusou esta página ou não pôde comprovar que é a bridge deste pedido. Pode ser a bridge de um pedido antigo ou outro programa. Entregue à IA o novo pedido ou confirme que o pedido que ela está usando é o mais recente.",
  aiAgentCopyFailed:
    "Não foi possível copiar o pedido, então nenhum agente está escutando.",
  aiAgentPendingTitle: "Uma proposta da IA (ainda não adotada)",
  aiAgentPendingNote:
    "Adotar ativa a configuração manual, salva as configurações e os providers e salva o script, passando pelas mesmas verificações de quando você os salva. Adotar um provider pode pedir permissão para acessar a fonte dele. Adotar tudo faz primeiro a configuração manual, depois as configurações, os providers e o script.",
  aiProposalItems: {
    manualIni: "Configuração manual",
    settings: "Configurações",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: diferenças em relação ao editor (+ adicionado, - removido)`,
  aiPlanDiff: (item: string) =>
    `${item}: diferenças em relação aos valores atuais (+ adicionado, ~ alterado, - removido)`,
  aiSettingsNone: "Nenhuma configuração mudaria.",
  aiProvidersNone: "Nenhum provider é adicionado, removido ou alterado.",
  aiProvidersEffect:
    "A configuração efetiva não muda até que os providers sejam buscados de novo depois da adoção. Adotar não busca nada.",
  aiPlanFailed: (code: string) => `Não passou nas verificações: ${code}`,
  aiPlanUnavailable:
    "Não foi possível calcular a diferença em relação aos valores atuais.",
  aiProposalSame: "Igual ao editor.",
  aiEffectiveTitle: "Como a configuração efetiva muda",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Perfis ${before.profileCount} → ${after.profileCount} (utilizáveis ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "Nenhum perfil é adicionado, removido ou alterado.",
  aiEffectiveUnavailable: "Não foi possível calcular a mudança.",
  aiAdoptItem: {
    manualIni: "Adotar a configuração manual",
    settings: "Adotar as configurações",
    providers: "Adotar os providers",
    script: "Adotar o script",
  },
  aiAdoptAll: "Adotar ambos",
  aiAdopting: "Adotando…",
  aiAdopted: (item: string) => `Adoção concluída: ${item}.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `Falha na adoção de ${item}: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `A adoção de ${item} foi ignorada, porque a configuração manual não pôde ser adotada.`,
  aiAgentDiscard: "Descartar",
  aiSignInRequest: (name: string) =>
    `A IA está aguardando você fazer login em “${name}” para buscar de novo.`,
  aiSignInButton: "Fazer login",
  aiDelegateLabel: "Deixar a IA adotar",
  aiDelegateNote:
    "Enquanto isto estiver ativado, a IA pode adotar propostas sem me perguntar. Um provider que precise de uma permissão que eu não concedi fica pendente. Adicionar um provider, excluir um e alterar de onde um provider lê (o tipo, as fontes, a localização no S3, a implantação do IAM Identity Center ou o endpoint) nunca são adotados pela IA; ficam pendentes até que eu os adote. Esta opção é desativada quando a conexão termina ou cai, e não é salva.",
  aiAgentActed: (message: string) => `Feito pela IA: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}: é necessário um acesso que você ainda não concedeu, então a adoção ficou pendente. Clique em “Adotar os providers” para continuar.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: adicionar, excluir ou alterar de onde um provider lê exige a sua própria adoção, então a adoção ficou pendente. Clique em “Adotar os providers” para continuar.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `A IA buscou os providers de novo (${succeeded} de ${total} tiveram sucesso).`,
  previewRun: "Testar sem salvar",
  previewResultsTitle: "Execução de teste",
  previewNoProfiles:
    "Esta execução não gerou nenhum perfil. Verifique a filtragem do script ou o que as fontes realmente contêm.",
  previewRunning: "Executando a prévia…",
  previewNotSaved:
    "Isto é uma prévia. O script não foi instalado, e a configuração ativa, o cache e o estado da busca não foram alterados.",
  previewSucceeded: "Execução de prévia concluída. Nada foi salvo.",
  previewFailed: "A prévia falhou. Nada foi salvo.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Informado pelo sandbox: ${detail}`,
  previewNoDetail: "O sandbox não informou nada além do código.",
  previewSources: (names: string) => `Fontes usadas: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "É necessária uma ação explícita do usuário.",
    SCRIPT_SYNTAX_INVALID:
      "O script não pôde ser compilado em uma função (erro de sintaxe).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval e Function não estão disponíveis para um script.",
    SCRIPT_INPUT_OVERSIZED: "A entrada excede o limite de tamanho.",
    SCRIPT_OUTPUT_INVALID: "O resultado devolvido não tem um formato válido.",
    SCRIPT_OUTPUT_OVERSIZED: "O resultado devolvido é grande demais.",
    SCRIPT_NONDETERMINISTIC:
      "A mesma entrada produziu dois resultados diferentes; um script precisa ser reproduzível.",
    SCRIPT_TIMEOUT:
      "A execução ultrapassou o limite de dois segundos e foi interrompida. Procure um loop infinito ou processamento pesado.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "O sandbox não pôde ser preparado, então a execução nunca começou.",
    SCRIPT_HOST_UNAVAILABLE:
      "Não foi possível preparar uma página para executar o script, então a execução nunca começou.",
    SCRIPT_MESSAGE_INVALID: "A comunicação com o sandbox não era válida.",
    SCRIPT_CONTRACT_MISMATCH:
      "O primeiro argumento é a coleção de fontes; leia sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "A execução com a entrada de exemplo falhou.",
    SCRIPT_RESULT_INVALID:
      "O script lançou uma exceção, ou o resultado não pôde ser lido como uma configuração.",
    CONFIGURATION_CHANGED: "A configuração ativa mudou durante a execução.",
    CONFIRMATION_REQUIRED: "É necessária uma confirmação.",
    SCRIPT_SOURCE_MISSING:
      "Esta máquina ainda não tem dados buscados. Busque dados de um provider primeiro.",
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
      "Não foi possível confirmar o login no portal de acesso da AWS. Faça login e clique de novo.",
    PORTAL_WINDOW_REFUSED:
      "Não foi possível abrir a janela do portal de acesso da AWS.",
    PORTAL_API_BROKEN:
      "A API do portal de acesso da AWS devolveu uma resposta diferente da esperada (possivelmente uma mudança no lado da AWS). Você pode alternar temporariamente para o método OIDC na página de configurações.",
  },
};
