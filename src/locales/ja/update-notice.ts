import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyJa: UpdateNoticeCopy = {
  ready: (version: string) => `新しい版 ${version} があります。`,
  update: "更新",
  saveFirst:
    "更新するとこのページは閉じます。編集中の内容は先に保存してください。",
  check: "更新を確認",
  upToDate: "最新の版です。",
  downloading: "新しい版をダウンロードしています。",
  throttled: "確認の間隔が短すぎます。しばらくしてからもう一度お試しください。",
  failed: "更新を確認できませんでした。",
};
