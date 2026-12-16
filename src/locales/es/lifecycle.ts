import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyEs: LifecycleCopy = {
  loading: "Cargando las acciones…",
  empty: "Ningún rol tiene acciones disponibles.",
  failure:
    "No se pudieron cargar las acciones. Usa la Consola de AWS en su lugar.",
  success: "Acciones cargadas.",
  active: "Activo",
  expired: "Caducado",
  inactive: "Inactivo",
  manual:
    "Haz manualmente el cambio de rol de AWS con la Source que configuraste; luego vuelve a la pestaña original y recárgala.",
  different:
    "AWS volvió a abrir este rol en otra sesión. Para abrir la página original en esa sesión, pulsa «Abrir la página en la otra sesión».",
  acting: {
    signOut: {
      pending: "Cerrando sesión…",
      "awaiting-sign-in":
        "Para cerrar sesión tienes que iniciar sesión en IAM Identity Center. Apruébalo en la ventana que se abrió y el cierre de sesión continuará.",
      completed: "Sesión cerrada.",
      "handed-off": "La página de AWS está abierta. Continúa allí.",
      failed: "No se pudo cerrar la sesión.",
    },
    resume: {
      pending: "Reanudando…",
      "awaiting-sign-in":
        "Para reanudar tienes que iniciar sesión en IAM Identity Center. Apruébalo en la ventana que se abrió y la reanudación continuará.",
      completed: "Reanudado.",
      "handed-off": "La página de AWS está abierta. Continúa allí.",
      failed: "No se pudo reanudar.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Inténtalo de nuevo.",
  actingNoRetry: "Esta acción ya no está disponible.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Tienes que iniciar sesión en IAM Identity Center.",
    ISSUE_NOT_ISSUABLE: "La extensión no puede abrir este rol directamente.",
    ISSUE_SESSION_LIMIT:
      "Has alcanzado el número de sesiones simultáneas que permite AWS.",
    ISSUE_UNREACHABLE: "AWS o IAM Identity Center no respondieron.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Abre la página de configuración para ver los detalles.",
  signOut: "Cerrar sesión del rol",
  reactivate: "Volver a abrir el rol",
  returnToWorking: "Volver al rol de trabajo",
  showManual: "Mostrar los pasos manuales",
  confirmDifferent: "Abrir la página en la otra sesión",
  stateLine: (state: string) => `Estado: ${state}`,
  actionsFor: (label: string) => `Acciones para ${label}`,
};
