import type { OrganizationCopy } from "../en/organization";

export const organizationCopyJa: OrganizationCopy = {
  title: "組織の設定",
  intro: "組織の管理者が配る設定です。",
  setupCodeSummary: "設定リンクを開けないとき",
  setupCodeLabel: "管理者から受け取ったリンクを貼り付けてください",
  setupCodeContinue: "続ける",
  fromSetup: (accountId: string, startUrl: string) =>
    `${startUrl} でサインインし、アカウント ${accountId} から読み取ります`,
  fromPolicy: "ブラウザのポリシーから",
  policyOffer: "ブラウザのポリシーに、組織の設定の場所が書かれています。",
  iniOffer: (sessionName: string) =>
    `設定ファイルの [sso-session ${sessionName}] セクションに、組織の設定の場所が書かれています。`,
  discoveredOffer:
    "組織の設定を読み取るための許可セットが、あなたに割り当てられています。",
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
  forgetHelp: "Provider と適用済みの値は残ります。",
  reviewIntro: "「固定」は適用中は変更できず、「推奨」はあとから変更できます。",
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
  popupDiscovered: "組織の設定があります",
  setup: {
    title: "組織のセットアップ",
    intro:
      "組織が配る設定を読み取れるようにします。承認するまで何も変わりません。",
    details: "詳細",
    startUrl: "start URL",
    region: "リージョン",
    account: "設定用のアカウント",
    role: "許可セット",
    bucket: "バケット",
    adding: "この start URL の Provider を追加します。",
    existing: "この start URL の Provider がすでにあるため、それを使います。",
    approve: "承認してサインイン",
    cancel: "キャンセル",
    invalid: "この設定リンクは有効ではありません。",
    newer:
      "この設定リンクを使うには、この拡張機能を新しいバージョンに更新してください。",
    permissionDenied: "権限が許可されなかったため、何も追加していません。",
    full: "Provider の一覧がいっぱいです。Provider を削除してから、設定リンクをもう一度開いてください。",
    disabled:
      "この start URL の Provider はオフになっています。設定ページでオンにしてから、設定リンクをもう一度開いてください。",
    failed: "Provider を追加できませんでした。",
    signingIn: "開いたウィンドウでサインインしてください。",
    signInAgain: "もう一度サインイン",
    reading: "組織の設定を読み取っています…",
    portalIntro:
      "このポータルを拡張機能に追加します。承認するまで何も変わりません。",
    portalAdding:
      "ポータルを追加します。承認したあと、そのポータルにサインインします。",
    portalExisting:
      "このポータルはすでに追加されているため、それを使います。承認したあと、そのポータルにサインインします。",
    portalAdded:
      "ポータルを Provider に追加しました。開いたウィンドウでサインインしてください。",
    portalConnected: "ポータルに接続しました。",
  },
  check: {
    title: "リンクを検証",
    intro: "このリンクで設定を読めるかを確かめます。保存も適用もしません。",
    portalOnly:
      "このリンクはポータルを追加するだけなので、確かめる内容はありません。",
    needsPortal:
      "先にポータルを追加して、サインインしてください。それまでは何も読みません。",
    addPortal: "ポータルを追加",
    button: "検証する",
    checking: "検証しています…",
    notSignedIn: "先にポータルへサインインし、もう一度検証してください。",
    assignmentsUnreadable:
      "割り当てられた許可セットを読めませんでした。もう一度検証してください。",
    refused:
      "接続中の Provider がこのリンクのポータルと一致しないため、何も読みませんでした。",
    failed: "検証を完了できませんでした。",
    patternsHeading: "リンクの許可セット",
    notAssigned: "割り当てられていないため、検証していません。",
    ambiguousPattern:
      "このパターンに複数の許可セットが一致します。同じ許可セットを持つメンバーは、ここで止まります。",
    readsHeading: "検証した許可セット",
    readable: "読めます。",
    truncated: (max: number) =>
      `先頭の ${max} 件の許可セットだけを検証しました。`,
    selectedUsed: (roleName: string) =>
      `あなたの場合は ${roleName} が使われます。`,
    selectedNone:
      "リンクの許可セットのどれも、あなたに割り当てられていません。",
    selectedAmbiguous:
      "あなたの許可セットが複数一致するため、ここで止まります。",
    success: "このリンクで設定を読めます。",
    warning: "設定を読めない許可セットがあります。下の内容を確かめてください。",
    closing:
      "メンバーそれぞれに許可セットが割り当てられているかは、ここでは確かめられません。",
  },
  site: {
    shareTitle: "設定をページに渡す",
    shareIntro: (site: string) =>
      `${site} のセットアップページが、あなたの設定を求めています。「渡す」を押すと、下に表示した内容がすべてそのページに渡ります。ページは受け取った設定をこのブラウザの中だけで使い、ほかへ送信も保存もしません。`,
    shareParts: "渡す内容",
    shareLeftOut: (count: number) =>
      `含まない Provider: ${count} 件（オフのもの、組織の設定では配れないもの）`,
    shareContent: "渡すデータ",
    shareApprove: "渡す",
    shareApproved: "渡しました。元のページに戻ってください。",
    shareDeclined: "何も渡しませんでした。元のページに戻ってください。",
    previewTitle: "下書きのプレビュー",
    previewIntro:
      "この下書きだけを使うメンバーの一覧で、あなたのロールがどう見えるかを示します。今のあなたの一覧と比べます。保存も適用もしません。",
    previewRoles: "あなたのロール",
    previewChanged: (count: number) => `変わるロール: ${count} 件`,
    previewUnchanged: (count: number) => `変わらないロール: ${count} 件`,
    previewTagsAdded: (names: string) => `付くタグ: ${names}`,
    previewTagsRemoved: (names: string) => `外れるタグ: ${names}`,
    previewUnknown: (names: string) =>
      `次の Provider はロールをまだ読み込んでいないため、見え方を出せません: ${names}`,
    previewRenamed: (names: string) =>
      `次の Provider は名前が変わります。名前から付くタグの変化は、ここには反映していません: ${names}`,
    previewNoScript:
      "下書きのスクリプトは実行しないため、プレビューには反映していません。",
    previewContent: "下書きの内容",
    gone: "この要求は期限切れか、有効ではありません。元のページからやり直してください。",
    unreadable: "設定を読み取れませんでした。",
  },
};
