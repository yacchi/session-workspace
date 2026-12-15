import type { OrganizationCopy } from "../en/organization";

export const organizationCopyPtBR: OrganizationCopy = {
  title: "Organização",
  experimental: "Experimental",
  intro:
    "Configurações que o administrador da sua organização distribui. Gratuito enquanto o recurso for experimental.",
  notSetUp:
    "Não configurado. Cole o código de configuração que seu administrador enviou ou defina isto pela política do seu navegador.",
  setupCodeLabel: "Código de configuração",
  setupCodeContinue: "Continuar",
  fromSetup: (accountId: string, startUrl: string) =>
    `Da conta ${accountId}, lido por meio de ${startUrl}`,
  fromPolicy: "Da política do seu navegador",
  status: {
    "waiting-for-sign-in":
      "Faça login no provider para ler as configurações da sua organização.",
    "not-assigned":
      "A conta de configurações não está atribuída a você, então as configurações dela não são lidas.",
    unreadable: "Não foi possível ler as configurações da sua organização.",
    "no-certificate":
      "Sua organização não tem certificado, então as configurações dela não são aplicadas. O provider permanece.",
    "certificate-invalid":
      "O certificado da sua organização não é válido, então as configurações dela não são aplicadas.",
    "certificate-expired":
      "O certificado da sua organização expirou, então as configurações dela não são mais aplicadas.",
    "no-document": "Sua organização não publicou configurações.",
    "document-invalid":
      "Não foi possível entender as configurações da sua organização. Nada foi aplicado.",
    "document-newer":
      "As configurações da sua organização exigem uma versão mais recente desta extensão.",
    "awaiting-review":
      "As configurações da sua organização estão aguardando a sua revisão.",
    applied: "Aplicado.",
  },
  validUntil: (date: string) => `Certificado válido até ${date}`,
  expiredOn: (date: string) => `Certificado expirou em ${date}`,
  checkedAt: (time: string) => `Última verificação ${time}`,
  refresh: "Verificar novamente",
  forget: "Parar de usar",
  forgetHelp:
    "O provider permanece. Os valores já aplicados continuam como seus.",
  reviewIntro:
    "Aplicar define estes valores. Valores fixos não podem ser alterados enquanto estiverem aplicados. Valores recomendados são um ponto de partida que você pode alterar.",
  apply: "Aplicar",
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
      ? `${count} item não coube e não foi adicionado.`
      : `${count} itens não couberam e não foram adicionados.`,
  administered: "Definido pelo administrador",
  fromOrganization: "Da sua organização",
  popupReview: "As configurações da organização estão aguardando a sua revisão",
  setup: {
    title: "Configurar sua organização",
    intro:
      "Este link adiciona um provider do IAM Identity Center e, depois que você fizer login, lê as configurações da sua organização. Nada muda até que você aprove.",
    openedFrom: "Aberto de",
    unknown: "Desconhecido",
    startUrl: "URL de início",
    region: "Região",
    account: "Conta de configurações",
    role: "Ler como",
    bucket: "Bucket",
    existing:
      "Já existe um provider para esta URL de início, e ele será usado.",
    approve: "Aprovar e fazer login",
    cancel: "Cancelar",
    invalid: "Este código de configuração não é válido.",
    newer:
      "Este código de configuração exige uma versão mais recente desta extensão.",
    permissionDenied: "A permissão foi recusada. Nada foi adicionado.",
    full: "A lista de providers está cheia. Remova um provider e abra o link novamente.",
    disabled:
      "O provider para esta URL de início está desativado. Ative-o nas configurações e abra o link novamente.",
    failed: "Não foi possível adicionar o provider.",
    signingIn: "Faça login na janela que foi aberta.",
    signInAgain: "Fazer login novamente",
    reading: "Lendo as configurações da sua organização…",
    applied:
      "As configurações da sua organização foram aplicadas. Você pode fechar esta aba.",
    openSettings: "Abrir as configurações",
  },
};
