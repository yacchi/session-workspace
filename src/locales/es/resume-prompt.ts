import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyEs: ResumePromptCopy = {
  offerLine: (profileName: string) => `La sesión ${profileName} ha caducado.`,
  offerAction: "Reanudar este rol",
  sourceLapsed:
    "La sesión desde la que cambiaste también ha caducado. Vuelve a abrirla desde la ventana emergente de la extensión.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `La sesión desde la que cambiaste, ${sourceProfileName}, también ha caducado. Vuelve a abrir ${sourceProfileName} desde la ventana emergente de la extensión.`,
  pressed: "Reanudando…",
  resumed: "Reanudado. Esta página aún muestra la sesión antigua.",
  reload: "Recargar esta página",
  reloading: "Recargando…",
  underWay: "Todavía se está reanudando. Espera un momento.",
  awaitingSignIn:
    "Tienes que iniciar sesión en IAM Identity Center. Apruébalo en la ventana que se abrió para reanudar este rol.",
  failed: "No se pudo reanudar.",
  retry: "Volver a intentarlo",
  usePopup:
    "No se pudo reanudar. Usa la ventana emergente de la extensión en su lugar.",
  stale:
    "La extensión se ha actualizado. Reanuda desde la ventana emergente de la extensión.",
};
