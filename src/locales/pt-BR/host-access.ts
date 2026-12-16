import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyPtBR: HostAccessCopy = {
  title: "Acesso concedido",
  intro:
    "Os hosts que o Chrome permite que esta extensão acesse. Os hosts concedidos depois mostram os providers que os usam. Você pode remover um host que nenhum provider usa.",
  installTime: "Concedido na instalação",
  optional: "Concedido depois",
  hostHeader: "Host",
  purposeHeader: "Finalidade",
  usedByHeader: "Usado por",
  unused: "Não usado",
  remove: "Remover",
  none: "Nenhum",
  unreadable: "Não foi possível ler o acesso concedido.",
  purpose: {
    console:
      "Alternância de função no Console, leitura da lista de sessões e recursos nas guias do Console",
    signin: "Login no Console (federation) e as páginas de login",
    sessionChooser: "O seletor de sessões da multissessão",
    switchRole: "A página Alternar função",
    s3Object: "Obtenção do arquivo de configuração do S3",
    s3RegionProbe:
      "Usado por versões anteriores para descobrir a região de um bucket (não é mais usado)",
    sts: "Assunção de funções no encadeamento de funções (STS AssumeRole)",
    stsGlobal: "STS global, usado quando o STS regional não pode ser acessado",
    portal:
      "Obtenção de credenciais de função com a sessão do portal de acesso da AWS",
    oidc: "Login com o método OIDC",
    ssoPortal:
      "Listagem de contas e funções, e obtenção de credenciais, com o método OIDC",
    loopback:
      "Retorno do login OIDC e obtenção da configuração de um provider de serviço local",
  },
};
