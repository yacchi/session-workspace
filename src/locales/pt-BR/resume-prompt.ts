import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyPtBR: ResumePromptCopy = {
  offerLine: (profileName: string) => `A sessão ${profileName} expirou.`,
  offerAction: "Retomar esta função",
  sourceLapsed:
    "A sessão da qual você alternou também expirou. Abra-a novamente pelo pop-up da extensão.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `A sessão da qual você alternou, ${sourceProfileName}, também expirou. Abra ${sourceProfileName} novamente pelo pop-up da extensão.`,
  pressed: "Retomando…",
  resumed: "Retomada. Esta página ainda mostra a sessão antiga.",
  reload: "Recarregar esta página",
  reloading: "Recarregando…",
  underWay: "Ainda retomando. Aguarde.",
  awaitingSignIn:
    "É necessário fazer login no IAM Identity Center. Aprove na janela que foi aberta para retomar esta função.",
  failed: "Não foi possível retomar.",
  retry: "Tentar novamente",
  usePopup: "Não foi possível retomar. Use o pop-up da extensão em vez disso.",
  stale: "A extensão foi atualizada. Retome pelo pop-up da extensão.",
};
