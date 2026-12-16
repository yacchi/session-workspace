import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyZhTW: ResumePromptCopy = {
  offerLine: (profileName: string) => `${profileName} 的工作階段已過期。`,
  offerAction: "恢復此角色",
  sourceLapsed:
    "您切換前所在的工作階段也已過期。請從擴充功能的彈出式視窗重新開啟它。",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `您切換前所在的工作階段 ${sourceProfileName} 也已過期。請從擴充功能的彈出式視窗重新開啟 ${sourceProfileName}。`,
  pressed: "正在恢復…",
  resumed: "已恢復。此頁面仍顯示舊的工作階段。",
  reload: "重新載入此頁面",
  reloading: "正在重新載入…",
  underWay: "仍在恢復中，請稍候。",
  awaitingSignIn:
    "您需要登入 IAM Identity Center。請在開啟的視窗中核准，以恢復此角色。",
  failed: "無法恢復。",
  retry: "再試一次",
  usePopup: "無法恢復。請改用擴充功能的彈出式視窗。",
  stale: "擴充功能已更新。請從擴充功能的彈出式視窗恢復。",
};
