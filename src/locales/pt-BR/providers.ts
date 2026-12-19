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
  sourceKindHelp: {
    "identity-center":
      "Lê as contas e as funções atribuídas a você neste IAM Identity Center. Não tem configurações.",
    s3: "Lê um objeto de configuração do S3. Informe a URL do S3 abaixo.",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "AWS inacessível",
    expired: "Expirado",
    "not-connected": "Não conectado",
  },
  providersIntro:
    "Os providers buscam a configuração para o script. Cada provider ativado é passado ao script como uma fonte. O arquivo de configuração não é um provider e tem entrada própria no menu.",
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
  refreshAllHelp:
    "Busca dados de todos os providers ativados e executa o script novamente. Cada linha mostra o próprio resultado.",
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
  providerTooLarge:
    "A lista de providers é grande demais para sincronizar. Encurte os nomes, as chaves do S3 ou as URLs de início, ou remova um provider.",
  columnName: "Nome",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticação",
  columnSources: "Fontes de dados",
  providerSources: "Fontes de dados",
  providerSourcesHelp:
    "O que buscar desta conexão. Se você escolher as duas, o script recebe duas fontes deste provider.",
  providerSourcesRequired:
    "Escolha pelo menos uma fonte de dados. Sem nenhuma, este provider não busca nada.",
  providerSourcesNone: "Nenhuma",
  providerTags: "Tags",
  editorAddTitle: "Adicionar um provider",
  detailsTitle: "Detalhes do provider",
  detailsSettingsTitle: "Configurações",
  providerName: "Nome",
  providerNameHelp:
    "O nome mostrado na lista. Renomear mantém o login e os dados buscados.",
  providerNameFromSession:
    "O nome do sso-session no arquivo de configuração. Para renomeá-lo, edite o arquivo de configuração.",
  saveAndConnect: "Salvar e conectar",
  s3ListAfterConnect:
    "Depois de conectar, você pode escolher a conta e o conjunto de permissões em uma lista.",
  providerKind: "Tipo",
  providerKindHelp:
    "O S3 faz login com o IAM Identity Center. Um serviço local é um endpoint HTTP em 127.0.0.1.",
  projectKindHelp:
    "Lê os projetos AWS (Builder ID) em que este navegador fez login. Nenhum token é guardado. Um navegador só pode ter um, e ele sempre se chama “Projetos AWS”. Faz uma busca quando você o salva.",
  providerEnabled: "Ativado",
  providerEnabledHelp:
    "Um provider desativado mantém as configurações, mas não é buscado nem passado ao script.",
  cancel: "Cancelar",
  stateDisabled: "Desativado",
  stateSignedOut: "Sem login",
  stateNotFetched: "Ainda não buscado",
  uri: "URL do S3 (s3://bucket/key)",
  uriHelp:
    "O objeto de configuração, como s3://<bucket>/<chave> ou https://<bucket>.s3.<região>.amazonaws.com/<chave>. Salvar pede acesso somente ao host regional desse bucket.",
  s3Region: "Região do bucket",
  s3RegionHelp:
    "A região em que o bucket está. O padrão é o sso_region do sso-session. Com uma URL https://<bucket>.s3.<região>.amazonaws.com/<chave>, é usada a região da URL.",
  s3RegionDefaultChoice: (region: string) => `Padrão (${region})`,
  s3RegionOther: "Inserir uma região",
  s3RegionTyped: "Região",
  bucketRegionElsewhere: (region: string) =>
    `O bucket está em ${region}. Corrija a região e salve novamente.`,
  bucketRegionUnverified:
    "Não foi possível confirmar a região do bucket. Verifique o nome do bucket e a região e salve novamente.",
  startUrl: "URL de início do IAM Identity Center",
  startUrlHelp: "Por exemplo https://example.awsapps.com/start",
  oidcRegion: "Região OIDC",
  oidcRegionHelp:
    "Região da instância do IAM Identity Center, por exemplo ap-northeast-1.",
  accountId: "ID da conta AWS (12 dígitos)",
  accountIdHelp: "A conta que é dona da função que lê o objeto.",
  roleName: "Conjunto de permissões",
  accountChoice: "Conta da AWS",
  accountChoicePlaceholder: "Escolher uma conta",
  accountChoiceOther: "Digitar um ID de conta",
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
    "Escolha entre as seções [sso-session …] do arquivo de configuração. As sessões cujo IAM Identity Center já foi adicionado não aparecem.",
  identityCenterMethod: "Método de conexão",
  identityCenterMethodHelp:
    "A sessão do portal usa o login do seu navegador no portal de acesso da AWS; a extensão não guarda nenhum token. O OIDC também usa o login do seu navegador no IAM Identity Center e guarda apenas o registro de cliente e um token de acesso de uma hora, sem token de atualização. Depois que o token expira, sua próxima ação abre a janela de aprovação novamente, e ela se fecha sozinha enquanto esse login durar. Se a API do portal deixar de funcionar, você pode mudar temporariamente para o OIDC.",
  identityCenterMethodPortal: "Sessão do portal (padrão)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Esta URL de início tem o formato awsapps.com, então só o OIDC está disponível. Para usar a sessão do portal, altere o sso_start_url no arquivo de configuração para o formato app.aws (https://ssoins-….portal.<região>.app.aws). Você encontra essa URL em sso_start_url no ~/.aws/config ou nas configurações do IAM Identity Center no console.",
  identityCenterPortalUnavailable:
    "A sessão do portal precisa de uma URL de início no formato app.aws (https://ssoins-….portal.<região>.app.aws).",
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
    "Quando uma guia mostra um portal do IAM Identity Center que ainda não está configurado, oferece adicioná-lo aqui, no ícone da barra de ferramentas e no pop-up.",
  providerCacheMaxAgeLabel: "Minutos até buscar a lista novamente",
  providerCacheManual: "Somente manual",
  providerCacheMaxAgeHelp:
    "Ao abrir o pop-up ou a página de opções, um provider buscado há mais tempo que isso é buscado novamente. Logo após um login ou uma conexão, e ao atualizar manualmente, a busca sempre acontece.",
  portalTabDialogTitle: "Adicionar o portal",
  portalTabDialogMessage: (startUrl: string) =>
    `Adiciona ao arquivo de configuração uma seção [sso-session …] com sso_start_url = ${startUrl} e depois continua para a adição do provider.`,
  portalTabSessionName: "Nome do sso-session",
  portalTabAddFailed: (name: string) =>
    `Não foi possível adicionar [sso-session ${name}] ao arquivo de configuração.`,
  providersRefreshed: (updated: string) =>
    `${updated} provider(s) atualizado(s) a partir do arquivo de configuração.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) usa(m) um sso-session que não está mais no arquivo de configuração. Nada foi excluído. Adicione a sessão de volta ou remova o provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} provider(s) não têm mais um [sso-session] no arquivo de configuração. Eles foram mantidos, e salvar um deles o adiciona de volta.`,
  roleNameHelp:
    "Nome do conjunto de permissões do IAM Identity Center que lê o objeto. Pode conter * e é possível listar vários separados por vírgulas. É usado o primeiro padrão que corresponde a exatamente um conjunto de permissões atribuído.",
  signedInAs: "Conectado como",
  keyVariables: "Variáveis da chave S3",
  keyVariablesHelp:
    "Use na chave da URL do S3, por exemplo users/{sso_user_name}/roles.ini. Cada busca as substitui pelos valores do usuário que fez login.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} O provider não lê o S3 até que isso seja corrigido.`,
  iniS3ProblemNames: {
    "key-unknown": "Tem uma chave sws_s3_ que a extensão não conhece.",
    "url-invalid": "sws_s3_url não é uma URL do S3 (s3://bucket/key).",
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
  pendingHelp:
    "Conectar pede acesso ao IAM Identity Center e ao bucket do S3 deste provider e depois faz login. Nada é salvo nem buscado até você permitir.",
  pendingHelpIdentityCenter:
    "Conectar pede acesso ao IAM Identity Center deste provider e depois faz login. Nada é salvo nem buscado até você permitir.",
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
  lastFetchLocal: "Registrado somente neste navegador. Não é sincronizado.",
  loopback: "URL do serviço local",
  loopbackHelp: "Por exemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configurações do Session Workspace",
  optionsIntro:
    "Gerencie aqui os providers, o arquivo de configuração e o log de diagnóstico. O pop-up mostra apenas o estado da conexão e as ações.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Arquivo de configuração",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar com IA",
  sectionEffective: "Configuração efetiva",
  sectionTags: "Tags",
  tagsIntro:
    "As regras se aplicam de cima para baixo. Entre as regras que correspondem às tags de um perfil, a mais alta define a cor e o peso de ordenação dele. Os valores color e sws_priority do próprio perfil têm prioridade sobre todas as regras; para as cores, a configuração abaixo pode dar prioridade às regras.",
  tagPreferColorLabel:
    "Dar às cores das tags prioridade sobre a cor do próprio perfil",
  tagPreferColorHelp:
    "Quando ativado, um perfil que corresponde a uma regra com cor recebe a cor da regra mesmo que tenha a própria cor. Use quando todos os perfis tiverem uma cor, como acontece nas configurações trazidas do AESR. Os pesos de ordenação não são afetados.",
  tagsDetail:
    "Os perfis com uma tag em “Listar somente ao pesquisar” ficam fora da lista do pop-up até você pesquisar ou escolher a tag no pop-up. As cores aparecem na lista do pop-up e no cabeçalho do AWS Console. Os pesos de ordenação só se aplicam quando a ordem do pop-up é “Por sws_priority”.",
  tagRulesTitle: "Regras",
  tagRulesEmpty:
    "Nenhuma regra ainda. Escolha uma tag na lista abaixo ou digite um nome de tag para adicionar uma.",
  tagRuleListed: "Listagem",
  tagListingNames: {
    always: "Sempre listar",
    search: "Listar somente ao pesquisar",
  },
  tagRuleListedSearchHint:
    "Os perfis com esta tag ficam fora da lista do pop-up até você pesquisar ou escolher a tag no pop-up.",
  tagRuleColor: "Cor",
  tagRuleNoColor: "Sem cor",
  tagRuleColorCode: "Código de cor",
  tagRuleColorInvalid: "Digite um código de cor como #1a73e8.",
  tagRulePriority: "Peso de ordenação (sws_priority)",
  tagRulePriorityHelp: "Deixe em branco para não ter peso.",
  tagRulePriorityInvalid: (limit: number) =>
    `Digite um número inteiro de -${limit} a ${limit}.`,
  tagRuleMoveUp: "Subir",
  tagRuleMoveUpFor: (tag: string) => `Mover a regra de ${tag} para cima`,
  tagRuleMoveDown: "Descer",
  tagRuleMoveDownFor: (tag: string) => `Mover a regra de ${tag} para baixo`,
  tagRuleDelete: "Excluir",
  tagRuleDeleteFor: (tag: string) => `Excluir a regra de ${tag}`,
  tagAddLabel: "Nome da tag",
  tagAddHelp:
    "Letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres. Uma nova regra começa como “Sempre listar”.",
  tagAddButton: "Adicionar regra",
  tagAddInvalid:
    "Um nome de tag usa letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres.",
  tagAddDuplicate: (tag: string) => `Já existe uma regra para ${tag}.`,
  tagAddFull: (limit: number) => `Pode haver no máximo ${limit} regras.`,
  tagsInConfigTitle: "Tags na configuração",
  tagsInConfigHelp:
    "Tags dos perfis na configuração efetiva, com a quantidade de perfis de cada uma. Você pode adicionar uma regra para qualquer tag.",
  tagsInConfigEmpty:
    "Nenhuma tag na configuração ainda. Escreva-as no sws_tags de um perfil e elas aparecerão aqui.",
  tagCount: (count: number) =>
    count < 2 ? `${count} perfil` : `${count} perfis`,
  tagHasRule: "Tem regra",
  tagAddRuleFor: (tag: string) => `Adicionar uma regra para ${tag}`,
  optionsMenu: "Seções de configurações",
  optionsVersion: (version: string) => `Versão ${version}`,
  optionsProposalMark: "Proposta pendente",
  sectionAppearance: "Geral",
  appearanceTitle: "Exibição",
  appearanceIntro: "Aparência desta página de configurações e do pop-up.",
  sectionSession: "Sessões",
  sessionIntro:
    "Como as sessões são criadas e mantidas quando você alterna de função.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Compartilhe o estado desta extensão",
  stateReportIntro:
    "Cole isto ao relatar um problema. Inclui nomes de perfis, IDs de conta e nomes de funções exatamente como estão. Não inclui credenciais nem tokens.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Atualizar",
  stateReportSave: "Salvar em um arquivo",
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
    "Retoma automaticamente a sessão de uma função alternada e a renova antes que expire. Quando desativado, as sessões só são renovadas e retomadas quando você pedir.",
  detailsSummary: "Detalhes",
  helpButtonLabel: (name: string) => `Sobre “${name}”`,
  featureHelp: {
    sameAccountRole:
      "Ao escolher no pop-up outra função na mesma conta, você é perguntado se quer abri-la junto com a sessão atual ou fechar a sessão atual e ir para ela. Aberta junto, as duas sessões ficam abertas lado a lado.",
    resume:
      "Quando uma sessão expira, a página mostra um botão para retomar a função. Nada acontece até você clicar nele. Ao clicar, a função é retomada e a mesma página é aberta de novo.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Alternar para uma função em outra conta abre uma nova sessão, então produção e desenvolvimento podem ficar abertos ao mesmo tempo. O cabeçalho do AWS Console mostra a cor de cada perfil. Enquanto “${tabGroupingName}” estiver ativado, as guias de cada conta ficam em um grupo de guias próprio.`,
    tagFilter:
      "As tags que têm uma regra aparecem na parte de baixo da coluna da esquerda do pop-up. Clique em tags para listar só os perfis que têm todas elas e clique de novo em uma para tirá-la. A seleção fica guardada neste dispositivo.",
  },
  consoleEnhancementsLabel: "Alterações feitas no AWS Console",
  consoleEnhancementsHelp:
    "Alterações que esta extensão faz nas páginas do AWS Console. Você pode desativar cada uma.",
  consoleEnhancementNames: {
    headerTint: "Colorir o cabeçalho com a cor do perfil",
    quietSignOut: "Manter a guia atual ao sair",
    renewalNotice:
      "Mostrar um aviso quando uma sessão for renovada em segundo plano",
    japaneseMenuFit:
      "Ajustar o menu da conta em japonês (contorna um problema da AWS)",
    tabGrouping: "Agrupar as guias do Console por conta",
    sessionChooserNames: "Mostrar nomes de perfil no seletor de sessões da AWS",
    signedOutDialogGuard:
      "Não mudar para outra sessão quando o diálogo de sessão expirada for fechado",
    resumePrompt: "Mostrar um botão de retomar nas páginas com sessão expirada",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Se o perfil para o qual você alterna tiver uma cor, o cabeçalho do Console usa essa cor.",
    quietSignOut:
      "A AWS abre o seletor de sessões dela após cada saída. Quando ativado, isso acontece em uma guia em segundo plano e a página em que você está continua aberta.",
    renewalNotice:
      "Renovar uma sessão não muda nada na página. Quando ativado, a página mostra um aviso de que a sessão foi renovada.",
    japaneseMenuFit:
      "Em japonês, o menu da conta da AWS fica mais largo que a própria caixa, e os botões da borda só podem ser alcançados rolando. Quando ativado, o menu se alarga para caber.",
    tabGrouping:
      "Agrupa as guias por conta, com o nome de aws_account_name ou, se não houver, do alias da conta AWS. Contas sem nenhum dos dois não são agrupadas. Desativado por padrão.",
    sessionChooserNames:
      "O seletor de sessões da AWS lista as sessões por ID da conta e função. Isto adiciona o nome do perfil no topo de cada cartão e não muda mais nada.",
    signedOutDialogGuard:
      "Quando uma sessão expira, a AWS mostra um diálogo. Clicar fora dele ou pressionar Esc move a guia para outra sessão aberta sem perguntar. Quando ativado, essas ações não fazem nada. O botão de login do diálogo recarrega a mesma página.",
    resumePrompt:
      "Mostra o botão “Retomar esta função” em uma página cuja sessão expirou. Quando desativado, você ainda pode retomar pelo pop-up.",
  },
  consoleEnhancementDetail: {
    renewalNotice: "O aviso existe para você lembrar que as sessões expiram.",
    tabGrouping: "As guias em grupos que você criou não são movidas.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Alternar a partir de uma sessão aberta na mesma conta",
  sameAccountSwitchingHelp:
    "Se a sessão de source_profile não estiver aberta, mas exatamente uma sessão na mesma conta estiver, a alternância é feita a partir dela.",
  sameAccountSwitchingDetail:
    "No ~/.aws/config, um role_arn é alcançado a partir do seu source_profile, e por padrão a alternância é feita a partir dele. Esta configuração não concede permissões extras: a requisição é a mesma que a página Alternar função do Console envia, e a política de confiança da função continua decidindo. Só muda qual das suas sessões a envia.",
  sameAccountEntryLegend: "Ao escolher outra função na mesma conta",
  sameAccountEntryHelp:
    "O que acontece quando você escolhe uma função na mesma conta da guia atual. Escolher uma função em outra conta sempre adiciona uma sessão.",
  sameAccountEntryNames: {
    ask: "Perguntar sempre",
    add: "Adicionar uma sessão (como antes)",
    replace: "Substituir a sessão",
  },
  sameAccountEntryHelps: {
    ask: "Escolher entre adicionar e substituir a cada vez. Este é o padrão.",
    add: "O padrão da AWS. Cada função abre como uma sessão própria, com URL própria, então você fica com uma sessão a mais.",
    replace:
      "Fecha a sessão atual, alterna e abre a mesma página na nova sessão. O caminho é mantido e o número de sessões não muda.",
  },
  sameAccountEntryDetail: {
    ask: "Substituir fecha uma sessão, então não deve acontecer sem perguntar.",
    replace:
      "A alternância ainda parte da sessão de origem, então as funções não precisam confiar umas nas outras.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} dia` : `${days} dias`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
