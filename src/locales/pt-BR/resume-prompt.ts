import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyPtBR: ResumePromptCopy = {
  offerLine: (profileName: string) => `A sessão ${profileName} expirou.`,
  offerAction: "Retomar esta função",
  sourceLapsed:
    "A sessão anterior também expirou. Abra-a novamente pelo pop-up.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `A sessão anterior, ${sourceProfileName}, também expirou. Abra ${sourceProfileName} novamente pelo pop-up.`,
  pressed: "Retomando…",
  resumed: "Retomada. Esta página ainda mostra a sessão antiga.",
  reload: "Recarregar esta página",
  reloading: "Recarregando…",
  underWay: "A retomada ainda está em andamento.",
  awaitingSignIn:
    "É necessário fazer login no Identity Center. Uma janela de aprovação foi aberta; aprove-a para retomar esta função.",
  failed: "Não foi possível retomar.",
  retry: "Tentar novamente",
  usePopup: "Não foi possível retomar. Use o pop-up da extensão em vez disso.",
  stale: "A extensão foi atualizada. Retome pelo pop-up da extensão.",
};
