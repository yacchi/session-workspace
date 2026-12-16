import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyEs: ApprovalNoticeCopy = {
  heading: "Inicia sesión en AWS para continuar",
  pressed: "Lo que pulsaste",
  profile: "Perfil",
  role: "Rol",
  account: "Cuenta",
  reasons: {
    "first-sign-in":
      "Este navegador aún no ha iniciado sesión en este IAM Identity Center.",
    "not-kept":
      "El inicio de sesión no se guarda en el disco. Reiniciar, recargar o actualizar el navegador o la extensión lo elimina.",
    required: "Esta acción necesita un inicio de sesión en AWS para continuar.",
  },
  approve: "Aprobar en AWS",
  cancel: "Cancelar",
  invalid: "Este no es un aviso que haya abierto esta extensión.",
};
