import type { OrganizationCopy } from "../en/organization";

export const organizationCopyPtBR: OrganizationCopy = {
  title: "Organização",
  intro: "Configurações que o administrador da sua organização distribui.",
  setupCodeSummary: "Se um link de configuração não abrir",
  setupCodeLabel: "Cole o link que o seu administrador enviou",
  setupCodeContinue: "Continuar",
  fromSetup: (accountId: string, startUrl: string) =>
    `Lido da conta ${accountId} após o login em ${startUrl}`,
  fromPolicy: "Da política do seu navegador",
  policyOffer:
    "A política do seu navegador indica onde estão as configurações da sua organização.",
  iniOffer: (sessionName: string) =>
    `A seção [sso-session ${sessionName}] do seu arquivo de configuração indica onde estão as configurações da sua organização.`,
  discoveredOffer:
    "Seu administrador atribuiu a você o conjunto de permissões que fornece as configurações da sua organização.",
  permissionSets: (patterns: string) => `Conjunto de permissões: ${patterns}`,
  setUp: "Configurar",
  connectFirst: (sessionName: string) =>
    `Conecte primeiro o provider ${sessionName} e depois configure.`,
  status: {
    "waiting-for-sign-in":
      "Faça login no provider para ler as configurações da sua organização.",
    "not-assigned":
      "A conta de configurações não está atribuída a você, então as configurações dela não são lidas.",
    "permission-set-ambiguous":
      "Mais de um dos seus conjuntos de permissões na conta de configurações corresponde, então as configurações dela não são lidas.",
    unreadable: "Não foi possível ler as configurações da sua organização.",
    "no-document": "Sua organização não publicou configurações.",
    "document-invalid":
      "As configurações da sua organização não estão em um formato válido. Nada foi aplicado.",
    "document-newer":
      "Para usar as configurações da sua organização, atualize esta extensão para uma versão mais recente.",
    "awaiting-review":
      "As configurações da sua organização estão aguardando a sua revisão.",
    applied: "Aplicado.",
  },
  checkedAt: (time: string) => `Última verificação ${time}`,
  refresh: "Verificar novamente",
  forget: "Parar de usar",
  forgetHelp: "O provider e os valores já aplicados permanecem.",
  reviewIntro:
    "Valores “Fixo” não podem ser alterados enquanto aplicados; valores “Recomendado” podem ser alterados depois.",
  apply: "Aplicar",
  notConnected:
    "Alguns providers da sua organização não estão conectados. Conecte-os pela lista de providers nas configurações.",
  fixed: "Fixo",
  recommended: "Recomendado",
  settingsHeading: "Configurações",
  tagRulesHeading: "Regras de tag",
  providersHeading: "Providers",
  scriptHeading: "Script",
  scriptOffered:
    "Sua organização oferece este script. Ele só é executado depois que você o adotar no editor de script.",
  scriptAdopted: "Seu script é o que a sua organização oferece.",
  openScript: "Abrir no editor de script",
  skipped: (count: number) =>
    count < 2
      ? `${count} item passou do limite e não foi adicionado.`
      : `${count} itens passaram do limite e não foram adicionados.`,
  administered: "Definido pelo administrador",
  fromOrganization: "Da sua organização",
  popupReview: "As configurações da organização estão aguardando a sua revisão",
  popupDiscovered: "Sua organização fornece configurações para esta extensão",
  setup: {
    title: "Configurar sua organização",
    intro:
      "Isso permite que a extensão leia as configurações distribuídas pela sua organização. Nada muda até você aprovar.",
    details: "Detalhes",
    startUrl: "URL de início",
    region: "Região",
    account: "Conta de configurações",
    role: "Conjunto de permissões",
    bucket: "Bucket",
    adding: "Um provider será adicionado para esta URL de início.",
    existing:
      "Já existe um provider para esta URL de início, e ele será usado.",
    approve: "Aprovar e fazer login",
    cancel: "Cancelar",
    invalid: "Este link de configuração não é válido.",
    newer:
      "Para usar este link de configuração, atualize esta extensão para uma versão mais recente.",
    permissionDenied: "A permissão foi recusada. Nada foi adicionado.",
    full: "A lista de providers está cheia. Remova um provider e abra o link de configuração novamente.",
    disabled:
      "O provider para esta URL de início está desativado. Ative-o na página de configurações e abra o link de configuração novamente.",
    failed: "Não foi possível adicionar o provider.",
    signingIn: "Faça login na janela que foi aberta.",
    signInAgain: "Fazer login novamente",
    reading: "Lendo as configurações da sua organização…",
    portalIntro:
      "Isto adiciona o portal abaixo à extensão. Nada muda até você aprovar.",
    portalAdding: "O portal será adicionado. Depois de aprovar, entre nele.",
    portalExisting:
      "O portal já foi adicionado e será usado. Depois de aprovar, entre nele.",
    portalAdded: "O portal foi adicionado. Entre na janela que foi aberta.",
    portalConnected: "Conectado ao portal.",
  },
  check: {
    title: "Verificar o link",
    intro:
      "Verifica se este link permite ler as configurações. Nada é salvo nem aplicado.",
    portalOnly:
      "Este link só adiciona o portal, então não há nada para verificar.",
    needsPortal:
      "Adicione o portal e entre nele primeiro. Nada é verificado até lá.",
    addPortal: "Adicionar o portal",
    button: "Verificar",
    checking: "Verificando…",
    notSignedIn: "Entre primeiro no portal e verifique de novo.",
    assignmentsUnreadable:
      "Não foi possível ler os conjuntos de permissões atribuídos a você. Verifique de novo.",
    refused:
      "O Provider conectado não é o do portal deste link, então nada foi lido.",
    failed: "Não foi possível concluir a verificação.",
    patternsHeading: "Conjuntos de permissões no link",
    notAssigned: "Não atribuído a você, então não foi verificado.",
    ambiguousPattern:
      "Mais de um conjunto de permissões corresponde a este padrão. Um membro que tenha os mesmos é parado aqui.",
    readsHeading: "Conjuntos de permissões verificados",
    readable: "Pode ser lido.",
    truncated: (max: number) =>
      `Apenas os primeiros ${max} conjuntos de permissões foram verificados.`,
    selectedUsed: (roleName: string) => `Você usaria ${roleName}.`,
    selectedNone:
      "Nenhum dos conjuntos de permissões do link está atribuído a você.",
    selectedAmbiguous:
      "Mais de um dos seus conjuntos de permissões corresponde, então você seria parado aqui.",
    success: "Este link consegue ler as configurações.",
    warning:
      "Alguns conjuntos de permissões não conseguem ler as configurações. Veja abaixo.",
    closing:
      "Esta verificação não consegue saber se cada membro recebe um destes conjuntos de permissões.",
  },
  site: {
    shareTitle: "Entregar suas configurações",
    shareIntro: (site: string) =>
      `A página de configuração em ${site} está pedindo suas configurações. Se você clicar em "Entregar", tudo o que aparece abaixo será enviado a essa página. A página as usa somente neste navegador e não as envia nem as salva em nenhum lugar.`,
    shareParts: "O que entregar",
    shareLeftOut: (count: number) =>
      `Providers não incluídos: ${count} (desativados ou de um tipo que uma organização não pode distribuir)`,
    shareContent: "Dados a entregar",
    shareApprove: "Entregar",
    shareApproved: "Configurações entregues. Volte à página anterior.",
    shareDeclined: "Nada foi entregue. Volte à página anterior.",
    previewTitle: "Prévia do rascunho",
    previewIntro:
      "Mostra como suas funções apareceriam para um membro que usa apenas este rascunho, em comparação com a sua lista atual. Nada é salvo nem aplicado.",
    previewRoles: "Suas funções",
    previewChanged: (count: number) => `Funções que mudam: ${count}`,
    previewUnchanged: (count: number) => `Funções que não mudam: ${count}`,
    previewTagsAdded: (names: string) => `Etiquetas que entram: ${names}`,
    previewTagsRemoved: (names: string) => `Etiquetas que saem: ${names}`,
    previewUnknown: (names: string) =>
      `As funções destes Providers ainda não foram carregadas e não aparecem aqui: ${names}`,
    previewRenamed: (names: string) =>
      `Estes Providers mudam de nome. As tags que vêm do nome não são atualizadas aqui: ${names}`,
    previewNoScript:
      "O script do rascunho não é executado, então a prévia não o reflete.",
    previewContent: "Conteúdo do rascunho",
    gone: "Esta solicitação expirou ou não é válida. Comece de novo pela página anterior.",
    unreadable: "Não foi possível ler suas configurações.",
  },
};
