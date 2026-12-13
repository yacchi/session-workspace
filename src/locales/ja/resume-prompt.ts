import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyJa: ResumePromptCopy = {
  offerLine: (profileName: string) =>
    `${profileName} のセッションが期限切れです。`,
  offerAction: "このロールで再開",
  sourceLapsed:
    "手前のセッションも切れています。popup から開き直してください。",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `手前の ${sourceProfileName} も切れています。popup から ${sourceProfileName} を開き直してください。`,
  pressed: "再開しています…",
  resumed: "再開しました。この画面は古いままです。",
  reload: "再読み込み",
  reloading: "再読み込みしています…",
  underWay: "再開の手続きを続けています。",
  awaitingSignIn:
    "Identity Center へのサインインが必要です。承認の画面を開きました。承認すると、このロールで再開します。",
  failed: "再開できませんでした。",
  retry: "もう一度試す",
  usePopup:
    "再開できませんでした。拡張機能のポップアップから操作してください。",
  stale:
    "拡張機能が更新されました。拡張機能のポップアップから再開してください。",
};
