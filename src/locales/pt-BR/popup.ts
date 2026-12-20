import type { PopupCopy } from "../en/popup";

export const popupCopyPtBR: PopupCopy = {
  openSettings: "Abrir a página de configurações",
  statusConnectedFor: (span: string) => `Conectado (expira em ${span})`,
  statusPortalBroken:
    "Portal de acesso da AWS indisponível (altere o método de conexão nas configurações)",
  statusConnecting: "Conectando…",
  statusAuth: "Login expirado (escolha uma função para fazer login de novo)",
  statusAuthPortal: "Login necessário (escolha uma função para fazer login)",
  statusNotConnected:
    "Não conectado (clique em “Conectar” na página de configurações)",
  statusFetchFailed: "Falha ao buscar as configurações",
  statusProjectSignedOut: "Sem login nos projetos",
  statusUnreadable: "Status indisponível",
  statusUpdateRequired:
    "Dados sincronizados de uma versão mais recente. Atualize a extensão.",
  portalOfferAdd: "Você pode adicionar este portal como provider",
  searchProfiles: "Pesquisar perfis utilizáveis",
  searchPlaceholder: "Perfil, função ou conta",
  profileOrderLabel: "Ordem",
  profileOrderNames: {
    name: "Por nome",
    usage: "Mais usados",
    priority: "Por sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Filtrar por tag",
  initialSelection: "Seleção inicial",
  sessionDetails: "Detalhes da sessão",
  sessionWorkspace: "Sessões do AWS Console",
  refreshSessions: "Atualizar sessões",
  nativeMultiSession: "Abrir as configurações de multissessão da AWS",
  lifecycleTitle: "Ciclo de vida da sessão",
  noActiveConfiguration: "Nenhuma configuração ativa",
  pasteConfiguration:
    "Nenhuma configuração ativa. Cole um arquivo INI na página de configurações ou busque a configuração em um provider.",
  noMatchingProfiles: "Nenhum perfil utilizável corresponde à pesquisa.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 perfil aparece quando você pesquisa."
      : `${count} perfis aparecem quando você pesquisa.`,
  noProfileWithAllTags: "Nenhum perfil tem todas as tags selecionadas.",
  matchesOutsideTags: (count: number) =>
    count === 1
      ? "1 perfil corresponde fora das tags selecionadas."
      : `${count} perfis correspondem fora das tags selecionadas.`,
  currentAccountGroup: (account: string) => `Esta conta (${account})`,
  otherAccountsGroup: "Outras contas",
  switchProfile: (name: string) => `Alternar para a função ${name}`,
  enterSession: (name: string) => `Ir para a sessão ${name}`,
  switchAlreadyStarting: (name: string) =>
    `A alternância para ${name} já está começando. Aguarde a conclusão.`,
  sessionRemaining: (span: string) => `Expira em ${span}`,
  sessionParentClosed: "A sessão de onde você alternou não está aberta",
  sessionInferredProfile: "inferido",
  sessionInferredProfileHelp:
    "É o único perfil da configuração atual que corresponde a esta sessão. Não foi confirmado por uma alternância registrada.",
  runningSessionsGroup: "Sessões abertas",
  nativeFallback: (code: string) =>
    `Não foi possível alternar aqui. Use a página Alternar função do AWS Console (${code}).`,
  manualSwitchRole:
    "Abra a página Alternar função do AWS Console e verifique a fonte, a conta e a função do IAM.",
  switchSubmitted: "A alternância de função foi enviada no AWS Console.",
  switchSubmittedInNewTab:
    "Nenhuma guia do AWS Console estava aberta, então uma nova foi aberta para a alternância.",
  noConsoleTab:
    "Não foi possível abrir o AWS Console. Abra-o e tente novamente.",
  noSourceSession:
    "A sessão de onde você alterna não está aberta. Abra a guia dela e tente novamente.",
  identityCenterUnavailable:
    "Não foi possível obter credenciais do IAM Identity Center. Verifique a conexão dele na página de configurações e tente novamente.",
  noConnection:
    "O sso-session deste perfil não tem provider. Adicione um em Providers, na página de configurações.",
  projectListUnreadable:
    "Não foi possível ler seus projetos da AWS. Faça login na AWS e tente novamente.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Uma janela de login do IAM Identity Center foi aberta. Aprove lá e ${name} será aberto.`,
  sessionLimitReached:
    "A AWS permite cinco sessões ao mesmo tempo, contando a que você usou para fazer login. Saia de uma delas e depois alterne.",
  switchUnauthorized:
    "A AWS informa que a sessão de onde você alterna não pode assumir esta função. Verifique o source_profile do perfil ou abra uma sessão que possa assumi-la.",
  endpointUnanswered:
    "A AWS não respondeu à alternância. Verifique sua conexão de rede e tente novamente.",
  multiSessionRequiredNotice:
    "A multissessão está desativada neste AWS Console. Ative-a para alternar funções.",
  multiSessionRequired:
    "A multissessão está desativada neste AWS Console, então a função não foi alternada. Na página de configurações, abra “Detalhes da sessão” e ative a multissessão.",
  nativeFormFailure:
    "Não foi possível enviar a alternância de função. Use a página Alternar função do AWS Console.",
  observationsLoaded: "Sessões carregadas.",
  noObservedSessions: "Nenhuma sessão aberta.",
  unknown: "desconhecido",
  unmatchedIdentity: "Nenhum perfil correspondente",
  sessionHere: "A guia em que você está",
  shareConsoleUrl: "Copiar URL de compartilhamento",
  shareConsoleUrlCopied: "URL copiada. Quem a abrir entra na própria sessão.",
  shareConsoleUrlFailure: (url: string) =>
    `Não foi possível copiar para a área de transferência. Copie esta URL manualmente: ${url}`,
  deadEndChooseRole: "Escolha uma função à direita para abrir este link",
  returnToBasis: "Sair da função",
  returnToBasisHelp:
    "Sai desta função e volta ao usuário ou à função com que você fez login.",
  returnToBasisFailure:
    "Não foi possível sair da função. Volte pelo menu da conta do AWS Console.",
  sessionMatchConfidence: {
    confirmed: "Confirmado",
    "unique-inferred": "Inferido",
  },
  sessionLoading: "Carregando sessões…",
  sessionFailure:
    "Não foi possível carregar as sessões. Use o menu da conta do AWS Console.",
  sessionFallback:
    "Você pode alternar de função manualmente em uma guia do AWS Console.",
  nativeEnableGuidance:
    "Ative a multissessão no AWS Console e depois atualize.",
  nativeEnableFallback:
    "Abra o menu da conta do AWS Console e ative a multissessão lá.",
  verifyingNative: "Verificando o AWS Console…",
  configurationLoading: "Carregando configuração…",
  configurationLoaded: "Configuração carregada.",
  configurationUnreadable:
    "Não foi possível ler a configuração salva. Reabra esta janela em instantes. Nada foi excluído.",
  configurationUnable: "Não é possível carregar a configuração.",
  activeRevision: (revision: number, mode: string) =>
    `Revisão ativa ${revision} · modo ${mode}`,
  noActiveRevision: "Nenhuma revisão ativa",
  sameAccountDialogTitle: "Outra função desta conta",
  sameAccountDialogMessage:
    "Fechar esta sessão e abrir a função no lugar dela? Suas páginas abertas passam para a nova sessão e o número de sessões não muda. “Abrir ao lado” abre a função como mais uma sessão.",
  sameAccountDialogRemember: "Lembrar esta escolha",
  sameAccountDialogRememberHelp:
    "Você pode alterar depois na página de configurações.",
  sameAccountDialogAdd: "Abrir ao lado",
  sameAccountDialogMove: "Fechar e ir para lá",
};
