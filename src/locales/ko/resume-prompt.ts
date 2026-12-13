import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyKo: ResumePromptCopy = {
  offerLine: (profileName: string) => `${profileName} 세션이 만료되었습니다.`,
  offerAction: "이 역할로 재개",
  sourceLapsed: "이전 세션도 만료되었습니다. 팝업에서 다시 여세요.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `이전 세션 ${sourceProfileName}도 만료되었습니다. 팝업에서 ${sourceProfileName} 세션을 다시 여세요.`,
  pressed: "재개하는 중…",
  resumed: "재개했습니다. 이 페이지에는 아직 이전 세션이 표시됩니다.",
  reload: "이 페이지 다시 로드",
  reloading: "다시 로드하는 중…",
  underWay: "재개가 아직 진행 중입니다.",
  awaitingSignIn:
    "Identity Center에 로그인해야 합니다. 승인 창이 열렸습니다. 승인하면 이 역할로 재개합니다.",
  failed: "재개할 수 없습니다.",
  retry: "다시 시도",
  usePopup: "재개할 수 없습니다. 대신 확장 프로그램의 팝업을 사용하세요.",
  stale:
    "확장 프로그램이 업데이트되었습니다. 확장 프로그램의 팝업에서 재개하세요.",
};
