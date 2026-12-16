import type { ProvidersCopy } from "../en/providers";

export const providersCopyPtBR: ProvidersCopy = {
  select: "Provider para a ação",
  selectHelp: "O provider ao qual Conectar, Buscar e Desconectar se aplicam.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Serviço local nativo",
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
      "Lê as contas e as funções atribuídas no IAM Identity Center por meio do qual esta conexão é autorizada. Não tem configurações próprias.",
    s3: "Lê um objeto de configuração do S3. O endereço que ele lê é definido abaixo.",
  },
  authStateNames: {
    connected: "Conectado",
    unreachable: "AWS inacessível",
    expired: "Expirado",
    "not-connected": "Não conectado",
  },
  providersIntro:
    "Os providers de configuração definidos. Cada provider ativado contribui com exatamente uma fonte de dados para o script. A configuração manual tem entrada própria no menu.",
  providersEmpty: "Nenhum provider configurado ainda.",
  providersUnreadable:
    "Não foi possível ler a lista de providers. Nada foi excluído.",
  providersNone: "Nenhum provider está configurado.",
  providerAdd: "Adicionar provider",
  providerRemove: "Remover",
  providerRemoveTitle: "Remover provider",
  providerRemoveConfirm: (name: string) =>
    `Remover o provider “${name}”? A autorização dele e os dados buscados são removidos junto.`,
  rowDetails: "Detalhes",
  rowEnable: "Ativar",
  rowRunning: "Em andamento",
  rowSignIn: "Fazer login",
  listStatusScope: "Lista de providers:",
  refreshAll: "Atualizar tudo",
  refreshAllHelp:
    "Busca dados de todos os providers ativados e executa o script novamente. Cada provider informa o próprio resultado na sua linha.",
  refreshRunning: "Atualizando…",
  refreshSkipped: "Ignorado: desativado.",
  refreshNone: "Nenhum provider ativado para atualizar. Ative um primeiro.",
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
      parts.push(
        `${result.failed} com falha — cada falha é informada na própria linha.`,
      );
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
    "Esta edição tem alterações não salvas. Descartá-las e voltar aos detalhes?",
  discardKeep: "Continuar editando",
  discardConfirm: "Descartar alterações",
  providerTooLarge:
    "A lista de providers excederia o tamanho que pode ser sincronizado. Encurte os nomes, as chaves do S3 ou as URLs de início, ou remova um provider.",
  columnName: "Nome",
  columnKind: "Tipo",
  columnTarget: "Destino",
  portal: "Portal",
  columnAuth: "Autenticação",
  columnSources: "Fontes de dados",
  providerSources: "Fontes de dados",
  providerSourcesHelp:
    "O que esta conexão lê. Cada fonte de dados ativada contribui com uma entrada para o script, então uma conexão com as duas contribui com duas.",
  providerSourcesRequired:
    "Escolha pelo menos uma fonte de dados. Uma conexão que não lê nada não busca nada.",
  providerSourcesNone: "Nenhuma",
  editorAddTitle: "Adicionar um provider",
  detailsTitle: "Detalhes do provider",
  detailsSettingsTitle: "Configurações",
  providerName: "Nome",
  providerNameHelp:
    "O nome mostrado na lista. Renomear um provider nunca lhe custa a autorização nem os dados buscados.",
  providerKind: "Tipo",
  providerKindHelp:
    "O S3 autoriza por meio do IAM Identity Center. Um serviço local nativo é um endpoint HTTP em 127.0.0.1.",
  projectKindHelp:
    "Lê os “Projetos AWS” (Builder ID) em que este navegador está conectado. Não guarda nenhum token. Um navegador tem no máximo um, sempre com o nome “Projetos AWS”. Salvar faz uma busca imediata.",
  providerEnabled: "Ativado",
  providerEnabledHelp:
    "Um provider desativado mantém a definição, mas nunca é buscado e nunca chega ao script.",
  cancel: "Cancelar",
  stateDisabled: "Desativado",
  stateSignedOut: "Sem login",
  stateNotFetched: "Ainda não buscado",
  uri: "URI do S3 (s3://bucket/key)",
  uriHelp:
    "O objeto de configuração exato, como s3://<bucket>/<chave> ou https://<bucket>.s3.<região>.amazonaws.com/<chave>. Salvar solicita permissão somente para o host regional do bucket.",
  s3Region: "Região do bucket",
  s3RegionHelp:
    "A região em que o bucket está. Começa com o sso_region do sso-session. Quando a localização do S3 é dada como https://<bucket>.s3.<região>.amazonaws.com/<chave>, a região dessa URL é usada.",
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
  roleName: "Nome da função",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Conecta a ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] da configuração manual. Conecta a ${startUrl} (${region}). Altere-o por lá.`,
  identityCenterSessionHelp:
    "Escolhido entre as seções [sso-session …] da configuração manual. As sessões cujo IAM Identity Center já foi adicionado não aparecem.",
  identityCenterMethod: "Método de conexão",
  identityCenterMethodHelp:
    "A sessão do portal reaproveita a sessão do portal de acesso da AWS que o seu navegador já tem; a extensão não guarda nenhum token. O OIDC também reaproveita o login do IAM Identity Center do navegador. Ele guarda apenas o registro de cliente e um token de acesso de uma hora, sem token de atualização. Quando o token expira, sua próxima ação abre a janela de aprovação novamente, que se fecha sozinha enquanto esse login durar. Quando a API do portal deixa de funcionar, você pode mudar temporariamente para o OIDC.",
  identityCenterMethodPortal: "Sessão do portal (padrão)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Esta URL de início tem o formato awsapps.com, então só o OIDC está disponível. Para usar a sessão do portal, defina o sso_start_url configurado manualmente no formato app.aws (https://ssoins-….portal.<região>.app.aws). Você pode confirmar essa URL em sso_start_url no ~/.aws/config ou nas configurações do IAM Identity Center no console.",
  identityCenterPortalUnavailable:
    "A sessão do portal funciona com uma URL de início no formato app.aws (https://ssoins-….portal.<região>.app.aws).",
  portalAwaitingSignIn:
    "O portal de acesso da AWS foi aberto em uma janela separada. Depois que você fizer login, a janela se fecha sozinha e a operação continua.",
  portalSessionRemaining: "Tempo restante da sessão do portal",
  portalBroken:
    "A API do portal de acesso da AWS retornou uma resposta diferente da esperada. Ela pode ter deixado de funcionar após uma mudança do lado da AWS. Você pode mudar temporariamente para o método OIDC.",
  portalSwitchToOidc: "Mudar temporariamente para OIDC",
  portalSwitchedToOidc:
    "Alterado para o método OIDC. Faça login com Conectar. Para voltar à sessão do portal, escolha “Método de conexão” novamente na edição de detalhes.",
  identityCenterNoSession:
    "Não há mais nenhum sso-session para adicionar. Escreva um na configuração manual e ative-o primeiro.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `Uma configuração mais antiga define diretamente a conta ${accountId} e a função ${roleName}. Escolher um perfil a substitui.`,
  providersRefreshed: (updated: string) =>
    `${updated} provider(s) atualizado(s) a partir da configuração manual.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) indica(m) um sso-session que a configuração manual não tem mais. Nada foi excluído — restaure a sessão ou remova o provider.`,
  fetchProfile: "Ler como o perfil",
  fetchProfileHelp:
    "O nome de um [profile …] da configuração manual. Uma função que não é um conjunto de permissões é acessível pela cadeia que esse perfil já descreve. Obrigatório ao ler o S3. Um provider cuja conta e função foram definidas por uma versão anterior continua usando-as enquanto este campo estiver vazio.",
  roleNameHelp:
    "Nome do conjunto de permissões do IAM Identity Center; ele precisa de acesso de leitura ao objeto.",
  signedInAs: "Conectado como",
  keyVariables: "Variáveis da chave S3",
  keyVariablesHelp:
    "Escreva uma na chave do endereço S3, por exemplo users/{sso_user_name}/roles.ini. Cada busca a preenche com o valor desta conexão.",
  resolvedKey: "Chave do S3 lida",
  resolvedKeyUnavailable:
    "Ainda não preenchida. Conecte-se ou confira as variáveis da chave.",
  copyAsIni: "Copiar como INI",
  copyAllAsIni: "Copiar tudo como INI",
  iniCopied:
    "Copiado como INI. Cole na configuração manual e ative-a. Nada tem efeito até você pressionar Conectar ou Importar ali.",
  iniCopyFailed: "Não foi possível gravar na área de transferência.",
  iniNothingToCopy: "Nada aqui pode ser escrito como INI.",
  iniPasteCaution:
    "Este texto é para a configuração manual desta extensão. Em ~/.aws/config, algumas ferramentas e SDKs, como o AWS Extend Switch Roles e o AWS SDK for Java, leem as seções [sws-…] como perfis, emitem aviso ou falham com elas.",
  iniOmissions: {
    "not-identity-center": ({
      provider,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: apenas providers do IAM Identity Center podem ser escritos como INI, então este foi deixado de fora.`,
    "s3-profile-missing": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: o objeto S3 é lido como conta e função, não como perfil, então sws_s3_profile não é escrito. Adicione-o a [sso-session ${session}] antes de colar.`,
    "method-not-default": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: o método de conexão não é escrito; um provider adicionado a partir de [sso-session ${session}] começa com o método padrão.`,
    "identity-center-source-off": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: um provider adicionado a partir de [sso-session ${session}] também lê a API do Identity Center.`,
    "name-not-kept": ({
      provider,
      session,
    }: {
      provider: string;
      session: string;
    }) =>
      `${provider}: escrito como [sso-session ${session}], então um provider adicionado a partir dele se chama ${session}.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} O provider não lê o S3 até que isso seja corrigido.`,
  iniS3ProblemNames: {
    "key-unknown": "Tem uma chave sws_s3_ que a extensão não conhece.",
    "url-invalid": "sws_s3_url não é um endereço S3 (s3://bucket/key).",
    "region-invalid":
      "A região do S3 não é uma Região que a extensão consegue ler.",
    "profile-missing": "sws_s3_profile está ausente.",
    "profile-unresolved":
      "sws_s3_profile não indica nenhum perfil que chegue a um conjunto de permissões.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url contém ${token}, que não é uma das variáveis {sso_user_name}, {sso_email} e {sso_attr:<chave>}.`,
  iniS3Declared: (session: string) =>
    `Definido por [sso-session ${session}] na configuração manual. Altere-o ali.`,
  pendingState: "Aguardando conexão",
  pendingFromManual: (session: string) =>
    `De [sso-session ${session}] na configuração manual.`,
  pendingHelp:
    "Conectar pede acesso ao seu IAM Identity Center e ao bucket S3, e depois faz o login. Nada é salvo nem buscado antes de você permitir.",
  settingsImportTitle: "Regras de tags e configurações na configuração manual",
  settingsImportIntro:
    "A configuração manual tem regras de tags ou configurações diferentes das suas. Nada muda até você importá-las.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} → ${after}`,
  settingsImportNone: "Não definido",
  settingsImportAction: "Importar",
  settingsImportProblem: (where: string) =>
    `${where} não é importado: a extensão não conhece este nome ou valor.`,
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
      "o acesso foi negado; verifique se a função pode ler o objeto (s3:GetObject). Sem s3:ListBucket, o S3 também responde assim quando o objeto não existe",
    CONTENT_TYPE_REJECTED:
      "o Content-Type não é de um tipo lido como texto (por exemplo text/plain)",
    CONTENT_LENGTH_REJECTED:
      "o corpo é grande demais, está compactado ou não tem o tamanho declarado",
    UTF8_REJECTED: "o corpo não é texto UTF-8",
  },
  lastFetchLastSuccess: (when: string) => `Último sucesso: ${when}.`,
  lastFetchLocal: "Registrado somente neste navegador; não é sincronizado.",
  loopback: "URL do serviço local",
  loopbackHelp: "Por exemplo http://127.0.0.1:8765/config",
  optionsTitle: "Configurações do Session Workspace",
  optionsIntro:
    "Gerencie aqui o provider de configuração, a configuração manual e o log de diagnóstico. O pop-up mostra apenas o estado da conexão e as ações.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Configuração manual",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Configurar com IA",
  sectionEffective: "Configuração efetiva",
  sectionTags: "Tags",
  tagsIntro:
    "Configurações para tags. As regras são lidas de cima para baixo: entre as regras que correspondem às tags de um perfil, a que está mais acima define a cor e o peso de ordenação dele. Os valores color e sws_priority do próprio perfil têm prioridade sobre todas as regras.",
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
    "Letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres. Uma nova regra começa como Sempre listar.",
  tagAddButton: "Adicionar regra",
  tagAddInvalid:
    "Um nome de tag usa letras minúsculas, dígitos, '.', '_' e '-', até 32 caracteres.",
  tagAddDuplicate: (tag: string) => `Já existe uma regra para ${tag}.`,
  tagAddFull: (limit: number) => `Pode haver no máximo ${limit} regras.`,
  tagsInConfigTitle: "Tags na configuração",
  tagsInConfigHelp:
    "As tags presentes nos perfis da configuração efetiva, com a quantidade de perfis que cada uma tem. Uma tag sem regra ainda pode receber uma.",
  tagsInConfigEmpty:
    "Nenhuma tag na configuração ainda. Escreva-as no sws_tags de um perfil e elas aparecerão aqui.",
  tagCount: (count: number) =>
    count < 2 ? `${count} perfil` : `${count} perfis`,
  tagHasRule: "Tem regra",
  tagAddRuleFor: (tag: string) => `Adicionar uma regra para ${tag}`,
  optionsMenu: "Seções de configurações",
  optionsProposalMark: "Proposta pendente",
  sectionAppearance: "Geral",
  appearanceTitle: "Exibição",
  appearanceIntro: "Aparência desta página de configurações e do pop-up.",
  sectionSession: "Sessões",
  sessionIntro:
    "Como uma sessão é criada e como é mantida ao alternar de função.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Compartilhe o estado desta extensão",
  stateReportIntro:
    "Cole isto ao relatar um problema. Ele traz os nomes dos seus perfis, números de conta e nomes de função exatamente como estão. Não traz credenciais nem tokens.",
  stateReportCopy: "Copiar",
  stateReportRefresh: "Ler novamente",
  stateReportSave: "Salvar em um arquivo",
  stateReportSaved: (name: string) => `Salvo em downloads como ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Salvo em downloads como ${name}. O nome está na área de transferência.`,
  stateReportCopied: "Copiado.",
  stateReportCopyFailed:
    "Não foi possível gravar na área de transferência. Copie manualmente da caixa abaixo.",
  stateReportFailed: "Não foi possível ler o estado.",
  themeLabel: "Aparência",
  themeNames: {
    system: "Seguir o navegador",
    light: "Claro",
    dark: "Escuro",
  },
  localeLabel: "Idioma",
  localeSystem: "Igual ao navegador",
  lifecycleAutomationLabel: "Automação de sessão",
  lifecycleAutomationHelp:
    "Levar a sessão de uma função alternada adiante por conta própria e renová-la antes de expirar. Com isso desativado, renovar e levar a sessão adiante só acontecem quando você pedir.",
  detailsSummary: "Detalhes",
  consoleEnhancementsLabel: "Alterações feitas no AWS Console",
  consoleEnhancementsHelp:
    "O que esta extensão altera nas próprias páginas do AWS Console. Cada uma pode ser desativada separadamente.",
  consoleEnhancementNames: {
    headerTint: "Colorir o cabeçalho com a cor do perfil",
    quietSignOut: "Sair sem tirar a guia que você está lendo",
    renewalNotice: "Avisar quando uma sessão foi renovada em segundo plano",
    japaneseMenuFit:
      "Ajustar o menu da conta ao conteúdo em japonês (contorna um problema da AWS)",
    tabGrouping: "Agrupar as guias do Console nos grupos de guias do Chrome",
    sessionChooserNames:
      "Mostrar o nome do perfil no seletor de sessões da AWS",
    signedOutDialogGuard:
      "Não mover a guia para outra sessão quando o diálogo de sessão expirada for fechado",
    resumePrompt: "Mostrar um botão de retomar nas páginas com sessão expirada",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Quando o perfil tem uma cor, colore o cabeçalho do Console com ela.",
    quietSignOut:
      "A AWS encerra cada saída no seletor de sessões dela. Com isso ativado, isso acontece em uma guia em segundo plano e a página que você lia permanece onde está.",
    renewalNotice:
      "A renovação em si é invisível: nada na página muda e a guia já está na nova sessão.",
    japaneseMenuFit:
      "Com o Console em japonês, o menu de conta da AWS ultrapassa a própria largura, e os botões na borda não podem ser alcançados sem rolar. Ativando isto, esse elemento cresce até a largura do seu conteúdo.",
    tabGrouping:
      "Com várias sessões abertas, a barra de guias não diz qual guia é de qual conta. Isto as agrupa por conta, nomeadas por `aws_account_name` ou, na falta dele, pelo alias de conta da própria AWS. Uma conta sem nenhum dos dois não é agrupada. Desativado por padrão.",
    sessionChooserNames:
      "O seletor da AWS lista as sessões pelo número da conta, em grupos de quatro, e por função. O nome pelo qual você as identifica é o do perfil, então ele é adicionado no topo de cada cartão. Nada do que a AWS colocou ali é alterado.",
    signedOutDialogGuard:
      "Quando uma sessão expira, a AWS mostra um diálogo, e fechá-lo clicando fora ou pressionando Escape move a guia para outra sessão ativa sem perguntar. Com isso ativado, esses fechamentos não fazem nada. O botão de login do diálogo recarrega a página, e então o seletor de sessões da própria AWS decide.",
    resumePrompt:
      "Coloca um botão de retomar em uma página cuja sessão expirou. Com isso desativado, a expiração continua sendo registrada, para que o pop-up da extensão ainda possa retomar a sessão.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Ser invisível é o motivo para dizer algo: em silêncio, você passaria a achar que os Consoles da AWS não expiram e só perceberia o contrário no primeiro navegador sem esta extensão.",
    japaneseMenuFit:
      "Vem desativado por padrão porque o que ele corrige é a marcação da própria AWS — tudo o mais nesta lista mexe apenas no que esta extensão colocou na página. O transbordamento foi medido sem nenhuma extensão instalada. Ele não define tamanho, apenas afrouxa um limite; assim, no dia em que a AWS corrigir o layout, isto deixa de importar em vez de passar a brigar com ele.",
    tabGrouping:
      "Vem desativado por padrão porque o que ele alcança é o navegador, não uma página. A barra de guias é do próprio usuário, organizada por ele e compartilhada com todas as outras guias abertas, e reorganizá-la para quem não pediu é uma liberdade maior do que qualquer outra coisa aqui. O nome é sempre decidido por conta, o que impede que o número de grupos ultrapasse o número de contas abertas. Quando dois perfis de uma mesma conta discordam sobre o nome, nenhum é escolhido e a conta não é agrupada. Uma guia em um grupo que o usuário criou fica onde está. Uma guia em um grupo nomeado por este recurso é reagrupada quando a sessão dela passa para outra conta — deixada no grupo antigo, a barra de guias passa a dizer algo falso sobre aquela guia. Uma guia arrastada para outra janela é recolocada no grupo, porque o Chrome a removeu do grupo no caminho.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel:
    "Alternar a partir de uma sessão aberta na mesma conta",
  sameAccountSwitchingHelp:
    "Quando o source_profile declarado não está aberto e exatamente uma sessão aberta já está na conta do destino, a alternância é enviada a partir dela — assim, alternar de ReadOnly para Admin dentro de uma mesma conta funciona como descrito.",
  sameAccountSwitchingDetail:
    "O ~/.aws/config diz que um role_arn é alcançado a partir do seu source_profile, e por padrão é dali que a alternância é enviada. Isto não concede nada: a requisição é a mesma que a página Alternar função do próprio Console faria, e a mesma política de confiança decide. Só muda qual das suas sessões envia a requisição.",
  sameAccountEntryLegend: "Escolher uma função da conta que já está na tela",
  sameAccountEntryHelp:
    "O que acontece quando a função escolhida pertence à mesma conta da guia que está à frente. Escolher outra conta sempre adiciona uma sessão, como antes.",
  sameAccountEntryNames: {
    ask: "Perguntar sempre",
    add: "Adicionar uma sessão (como antes)",
    replace: "Substituir a sessão",
  },
  sameAccountEntryHelps: {
    ask: "Escolha entre adicionar e substituir no momento em que importa. O padrão.",
    add: "O que o prism faz por conta própria. Cada função recebe uma posição própria, então o hostname muda e você mantém uma sessão a mais.",
    replace:
      "Fecha a sessão que você está vendo, alterna e leva a página aberta para o host da nova sessão. O caminho é mantido e a contagem de sessões não cresce.",
  },
  sameAccountEntryDetail: {
    ask: "Substituir fecha uma sessão, o que não deveria acontecer sem aviso — e, se esta opção ficasse desativada, ninguém jamais a encontraria.",
    replace:
      "A alternância ainda é feita a partir da base, então nenhuma função precisa confiar em outra — o que torna isto administrável onde há centenas de contas.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes} min`,
  spanHoursMinutes: (hours: number, minutes: number) =>
    `${hours} h ${minutes} min`,
  spanDays: (days: number) => (days < 2 ? `${days} dia` : `${days} dias`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};
