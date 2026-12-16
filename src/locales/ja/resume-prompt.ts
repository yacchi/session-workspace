import type { ResumePromptCopy } from "../en/resume-prompt";

export const resumePromptCopyJa: ResumePromptCopy = {
  offerLine: (profileName: string) =>
    `${profileName} のセッションが期限切れです。`,
  offerAction: "このロールで再開",
  sourceLapsed:
    "切り替え元のセッションも期限切れです。拡張機能のポップアップから開き直してください。",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `切り替え元の ${sourceProfileName} も期限切れです。拡張機能のポップアップから ${sourceProfileName} を開き直してください。`,
  pressed: "再開しています…",
  resumed: "再開しました。このページは古いセッションのままです。",
  reload: "再読み込み",
  reloading: "再読み込みしています…",
  underWay: "再開しています。しばらくお待ちください。",
  awaitingSignIn:
    "IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、このロールで再開します。",
  failed: "再開できませんでした。",
  retry: "もう一度試す",
  usePopup:
    "再開できませんでした。拡張機能のポップアップから操作してください。",
  stale:
    "拡張機能が更新されました。拡張機能のポップアップから再開してください。",
};
