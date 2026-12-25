import type { UpdateNoticeCopy } from "../en/update-notice";

export const updateNoticeCopyZhCN: UpdateNoticeCopy = {
  ready: (version: string) => `版本 ${version} 已准备好。`,
  update: "更新",
  saveFirst: "更新会关闭此页面。请先保存您的更改。",
  check: "检查更新",
  upToDate: "您使用的是最新版本。",
  downloading: "正在下载新版本。",
  throttled: "检查过于频繁。请稍后再试。",
  failed: "无法检查更新。",
};
