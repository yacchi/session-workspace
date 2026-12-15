import type { OrganizationCopy } from "../en/organization";

export const organizationCopyJa: OrganizationCopy = {
  title: "組織の設定",
  experimental: "実験的",
  intro: "組織の管理者が配布する設定です。この機能が実験的な間は無料です。",
  notSetUp:
    "設定されていません。管理者から受け取った初期設定のコードを貼り付けるか、ブラウザーのポリシーで設定してもらってください。",
  setupCodeLabel: "初期設定のコード",
  setupCodeContinue: "続ける",
  fromSetup: (accountId: string, startUrl: string) =>
    `アカウント ${accountId} から、${startUrl} を通して読み取ります`,
  fromPolicy: "ブラウザーのポリシーから",
  status: {
    "waiting-for-sign-in":
      "Provider にサインインすると、組織の設定を読み取ります。",
    "not-assigned":
      "設定用のアカウントがあなたに割り当てられていないため、その設定は読み取りません。",
    unreadable: "組織の設定を読み取れませんでした。",
    "no-certificate":
      "組織に証明書がないため、組織の設定は適用しません。Provider は残ります。",
    "certificate-invalid":
      "組織の証明書が有効ではないため、組織の設定は適用しません。",
    "certificate-expired":
      "組織の証明書が期限切れのため、組織の設定はもう適用していません。",
    "no-document": "組織は設定をまだ公開していません。",
    "document-invalid":
      "組織の設定を解釈できませんでした。何も適用していません。",
    "document-newer": "組織の設定には、この拡張機能の新しい版が必要です。",
    "awaiting-review": "組織の設定は、あなたの確認を待っています。",
    applied: "適用済み。",
  },
  validUntil: (date: string) => `証明書の有効期限: ${date}`,
  expiredOn: (date: string) => `証明書は ${date} に期限切れになりました`,
  checkedAt: (time: string) => `最終確認: ${time}`,
  refresh: "もう一度確認",
  forget: "使用をやめる",
  forgetHelp:
    "Provider は残ります。適用済みの値は、あなたの設定としてそのまま残ります。",
  reviewIntro:
    "適用すると、これらの値が設定されます。適用中は固定の値を変更できません。推奨の値は出発点として、変更できます。",
  apply: "適用",
  fixed: "固定",
  recommended: "推奨",
  settingsHeading: "設定",
  tagRulesHeading: "タグのルール",
  providersHeading: "Provider",
  scriptHeading: "スクリプト",
  scriptOffered:
    "組織がこのスクリプトを提供しています。スクリプトエディターで採用した後にのみ実行されます。",
  scriptAdopted: "あなたのスクリプトは、組織が提供しているものと同じです。",
  openScript: "スクリプトエディターで開く",
  skipped: (count: number) =>
    `${count} 件は収まらなかったため、追加していません。`,
  administered: "管理者が設定",
  fromOrganization: "組織から",
  popupReview: "組織の設定が、あなたの確認を待っています",
  setup: {
    title: "組織のセットアップ",
    intro:
      "このリンクは IAM Identity Center の Provider を追加し、サインインした後に組織の設定を読み取ります。承認するまで何も変わりません。",
    openedFrom: "開いた元",
    unknown: "不明",
    startUrl: "開始 URL",
    region: "リージョン",
    account: "設定用のアカウント",
    role: "読み取りに使うロール",
    bucket: "バケット",
    existing: "この開始 URL の Provider は既にあるため、それを使います。",
    approve: "承認してサインイン",
    cancel: "キャンセル",
    invalid: "このセットアップリンクは有効ではありません。",
    newer: "このセットアップリンクには、この拡張機能の新しい版が必要です。",
    permissionDenied: "許可が拒否されました。何も追加していません。",
    full: "Provider の一覧がいっぱいです。Provider を削除してから、リンクをもう一度開いてください。",
    disabled:
      "この開始 URL の Provider はオフになっています。設定でオンにしてから、リンクをもう一度開いてください。",
    failed: "Provider を追加できませんでした。",
    signingIn: "開いたウィンドウでサインインしてください。",
    signInAgain: "もう一度サインイン",
    reading: "組織の設定を読み取っています…",
    applied: "組織の設定を適用しました。このタブは閉じて構いません。",
    openSettings: "設定を開く",
  },
};
