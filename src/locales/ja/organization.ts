import type { OrganizationCopy } from "../en/organization";

export const organizationCopyJa: OrganizationCopy = {
  title: "組織の設定",
  experimental: "実験中",
  intro: "組織の管理者が配る設定です。",
  setupCodeSummary: "組織から受け取ったセットアップコードを入力",
  setupCodeLabel: "セットアップコード",
  setupCodeContinue: "続ける",
  fromSetup: (accountId: string, startUrl: string) =>
    `${startUrl} でサインインし、アカウント ${accountId} から読み取ります`,
  fromPolicy: "ブラウザのポリシーから",
  policyOffer: "ブラウザのポリシーに、組織の設定の場所が書かれています。",
  iniOffer: (sessionName: string) =>
    `設定ファイルの [sso-session ${sessionName}] セクションに、組織の設定の場所が書かれています。`,
  permissionSets: (patterns: string) => `許可セット: ${patterns}`,
  setUp: "セットアップ",
  connectFirst: (sessionName: string) =>
    `先に Provider ${sessionName} に接続してから、セットアップしてください。`,
  status: {
    "waiting-for-sign-in":
      "Provider にサインインすると、組織の設定を読み取ります。",
    "not-assigned":
      "設定用のアカウントがあなたに割り当てられていないため、その設定は読み取りません。",
    "permission-set-ambiguous":
      "設定用のアカウントで、あなたの許可セットのうち複数が一致するため、その設定は読み取りません。",
    unreadable: "組織の設定を読み取れませんでした。",
    "no-document": "組織は設定をまだ公開していません。",
    "document-invalid":
      "組織の設定の形式が正しくありません。何も適用していません。",
    "document-newer":
      "組織の設定を使うには、この拡張機能を新しいバージョンに更新してください。",
    "awaiting-review": "組織の設定は、あなたの確認を待っています。",
    applied: "適用済みです。",
  },
  checkedAt: (time: string) => `最終確認: ${time}`,
  refresh: "もう一度確認",
  forget: "使うのをやめる",
  forgetHelp:
    "Provider は残ります。適用済みの値は、あなたの設定としてそのまま残ります。",
  reviewIntro:
    "適用すると、次の値が設定されます。「固定」の値は適用中は変更できません。「推奨」の値はあとから変更できます。",
  apply: "適用",
  notConnected:
    "組織の Provider のうち、接続できなかったものがあります。設定の Provider の一覧から接続してください。",
  fixed: "固定",
  recommended: "推奨",
  settingsHeading: "設定",
  tagRulesHeading: "タグのルール",
  providersHeading: "Provider",
  scriptHeading: "スクリプト",
  scriptOffered:
    "組織が提供しているスクリプトです。スクリプトエディターで採用するまで実行されません。",
  scriptAdopted: "あなたのスクリプトは、組織が提供しているものと同じです。",
  openScript: "スクリプトエディターで開く",
  skipped: (count: number) =>
    `上限を超えるため、${count} 件は追加していません。`,
  administered: "管理者が設定",
  fromOrganization: "組織から",
  popupReview: "組織の設定が、あなたの確認を待っています",
  setup: {
    title: "組織のセットアップ",
    intro:
      "このセットアップコードで IAM Identity Center の Provider を追加し、サインインした後に組織の設定を読み取ります。承認するまで何も変わりません。",
    startUrl: "start URL",
    region: "リージョン",
    account: "設定用のアカウント",
    role: "許可セット",
    bucket: "バケット",
    existing: "この start URL の Provider がすでにあるため、それを使います。",
    approve: "承認してサインイン",
    cancel: "キャンセル",
    invalid: "このセットアップコードは有効ではありません。",
    newer:
      "このセットアップコードを使うには、この拡張機能を新しいバージョンに更新してください。",
    permissionDenied: "権限が許可されなかったため、何も追加していません。",
    full: "Provider の一覧がいっぱいです。Provider を削除してから、セットアップコードをもう一度貼り付けてください。",
    disabled:
      "この start URL の Provider はオフになっています。設定ページでオンにしてから、セットアップコードをもう一度貼り付けてください。",
    failed: "Provider を追加できませんでした。",
    signingIn: "開いたウィンドウでサインインしてください。",
    signInAgain: "もう一度サインイン",
    reading: "組織の設定を読み取っています…",
    applied: "組織の設定を適用しました。このタブは閉じて構いません。",
    openSettings: "設定を開く",
  },
};
