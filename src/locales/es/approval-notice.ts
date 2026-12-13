import type { ApprovalNoticeCopy } from "../../application/approval-notice-view";

export const approvalNoticeCopyEs: ApprovalNoticeCopy = {
  heading: "Inicia sesión en AWS para continuar",
  pressed: "Lo que pulsaste",
  profile: "Profile",
  role: "Rol",
  account: "Cuenta",
  reasons: {
    "first-sign-in":
      "Este navegador aún no ha iniciado sesión en este IAM Identity Center.",
    "not-kept":
      "El inicio de sesión se guarda solo en memoria y nunca en el disco, así que un reinicio, una recarga o una actualización del navegador o de la extensión lo elimina.",
    required: "Esta acción necesita un inicio de sesión en AWS para continuar.",
  },
  approve: "Aprobar en AWS",
  cancel: "Cancelar",
  invalid: "Este no es un aviso que haya abierto esta extensión.",
};
