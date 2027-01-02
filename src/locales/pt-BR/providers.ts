import type { ProvidersCopy } from "../en/providers";

export const providersCopyPtBR: ProvidersCopy = {
  select: "Provider para a ação",
  selectHelp: "O provider ao qual Conectar, Buscar e Desconectar se aplicam.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Serviço local",
    project: "Projetos AWS (Builder ID)",
  },
  projectProviderName: "Projetos AWS",
  sourceKindNames: {
    "identity-center": "API do Identity Center (contas e funções)",
    s3: "Objeto S3",
    loopback: "Serviço local",
    project: "Lista de projetos",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "AWS inacessível",
    expired: "Expirado",
    "not-connected": "Não conectado",
  },
  providersIntro: "Os providers de onde a configuração é obtida.",
  providersHelp: "Cada provider ativado é passado ao script como uma fonte.",
  providersEmpty: "Nenhum provider configurado ainda.",
  providersUnreadable:
    "Não foi possível ler a lista de providers. Nada foi excluído.",
  providersNone: "Nenhum provider está configurado.",
  providerAdd: "Adicionar provider",
  providerRemove: "Remover",
  providerRemoveTitle: "Remover provider",
  providerRemoveConfirm: (name: string) =>
    `Remover o provider “${name}”? O login dele e os dados buscados também são removidos.`,
  providerRemoveSession: (session: string) =>
    `[sso-session ${session}] no arquivo de configuração também é removido.`,
  rowDetails: "Detalhes",
  rowEnable: "Ativar",
  rowRunning: "Em andamento",
  rowSignIn: "Fazer login",
  listStatusScope: "Lista de providers:",
  refreshAll: "Atualizar tudo",
  refreshRunning: "Atualizando…",
  refreshSkipped: "Ignorado: desativado.",
  refreshNone: "Nenhum provider está ativado. Ative um primeiro.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `Atualização concluída: ${result.ok} de ${attempted} ${attempted < 2 ? "provider ativado" : "providers ativados"}.`,
    ];
    if (result.failed > 0)
      parts.push(`${result.failed} com falha. Cada linha mostra o motivo.`);
    if (result.skipped > 0)
      parts.push(
        `${result.skipped} ${result.skipped < 2 ? "provider desativado ignorado" : "providers desativados ignorados"}.`,
      );
    return parts.join(" ");
  },
  detailsEdit: "Editar configurações",
  detailsClose: "Fechar",
  discardTitle: "Descartar alterações",
  discardMessage:
    "Você tem alterações não salvas. Descartá-las e voltar aos detalhes?",
  discardKeep: "Continuar editando",
  discardConfirm: "Descartar alterações",
  providerListFull: (limit: number) =>
    `Pode haver no máximo ${limit} providers. Remova um provider primeiro.`,
  columnName: "Nome",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticação",
  columnSources: "Fontes de dados",
  providerSources: "Fontes de dados",
  providerSourcesHelp:
    "Escolha o que ler; cada escolha chega ao script como uma fonte.",
  providerSourcesRequired:
    "Escolha pelo menos uma fonte de dados. Sem nenhuma, este provider não busca nada.",
  providerSourcesNone: "Nenhuma",
  providerTags: "Tags",
  editorAddTitle: "Adicionar um provider",
  detailsTitle: "Detalhes do provider",
  detailsSettingsTitle: "Configurações",
  providerName: "Nome",
  providerNameHelp: "O nome exibido na lista.",
  providerNameFromSession:
    "O nome do [sso-session]. Altere-o no arquivo de configuração.",
  saveAndConnect: "Salvar e conectar",
  s3ListAfterConnect:
    "Depois de conectar, você pode escolher a conta e o conjunto de permissões em uma lista.",
  providerKind: "Tipo",
  projectKindHelp:
    "Lê os projetos da AWS (Builder ID) em que este navegador fez login.",
  providerEnabled: "Ativado",
  providerEnabledHelp:
    "Enquanto estiver desligado, nada é buscado nem passado ao script.",
  cancel: "Cancelar",
  stateDisabled: "Desativado",
  stateSignedOut: "Sem login",
  stateNotFetched: "Ainda não buscado",
  uri: "URL do S3 (s3://bucket/key)",
  uriHelp:
    "Digite s3://<bucket>/<chave> (https://<bucket>.s3.<região>.amazonaws.com/<chave> também funciona).",
  s3Region: "Região do bucket",
  s3RegionHelp: "A região do bucket. O padrão é sso_region.",
  s3RegionDefaultChoice: (region: string) => `Padrão (${region})`,
  s3RegionOther: "Inserir uma região",
  s3RegionTyped: "Região",
  bucketRegionElsewhere: (region: string) =>
    `O bucket está em ${region}. Corrija a região e salve novamente.`,
  bucketRegionUnverified:
    "Não foi possível confirmar a região do bucket. Verifique o nome do bucket e a região e salve novamente.",
  startUrl: "URL de início do IAM Identity Center",
  oidcRegion: "Região OIDC",
  accountId: "ID da conta AWS (12 dígitos)",
  accountIdHelp: "A conta que é dona da função que lê o objeto.",
  roleNameNote: "O conjunto de permissões que lê o objeto.",
  roleName: "Conjunto de permissões",
  accountChoice: "Conta da AWS",
  accountChoicePlaceholder: "Escolher uma conta",
  accountChoiceOther: "Digitar um ID de conta",
  s3UrlPerRole: "Usar uma URL do S3 para cada conjunto de permissões",
  s3UrlPerRoleNote:
    "É usada a primeira linha que corresponde a um conjunto de permissões atribuído.",
  s3UrlRowAdd: "Adicionar um conjunto de permissões",
  s3UrlsDiffer:
    "Todas as URLs do S3 devem usar o mesmo bucket e a mesma região.",
  roleChoice: "Conjuntos de permissões atribuídos",
  roleChoicePlaceholder: "Escolher para preencher o campo abaixo",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Conecta a ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] do arquivo de configuração. Conecta a ${startUrl} (${region}). Altere-o lá.`,
  identityCenterSessionHelp:
    "Escolha o [sso-session] do arquivo de configuração para um IAM Identity Center ainda não adicionado.",
  identityCenterMethod: "Método de conexão",
  identityCenterMethodHelp:
    "A sessão do portal é o padrão; o OIDC serve para quando a API do portal não funciona.",
  identityCenterMethodPortal: "Sessão do portal (padrão)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Com esta URL de início, só o OIDC funciona. Para usar a sessão do portal, altere o sso_start_url para o formato app.aws.",
  portalAwaitingSignIn:
    "O portal de acesso da AWS foi aberto em uma nova janela. Depois que você fizer login, a janela se fecha e a operação continua.",
  portalSessionRemaining: "Tempo restante da sessão do portal",
  portalBroken:
    "A API do portal de acesso da AWS retornou uma resposta inesperada. A AWS pode tê-la alterado. Você pode mudar temporariamente para o OIDC.",
  portalSwitchToOidc: "Mudar temporariamente para OIDC",
  portalSwitchedToOidc:
    "Alterado para o OIDC. Faça login com Conectar. Para voltar à sessão do portal, altere “Método de conexão” em “Editar configurações”.",
  identityCenterNoSession:
    "Não há mais nenhum sso-session para adicionar. Adicione primeiro uma seção [sso-session …] ao arquivo de configuração e ative-o.",
  portalTabNotice: (startUrl: string) =>
    `Você pode adicionar o portal do IAM Identity Center que está aberto (${startUrl}).`,
  portalTabAdd: "Adicionar",
  portalTabDismiss: "Não adicionar",
  portalTabStop: "Não mostrar novamente",
  detectOpenPortalsLabel: "Detectar portais do IAM Identity Center abertos",
  detectOpenPortalsHelp:
    "Oferece adicionar um portal do IAM Identity Center aberto em uma aba e ainda não configurado.",
  providerCacheMaxAgeLabel: "Minutos até buscar a lista novamente",
  providerCacheManual: "Somente manual",
  providerCacheMaxAgeHelp:
    "Ao abrir o pop-up ou esta página, um provider buscado há mais tempo que isso é buscado de novo.",
  portalTabDialogTitle: "Adicionar o portal",
  portalTabDialogMessage: (startUrl: string) =>
    `Adicionar este portal do IAM Identity Center como provider e conectar? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `${updated} provider(s) atualizado(s) a partir do arquivo de configuração.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) usa(m) um sso-session que não está mais no arquivo de configuração. Nada foi excluído. Adicione a sessão de volta ou remova o provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} provider(s) não têm mais um [sso-session] no arquivo de configuração. Eles foram mantidos, e salvar um deles o adiciona de volta.`,
  roleNameHelp:
    "Pode conter *, e você pode listar vários separados por vírgula.",
  signedInAs: "Conectado como",
  keyVariables: "Variáveis da chave S3",
  keyVariablesHelp:
    "Use na chave do S3, por exemplo users/{sso_user_name}/roles.ini.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} O provider não lê o S3 até que isso seja corrigido.`,
  iniS3ProblemNames: {
    "key-unknown": "Tem uma chave sws_s3_ que a extensão não conhece.",
    "url-invalid": "sws_s3_url não é uma URL do S3 (s3://bucket/key).",
    "url-count-differs":
      "sws_s3_url deve ter uma única URL, ou uma para cada conjunto de permissões em sws_s3_role_name.",
    "urls-differ":
      "As URLs em sws_s3_url devem usar o mesmo bucket e a mesma região.",
    "region-invalid":
      "A região do S3 não é uma das que a extensão consegue ler.",
    "profile-retired":
      "sws_s3_profile não é mais lido. Use sws_s3_account_id e sws_s3_role_name no lugar.",
    "pattern-incomplete":
      "sws_s3_account_id e sws_s3_role_name devem ser definidos juntos.",
    "pattern-invalid":
      "sws_s3_account_id não é um ID de conta de 12 dígitos, ou sws_s3_role_name não é uma lista separada por vírgulas de até 8 nomes de conjuntos de permissões que podem conter *.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (corresponde a ${pattern})`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `Nenhum conjunto de permissões atribuído corresponde a ${patterns}. Atribuídos: ${candidates}. O objeto do S3 não é buscado.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} corresponde a mais de um conjunto de permissões: ${candidates}. O objeto do S3 não é buscado.`,
  fetchNoneAssigned: "nenhum",
  fetchNotSet:
    "Não definido. Edite o provedor e defina a conta e o conjunto de permissões. Até lá, o objeto do S3 não é obtido.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contém ${token}, que não é uma das variáveis {sso_user_name}, {sso_email} e {sso_attr:<chave>}.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} sws_sources não é usado até que isso seja corrigido.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources está vazio.",
    "sources-s3-without-url": "sws_sources tem s3, mas não há sws_s3_url.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources contém ${token}, que não é identity-center nem s3.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags contém ${token}, que não é uma tag (letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres). É ignorado.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags tem mais de ${max} tags. As demais são ignoradas.`,
  iniS3Declared: (session: string) =>
    `Definido por [sso-session ${session}] no arquivo de configuração. Altere-o ali.`,
  iniWriteBack: (session: string) =>
    `Vinculado a [sso-session ${session}] no arquivo de configuração. Salvar também o atualiza lá.`,
  iniWriteBackRefused: (session: string) =>
    `Esta alteração não pode ser escrita em [sso-session ${session}] no arquivo de configuração, então nada foi salvo.`,
  iniWriteBackFailed: (session: string) =>
    `A alteração foi salva, mas [sso-session ${session}] no arquivo de configuração não pôde ser atualizado.`,
  iniSessionNameTaken: (name: string) =>
    `O arquivo de configuração já tem [sso-session ${name}]. Escolha outro nome.`,
  iniSessionNameUnusable:
    "Este nome não pode ser usado em um [sso-session] no arquivo de configuração. Não use ], # ou ;.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `O arquivo de configuração tem [sso-session ${session}] para outro IAM Identity Center, então ele não está vinculado a este provider.`,
  iniNoticeNameDiffers: (session: string) =>
    `[sso-session ${session}] no arquivo de configuração é para este IAM Identity Center, mas não é usado porque o nome é diferente.`,
  pendingState: "Aguardando conexão",
  pendingFromManual: (session: string) =>
    `De [sso-session ${session}] no arquivo de configuração.`,
  pendingHelp: "Conectar pede acesso e depois faz login.",
  iniSettingsWriteBackRefused: (section: string) =>
    `Esta alteração não pode ser escrita em [${section}] no arquivo de configuração, então nada foi salvo.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `A alteração foi salva, mas [${section}] no arquivo de configuração não pôde ser atualizado.`,
  iniSettingsUpdated: (count: number) =>
    `${count} regra(s) de tags ou configuração(ões) atualizada(s) a partir do arquivo de configuração.`,
  iniTagRulesFull: (count: number, max: number) =>
    `${count} regra(s) de tags do arquivo de configuração não foi(ram) adicionada(s) porque já existem ${max} regras.`,
  iniSettingsProblem: (where: string) =>
    `${where} no arquivo de configuração não é usado porque este nome ou valor não é reconhecido.`,
  configFileFilled: (count: number) =>
    `${count} provider(s), regra(s) de tags ou configuração(ões) adicionado(s) ao arquivo de configuração.`,
  configFileSyncedMark: "Sincronizado",
  configFilePasteKept: (count: number) =>
    `${count} seção(ões) sincronizada(s) mantida(s) no final.`,
  configFilePasteUndo: "Desfazer",
  sessionRemaining: "Tempo restante da sessão",
  lastFetch: "Última busca",
  lastFetchNever: "Nunca buscado.",
  lastFetchOk: (when: string) => `Sucesso: ${when}.`,
  lastFetchFailed: (when: string, code: string) => `Falha: ${when} (${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `Falha: ${when}: ${reason} (${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "o servidor respondeu com um status de erro; no S3, verifique se existe um objeto nesse bucket e nessa chave",
    ACCESS_DENIED:
      "o acesso foi negado; verifique se a função tem a permissão s3:GetObject. Sem s3:ListBucket, o S3 também responde assim quando o objeto não existe",
    CONTENT_TYPE_REJECTED:
      "o Content-Type não é de um tipo lido como texto (por exemplo text/plain)",
    CONTENT_LENGTH_REJECTED:
      "o corpo é grande demais, está compactado ou seu tamanho não corresponde ao Content-Length",
    UTF8_REJECTED: "o corpo não é texto UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `Último sucesso: ${when}.`,
  loopback: "URL do serviço local",
  loopbackHelp: "Por exemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configurações do Session Workspace",
  sectionProvider: "Providers",
  providerSettingsTitle: "Configurações dos Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Arquivo de configuração",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar com IA",
  sectionEffective: "Configuração efetiva",
  sectionTags: "Tags",
  tagsIntro:
    "Para cada tag, defina a cor, o peso de ordenação e como os perfis dela aparecem na lista.",
  tagPreferColorLabel:
    "Dar às cores das tags prioridade sobre a cor do próprio perfil",
  tagPreferColorHelp:
    "Quando ligado, a cor de uma regra prevalece sobre a color do próprio perfil.",
  tagsDetail:
    "A regra correspondente mais alta define a cor e o peso de ordenação de um perfil. Perfis com uma tag em “Listar somente ao pesquisar” só aparecem quando você pesquisa ou escolhe a tag.",
  tagRulesTitle: "Regras",
  tagRulesEmpty: "Ainda não há regras.",
  tagRuleTag: "Tag",
  tagRuleActions: "Ações",
  tagRuleListed: "Listagem",
  tagListingNames: {
    always: "Sempre listar",
    search: "Listar somente ao pesquisar",
  },
  tagRuleColor: "Cor",
  tagRuleNoColor: "Sem cor",
  tagRuleColorCode: "Código de cor",
  tagRuleColorInvalid: "Digite um código de cor como #1a73e8.",
  tagRulePriority: "Peso de ordenação",
  tagRulePriorityHelp:
    "Gravado no arquivo de configuração como sws_priority. Deixe em branco para não ter peso.",
  tagRulePriorityNone: "Nenhum",
  tagMatch: "Aplicar se",
  tagMatchNone: "Não automaticamente",
  tagMatchProvider: "Pelo nome do provider",
  tagFromProvider: (names: string) => `Pelo nome do provider “${names}”.`,
  tagMatchHint:
    "As funções que atendem à condição recebem a tag automaticamente. Exemplo: Account(`*prod*`) && Role(`*Admin*`). * representa qualquer texto, && é e, || é ou, ! é não.",
  tagMatchCount: (count: number) => `Funções correspondentes: ${count}`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `Verifique perto do caractere ${position}. Exemplo: Account(\`*prod*\`)`,
    function: (position: number) =>
      `O nome no caractere ${position} não está disponível. Use Account ou Role.`,
    limit: () =>
      "A condição é longa demais ou tem parênteses aninhados demais.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${control} de ${tag}`,
  tagRulePriorityInvalid: (limit: number) =>
    `Digite um número inteiro de -${limit} a ${limit}.`,
  tagRuleMoveUpFor: (tag: string) => `Mover a regra de ${tag} para cima`,
  tagRuleMoveDownFor: (tag: string) => `Mover a regra de ${tag} para baixo`,
  tagRuleDelete: "Excluir",
  tagRuleDeleteFor: (tag: string) => `Excluir a regra de ${tag}`,
  tagRuleReorderFor: (tag: string) => `Reordenar a regra de ${tag}`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `Regra de ${tag} movida para a posição ${position}.`,
  tagAddLabel: "Nome da tag",
  tagAddHelp: "Letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres.",
  tagAddButton: "Adicionar regra",
  tagAddInvalid:
    "Um nome de tag usa letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres.",
  tagAddDuplicate: (tag: string) => `Já existe uma regra para ${tag}.`,
  tagAddFull: (limit: number) => `Pode haver no máximo ${limit} regras.`,
  tagProfileCount: "Perfis",
  tagProfileCountHelp: "Quantos perfis da configuração efetiva têm esta tag.",
  tagAddRuleFor: (tag: string) => `Adicionar uma regra para ${tag}`,
  optionsMenu: "Seções de configurações",
  optionsVersion: (version: string) => `Versão ${version}`,
  optionsProposalMark: "Proposta pendente",
  sectionAppearance: "Geral",
  appearanceTitle: "Exibição",
  sectionSession: "Sessões",
  sectionDiagnostics: "Diagnóstico",
  sessionDetailsIntro:
    "Abre a lista de sessões abertas em uma janela separada.",
  sessionDetailsOpen: "Abrir",
  sectionConsole: "AWS Console",
  stateReportTitle: "Compartilhe o estado desta extensão",
  stateReportIntro:
    "Ao relatar um problema, compartilhe este texto. Nomes de perfis, contas, funções e usuários são trocados por nomes provisórios como profile-1, e o mesmo nome sempre recebe o mesmo nome provisório. Não inclui credenciais nem tokens.",
  stateReportNames: "Incluir os nomes reais",
  stateReportNamesHint:
    "Inclui nomes de perfis, IDs de conta, nomes de funções e os nomes ou e-mails dos usuários. Não cole em um lugar público.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Atualizar",
  stateReportSave: "Salvar em um arquivo",
  stateReportProblem: "Informar um problema",
  stateReportSaved: (name: string) => `Salvo em downloads como ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Salvo em downloads como ${name}. O nome está na área de transferência.`,
  stateReportCopied: "Copiado.",
  stateReportCopyFailed:
    "Não foi possível gravar na área de transferência. Copie o texto da caixa abaixo.",
  stateReportFailed: "Não foi possível ler o estado.",
  themeLabel: "Aparência",
  themeNames: {
    system: "Igual ao navegador",
    light: "Claro",
    dark: "Escuro",
  },
  localeLabel: "Idioma",
  localeSystem: "Igual ao navegador",
  lifecycleAutomationLabel: "Automação de sessão",
  lifecycleAutomationHelp:
    "Permite que a extensão saia da sessão, retome sessões expiradas e atue nas sessões da lista.",
  helpButtonLabel: (name: string) => `Sobre “${name}”`,
  featureHelp: {
    sameAccountRole:
      "Escolher outra função na mesma conta pergunta se ela abre ao lado da sessão atual ou a substitui.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Funções de outras contas abrem como sessões separadas, então você pode manter várias abertas. Enquanto “${tabGroupingName}” estiver ligado, cada conta ganha seu próprio grupo de abas.`,
    tagFilter:
      "Clique em tags na parte de baixo da coluna da esquerda do pop-up para listar só os perfis que têm todas elas.",
  },
  consoleEnhancementNames: {
    headerTint: "Colorir o cabeçalho com a cor do perfil",
    quietSignOut: "Manter a guia atual ao sair",
    japaneseMenuFit:
      "Ajustar o menu da conta em japonês (contorna um problema da AWS)",
    tabGrouping: "Agrupar as guias do Console por conta",
    sessionChooserNames: "Mostrar nomes de perfil no seletor de sessões da AWS",
    askBeforeSoleSession:
      "Mostrar o seletor de sessões para links sem conta, mesmo com apenas uma sessão",
    signedOutDialogGuard:
      "Não mudar para outra sessão quando o diálogo de sessão expirada for fechado",
    resumePrompt: "Mostrar um botão de retomar nas páginas com sessão expirada",
  },
  consoleEnhancementHelp: {
    headerTint: "Colore o cabeçalho do console com a cor do perfil.",
    quietSignOut:
      "Abre o seletor de sessões da AWS em uma aba em segundo plano após sair, para que sua página continue aberta.",
    japaneseMenuFit:
      "Alarga o menu da conta da AWS em japonês para caber o conteúdo.",
    tabGrouping:
      "Agrupa as abas do console por conta; os grupos que você criou ficam como estão.",
    sessionChooserNames:
      "Adiciona o nome do perfil a cada cartão do seletor de sessões da AWS.",
    askBeforeSoleSession:
      "Ao abrir um link do Console sem conta, a AWS mostra o seletor de sessões mesmo com apenas uma sessão, em vez de entrar diretamente nela.",
    signedOutDialogGuard:
      "Clicar fora da caixa de diálogo de sessão expirada ou pressionar Esc não leva mais a outra sessão.",
    resumePrompt:
      "Uma página expirada mostra um botão para retomar a função; nada acontece até você clicar nele.",
  },
  sameAccountSwitchingLabel:
    "Alternar a partir de uma sessão aberta na mesma conta",
  sameAccountSwitchingHelp:
    "Sem uma sessão de source_profile aberta, a alternância é feita a partir da sessão aberta na mesma conta.",
  sameAccountEntryLegend: "Ao escolher outra função na mesma conta",
  sameAccountEntryNames: {
    ask: "Perguntar sempre",
    add: "Adicionar uma sessão (como antes)",
    replace: "Substituir a sessão",
  },
  sameAccountEntryHelps: {
    add: "Abre cada função como uma sessão própria.",
    replace: "Fecha a sessão atual, alterna e reabre sua página.",
  },
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} dia` : `${days} dias`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
