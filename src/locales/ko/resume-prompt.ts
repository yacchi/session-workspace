import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyKo: ResumePromptCopy = {
  offerLine: (profileName: string) => `${profileName} 세션이 만료되었습니다.`,
  offerAction: "이 역할로 재개",
  sourceLapsed:
    "역할을 전환하기 전의 세션도 만료되었습니다. 확장 프로그램의 팝업에서 다시 여세요.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `역할을 전환하기 전의 세션 ${sourceProfileName}도 만료되었습니다. 확장 프로그램의 팝업에서 ${sourceProfileName} 세션을 다시 여세요.`,
  pressed: "재개하는 중…",
  resumed: "재개했습니다. 이 페이지에는 아직 이전 세션이 표시됩니다.",
  reload: "이 페이지 다시 로드",
  reloading: "다시 로드하는 중…",
  underWay: "아직 재개하는 중입니다. 잠시 기다려 주세요.",
  awaitingSignIn:
    "IAM Identity Center에 로그인해야 합니다. 열린 창에서 승인하면 이 역할로 재개합니다.",
  failed: "재개할 수 없습니다.",
  retry: "다시 시도",
  usePopup: "재개할 수 없습니다. 대신 확장 프로그램의 팝업을 사용하세요.",
  stale:
    "확장 프로그램이 업데이트되었습니다. 확장 프로그램의 팝업에서 재개하세요.",
};
