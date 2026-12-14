import type { PopupCopy } from "../en/popup";

export const popupCopyPtBR: PopupCopy = {
  openSettings: "Abrir a página de configurações",
  statusConnectedFor: (span: string) => `Conectado (expira em ${span})`,
  statusPortalBroken:
    "A API do portal não está disponível (altere nas configurações)",
  statusConnecting: "Conectando…",
  statusAuth:
    "Autorização expirada — clique em uma função para aprovar novamente",
  statusAuthPortal: "Login necessário — clique em uma função para fazer login",
  statusNotConnected:
    "Não conectado — clique em Conectar na página de configurações",
  statusFetchFailed: "Falha ao buscar as configurações",
  statusProjectSignedOut: "Sem login nos projetos",
  statusUnreadable: "Status indisponível",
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
  sessionWorkspace: "Session Workspace",
  refreshSessions: "Atualizar observações das sessões",
  nativeMultiSession: "Abrir os controles nativos de multissessão",
  lifecycleTitle: "Ciclo de vida da sessão",
  noActiveConfiguration: "Nenhuma configuração ativa",
  pasteConfiguration:
    "Nenhuma configuração ativa. Cole um arquivo INI na página de configurações ou busque a configuração em um provider.",
  noMatchingProfiles: "Nenhum perfil utilizável corresponde à pesquisa.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 perfil aparece quando você pesquisa."
      : `${count} perfis aparecem quando você pesquisa.`,
  currentAccountGroup: (account: string) => `Esta conta (${account})`,
  otherAccountsGroup: "Outras contas",
  switchProfile: (name: string) => `Alternar para a função ${name}`,
  enterSession: (name: string) => `Ir para a sessão ${name}`,
  switchAlreadyStarting: (name: string) =>
    `A alternância para ${name} já está começando. Aguarde a conclusão.`,
  sessionRemaining: (span: string) => `Expira em ${span}`,
  sessionParentClosed: "A sessão de onde isto foi aberto não está aberta",
  sessionInferredProfile: "inferido",
  sessionInferredProfileHelp:
    "Este perfil é o único na configuração em vigor que corresponde a esta identidade. Não foi confirmado por uma alternância registrada.",
  runningSessionsGroup: "Sessões abertas",
  nativeFallback: (code: string) =>
    `É necessário recorrer à alternativa nativa/manual: ${code}.`,
  manualSwitchRole:
    "Abra o Alternar função da AWS manualmente e verifique a fonte, a conta e a função do IAM.",
  switchSubmitted: "A alternância de função foi enviada no AWS Console.",
  switchSubmittedInNewTab:
    "Nenhuma guia do AWS Console estava aberta, então uma foi aberta e a alternância foi enviada nela.",
  noConsoleTab:
    "Não foi possível abrir nenhuma página do AWS Console. Abra o Console e tente novamente.",
  noSourceSession:
    "A sessão a partir da qual esta alternância é feita não está aberta. Um Console com multissessão só aceita a alternância a partir dessa sessão; abra a guia dela e tente novamente.",
  identityCenterUnavailable:
    "O Identity Center não pôde emitir esta sessão. Verifique a conexão com o Identity Center e tente novamente.",
  noConnection:
    "O sso-session deste perfil não tem conexão (provider). Adicione uma em providers, na página de configurações.",
  projectListUnreadable:
    "Não foi possível ler a lista dos seus projetos da AWS. Faça login na AWS e clique novamente.",
  identityCenterAuthorizationStarted: (name: string) =>
    `O Identity Center precisa que você faça login, então uma janela de aprovação foi aberta. Aprove-a lá e ${name} será aberto depois.`,
  sessionLimitReached:
    "A AWS atingiu o limite de sessões simultâneas (cinco, contando a que você usou para entrar). Encerre uma e alterne novamente.",
  switchUnauthorized:
    "A AWS respondeu que a sessão a partir da qual esta alternância foi feita não pode assumir essa função. Verifique o source_profile do perfil ou abra uma sessão que possa assumi-la.",
  endpointUnanswered:
    "A AWS nunca respondeu a esta alternância. Isso não é uma recusa — as recusas chegam rapidamente e com mensagem —, então verifique a conexão e tente novamente.",
  multiSessionRequiredNotice:
    "Este AWS Console está com a multissessão desativada. Esta extensão exige a multissessão, então nenhuma função pode ser alternada até que ela seja ativada.",
  multiSessionRequired:
    "Este AWS Console está com a multissessão desativada. Esta extensão exige a multissessão, então a alternância não foi feita. Abra os controles da AWS em “Detalhes da sessão” na página de configurações e ative-a.",
  nativeFormFailure:
    "Não foi possível enviar a alternância de função. Use o fluxo nativo da AWS.",
  observationsLoaded: "Observações das sessões carregadas.",
  noObservedSessions: "Nenhuma sessão foi observada.",
  unknown: "desconhecido",
  unmatchedIdentity: "Identidade da AWS sem correspondência ou ambígua",
  sessionHere: "A guia em que você está",
  shareConsoleUrl: "Copiar URL de compartilhamento",
  shareConsoleUrlCopied:
    "URL copiada sem a posição. A AWS direciona quem a abrir para a própria sessão.",
  shareConsoleUrlFailure: (url: string) =>
    `Não foi possível gravar na área de transferência. Copie esta URL manualmente: ${url}`,
  deadEndChooseRole: "Escolha uma função à direita para abrir este link",
  returnToBasis: "Voltar à base",
  returnToBasisHelp:
    "Sai da função e volta à identidade de onde ela foi assumida.",
  returnToBasisFailure:
    "Não foi possível voltar à base. Use o retorno do próprio AWS Console.",
  sessionMatchConfidence: {
    confirmed: "Confirmado",
    "unique-inferred": "Inferido de forma única",
  },
  sessionLoading: "Carregando observações das sessões…",
  sessionFailure:
    "Falha nas observações das sessões; use o menu nativo da AWS.",
  sessionFallback:
    "A alternativa manual está disponível em uma guia compatível do AWS Console.",
  nativeEnableGuidance:
    "Use o controle nativo da AWS para ativar a multissessão e depois atualize.",
  nativeEnableFallback:
    "Abra o menu nativo da conta na AWS e ative a multissessão manualmente.",
  verifyingNative: "Verificando a tela nativa da AWS…",
  configurationLoading: "Carregando configuração…",
  configurationLoaded: "Configuração carregada.",
  configurationUnreadable:
    "Não foi possível ler a configuração salva. Reabra esta janela em instantes — nada foi excluído.",
  configurationUnable: "Não é possível carregar a configuração.",
  activeRevision: (revision: number, mode: string) =>
    `Revisão ativa ${revision} · modo ${mode}`,
  noActiveRevision: "Nenhuma revisão ativa",
  sameAccountDialogTitle: "Outra função da conta em que você está",
  sameAccountDialogMessage:
    "Fechar a sessão que você está vendo e ir para lá? Suas páginas abertas são levadas para a nova sessão e a contagem de sessões não aumenta. Adicionar abre a sessão ao lado, como antes.",
  sameAccountDialogRemember: "Lembrar esta escolha",
  sameAccountDialogRememberHelp:
    "Você pode alterar depois na página de configurações.",
  sameAccountDialogAdd: "Abrir ao lado",
  sameAccountDialogMove: "Fechar e ir para lá",
};
