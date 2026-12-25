import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyZhTW: UpdateNoticeCopy = {
  ready: (version: string) => `版本 ${version} 已準備好。`,
  update: "更新",
  saveFirst: "更新會關閉此頁面。請先儲存您的變更。",
  check: "檢查更新",
  upToDate: "您使用的是最新版本。",
  downloading: "正在下載新版本。",
  throttled: "檢查次數過於頻繁。請稍後再試。",
  failed: "無法檢查更新。",
};
