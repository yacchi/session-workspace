import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyZhCN: ResumePromptCopy = {
  offerLine: (profileName: string) => `${profileName} 的会话已过期。`,
  offerAction: "以此角色恢复",
  sourceLapsed: "它之前的会话也已过期。请从弹出窗口重新打开。",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `它之前的会话 ${sourceProfileName} 也已过期。请从弹出窗口重新打开 ${sourceProfileName}。`,
  pressed: "正在恢复…",
  resumed: "已恢复。此页面仍显示旧的会话。",
  reload: "重新加载此页面",
  reloading: "正在重新加载…",
  underWay: "恢复仍在进行中。",
  awaitingSignIn:
    "需要登录 Identity Center。已打开批准窗口；批准后将以此角色恢复。",
  failed: "无法恢复。",
  retry: "重试",
  usePopup: "无法恢复。请改用扩展程序的弹出窗口。",
  stale: "扩展程序已更新。请从扩展程序的弹出窗口恢复。",
};
