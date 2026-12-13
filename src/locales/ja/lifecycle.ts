import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyJa: LifecycleCopy = {
  loading: "ライフサイクル操作を読み込んでいます…",
  empty: "操作できる管理対象ロールはありません。",
  failure:
    "ライフサイクル操作を安全に読み込めません。AWS の標準画面を使用してください。",
  success: "利用可能な操作を読み込みました。",
  active: "有効",
  expired: "期限切れ",
  inactive: "無効",
  manual:
    "設定済みの Source から AWS の Switch Role を手動で完了し、元のタブに戻って再読み込みしてください。",
  different:
    "AWS は別のセッション枠でロールを復旧しました。保存したページをその確認済み枠で開くには、もう一度明示的に確認してください。",
  acting: {
    signOut: {
      pending: "サインアウトしています…",
      "awaiting-sign-in":
        "サインアウトするには IAM Identity Center へのサインインが必要です。開いた承認の画面で承認すると、続けてサインアウトします。",
      completed: "サインアウトしました。",
      "handed-off":
        "AWS のページに引き継ぎました。開いたページで続けてください。",
      failed: "サインアウトできませんでした。",
    },
    resume: {
      pending: "再開しています…",
      "awaiting-sign-in":
        "再開するには IAM Identity Center へのサインインが必要です。開いた承認の画面で承認すると、続けて再開します。",
      completed: "再開しました。",
      "handed-off":
        "AWS のページに引き継ぎました。開いたページで続けてください。",
      failed: "再開できませんでした。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "もう一度実行できます。",
  actingNoRetry: "同じ操作はもう選べません。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "IAM Identity Center への再接続が必要です。",
    ISSUE_NOT_ISSUABLE: "このロールは発行では開けません。",
    ISSUE_SESSION_LIMIT: "AWS が同時に持てるセッションの上限に達しています。",
    ISSUE_UNREACHABLE:
      "AWS または IAM Identity Center から応答がありませんでした。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "詳しくは設定ページを開いてください。",
  signOut: "ロールをサインアウト",
  reactivate: "ロールを再有効化",
  returnToWorking: "作業していたロールに戻る",
  showManual: "手動復旧の手順を表示",
  confirmDifferent: "確認済みの別セッションでページを開く",
  stateLine: (state: string) => `状態: ${state}`,
  actionsFor: (label: string) => `${label} の操作`,
};
