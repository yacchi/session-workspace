import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyPtBR: UpdateNoticeCopy = {
  ready: (version: string) => `A versão ${version} está pronta.`,
  update: "Atualizar",
  saveFirst: "Atualizar fecha esta página. Salve suas alterações antes.",
  check: "Verificar atualizações",
  upToDate: "Você tem a versão mais recente.",
  downloading: "Baixando uma nova versão.",
  throttled: "Verificado com frequência excessiva. Tente novamente mais tarde.",
  failed: "Não foi possível verificar atualizações.",
};
