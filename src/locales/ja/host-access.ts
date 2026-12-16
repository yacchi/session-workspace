import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyJa: HostAccessCopy = {
  title: "許可しているアクセス先",
  intro:
    "Chrome がこの拡張機能に許可しているホストです。後から許可したホストには、それを使う Provider を表示します。どの Provider も使っていないホストは取り消せます。",
  installTime: "インストールのときに許可したもの",
  optional: "後から許可したもの",
  hostHeader: "ホスト",
  purposeHeader: "用途",
  usedByHeader: "使っている Provider",
  unused: "使われていない",
  remove: "取り消す",
  none: "ありません",
  unreadable: "許可の一覧を読めませんでした。",
  purpose: {
    console:
      "Console でのロール切替、セッション一覧の読み取り、Console のタブで動く機能",
    signin: "Console へのサインイン（フェデレーション）とサインイン画面",
    sessionChooser: "マルチセッションのセッション選択画面",
    switchRole: "ロールの切り替え画面",
    s3Object: "S3 から設定ファイルを取得",
    s3RegionProbe:
      "以前のバージョンでバケットのリージョンを調べるのに使っていたもの（今は使いません）",
    sts: "ロールの連鎖でロールを引き受ける（STS の AssumeRole）",
    stsGlobal: "リージョンの STS に接続できないときに使うグローバルの STS",
    portal: "AWS アクセスポータルのセッションでロールの認証情報を取得",
    oidc: "OIDC の方式でのサインイン",
    ssoPortal: "OIDC の方式でアカウントとロールの一覧と認証情報を取得",
    loopback: "OIDC のサインイン後の戻り先と、ローカルサービスからの設定の取得",
  },
};
