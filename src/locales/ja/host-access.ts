import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyJa: HostAccessCopy = {
  title: "許可しているアクセス先",
  intro:
    "Chrome がこの拡張機能に許しているホストです。後から許したものには、それを使う Provider を添えます。どの Provider も使っていないものは取り消せます。",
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
    signin: "Console へのサインイン（federation）とサインインの画面",
    sessionChooser: "マルチセッションのセッション選択の画面",
    switchRole: "ロール切替の画面",
    s3Object: "設定ファイルの取得（S3）",
    s3RegionProbe:
      "以前の版がバケットのリージョンを調べるのに使ったもの。今は使いません",
    sts: "ロールの連鎖の AssumeRole（STS）",
    stsGlobal: "リージョンの STS に届かないときの退路（グローバルの STS）",
    portal: "ポータルのセッションからロールの資格情報を借りる",
    oidc: "OIDC の方式のサインイン",
    ssoPortal: "OIDC の方式でのアカウントとロールの一覧と資格情報",
    loopback: "OIDC のサインインの戻り先の捕捉と、Native local service",
  },
};
