import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";
import type { LifecycleCopy } from "../en/lifecycle";

export const lifecycleCopyJa: LifecycleCopy = {
  loading: "操作を読み込んでいます…",
  empty: "操作できるロールはありません。",
  failure: "操作を読み込めませんでした。AWS の画面で操作してください。",
  success: "操作を読み込みました。",
  active: "有効",
  expired: "期限切れ",
  inactive: "無効",
  manual:
    "設定した Source で AWS の Switch Role を手動で行い、元のタブに戻って再読み込みしてください。",
  different:
    "AWS は別のセッションでこのロールを開き直しました。元のページをそのセッションで開くには、「別のセッションでページを開く」を押してください。",
  acting: {
    signOut: {
      pending: "サインアウトしています…",
      "awaiting-sign-in":
        "サインアウトするには IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、サインアウトを続けます。",
      completed: "サインアウトしました。",
      "handed-off": "AWS のページを開きました。そのページで続けてください。",
      failed: "サインアウトできませんでした。",
    },
    resume: {
      pending: "再開しています…",
      "awaiting-sign-in":
        "再開するには IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、再開を続けます。",
      completed: "再開しました。",
      "handed-off": "AWS のページを開きました。そのページで続けてください。",
      failed: "再開できませんでした。",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "もう一度お試しください。",
  actingNoRetry: "この操作はもう行えません。",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "IAM Identity Center へのサインインが必要です。",
    ISSUE_NOT_ISSUABLE: "このロールは拡張機能から直接は開けません。",
    ISSUE_SESSION_LIMIT: "AWS で同時に使えるセッションの上限に達しています。",
    ISSUE_UNREACHABLE:
      "AWS または IAM Identity Center から応答がありませんでした。",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "詳しくは設定ページを開いてください。",
  signOut: "ロールからサインアウト",
  reactivate: "ロールを開き直す",
  returnToWorking: "作業していたロールに戻る",
  showManual: "手動で戻す手順を表示",
  confirmDifferent: "別のセッションでページを開く",
  stateLine: (state: string) => `状態: ${state}`,
  actionsFor: (label: string) => `${label} の操作`,
};
