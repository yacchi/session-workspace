import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyEs: ResumePromptCopy = {
  offerLine: (profileName: string) => `La sesión ${profileName} ha caducado.`,
  offerAction: "Reanudar este rol",
  sourceLapsed:
    "La sesión anterior también ha caducado. Vuelve a abrirla desde la ventana emergente.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `La sesión anterior, ${sourceProfileName}, también ha caducado. Vuelve a abrir ${sourceProfileName} desde la ventana emergente.`,
  pressed: "Reanudando…",
  resumed: "Reanudado. Esta página aún muestra la sesión antigua.",
  reload: "Recargar esta página",
  reloading: "Recargando…",
  underWay: "La reanudación sigue en curso.",
  awaitingSignIn:
    "Hay que iniciar sesión en Identity Center. Se ha abierto una ventana de aprobación; apruébala para reanudar este rol.",
  failed: "No se pudo reanudar.",
  retry: "Volver a intentarlo",
  usePopup:
    "No se pudo reanudar. Usa la ventana emergente de la extensión en su lugar.",
  stale:
    "La extensión se ha actualizado. Reanuda desde la ventana emergente de la extensión.",
};
