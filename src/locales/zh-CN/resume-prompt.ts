import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyZhCN: ResumePromptCopy = {
  offerLine: (profileName: string) => `${profileName} 的会话已过期。`,
  offerAction: "恢复此角色",
  sourceLapsed:
    "您切换前所在的会话也已过期。请从扩展程序的弹出窗口重新打开它。",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `您切换前所在的会话 ${sourceProfileName} 也已过期。请从扩展程序的弹出窗口重新打开 ${sourceProfileName}。`,
  pressed: "正在恢复…",
  resumed: "已恢复。此页面仍显示旧的会话。",
  reload: "重新加载此页面",
  reloading: "正在重新加载…",
  underWay: "仍在恢复中，请稍候。",
  awaitingSignIn:
    "您需要登录 IAM Identity Center。请在打开的窗口中批准，以恢复此角色。",
  failed: "无法恢复。",
  retry: "重试",
  usePopup: "无法恢复。请改用扩展程序的弹出窗口。",
  stale: "扩展程序已更新。请从扩展程序的弹出窗口恢复。",
};
