import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyEs: LifecycleCopy = {
  loading: "Cargando las acciones del ciclo de vida…",
  empty: "No hay acciones disponibles del ciclo de vida de roles gestionados.",
  failure:
    "No se pudieron cargar las acciones del ciclo de vida de forma segura. Usa el flujo nativo de AWS.",
  success: "Acciones del ciclo de vida cargadas.",
  active: "Activo",
  expired: "Caducado",
  inactive: "Inactivo",
  manual:
    "Completa manualmente el cambio de rol de AWS con la Source configurada; luego vuelve a la pestaña original y recárgala.",
  different:
    "AWS recuperó el rol en una ranura de sesión distinta. Confírmalo de nuevo para abrir la página conservada en esa ranura verificada.",
  acting: {
    signOut: {
      pending: "Cerrando sesión…",
      "awaiting-sign-in":
        "Cerrar sesión necesita que inicies sesión en Identity Center. Apruébalo en la ventana que se abrió y el cierre de sesión continúa.",
      completed: "Sesión cerrada.",
      "handed-off":
        "Se ha entregado a AWS. Continúa en la página que se abrió.",
      failed: "No se pudo cerrar la sesión.",
    },
    resume: {
      pending: "Recuperando la sesión…",
      "awaiting-sign-in":
        "Recuperar la sesión necesita que inicies sesión en Identity Center. Apruébalo en la ventana que se abrió y la recuperación continúa.",
      completed: "La sesión se ha recuperado.",
      "handed-off":
        "Se ha entregado a AWS. Continúa en la página que se abrió.",
      failed: "No se pudo recuperar la sesión.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Puedes volver a ejecutarlo.",
  actingNoRetry: "Esa acción ya no está disponible.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Hay que volver a conectar con Identity Center.",
    ISSUE_NOT_ISSUABLE: "Este rol no se puede abrir mediante emisión.",
    ISSUE_SESSION_LIMIT: "AWS ya tiene tantas sesiones como permite.",
    ISSUE_UNREACHABLE: "AWS o Identity Center no respondieron.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint:
    "Abre la página de configuración para ver los detalles.",
  signOut: "Cerrar sesión del rol",
  reactivate: "Reactivar rol",
  returnToWorking: "Volver al rol de trabajo",
  showManual: "Mostrar los pasos de recuperación manual",
  confirmDifferent: "Abrir la página en la sesión verificada",
  stateLine: (state: string) => `Estado: ${state}`,
  actionsFor: (label: string) => `Acciones para ${label}`,
};
