import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyPtBR: ApprovalNoticeCopy = {
  heading: "Faça login na AWS para continuar",
  pressed: "Você clicou em",
  profile: "Perfil",
  role: "Função",
  account: "Conta",
  reasons: {
    "first-sign-in":
      "Este navegador ainda não fez login neste IAM Identity Center.",
    "not-kept":
      "O login não é salvo em disco, então reiniciar ou atualizar o remove.",
    required: "Esta ação precisa de um login na AWS para continuar.",
  },
  approve: "Aprovar na AWS",
  cancel: "Cancelar",
  invalid: "Este não é um aviso aberto por esta extensão.",
};
