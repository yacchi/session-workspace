import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyPtBR: HostAccessCopy = {
  title: "Acesso concedido",
  intro:
    "Os hosts que o Chrome permite que esta extensão acesse. Os hosts concedidos depois indicam os providers que os usam; um host que nenhum provider usa pode ser removido.",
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
    s3Object: "Obtenção do arquivo de configuração (S3)",
    s3RegionProbe:
      "Usado por versões anteriores para descobrir a região de um bucket; não é mais usado",
    sts: "AssumeRole para cadeias de funções (STS)",
    stsGlobal:
      "Alternativa quando o STS regional está inacessível (STS global)",
    portal:
      "Reaproveitamento das credenciais de função da sessão do portal de acesso",
    oidc: "Login com o método OIDC",
    ssoPortal: "Contas, funções e credenciais com o método OIDC",
    loopback:
      "Captura do redirecionamento após o login OIDC e o serviço local nativo",
  },
};
