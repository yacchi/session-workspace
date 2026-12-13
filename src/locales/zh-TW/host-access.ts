import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyZhTW: HostAccessCopy = {
  title: "已授予的存取權限",
  intro:
    "Chrome 允許此擴充功能存取的主機。之後授予的主機會列出使用它的 Provider；沒有任何 Provider 使用的主機可以移除。",
  installTime: "安裝時授予",
  optional: "之後授予",
  hostHeader: "主機",
  purposeHeader: "用途",
  usedByHeader: "使用的 Provider",
  unused: "未使用",
  remove: "移除",
  none: "無",
  unreadable: "無法讀取已授予的存取權限。",
  purpose: {
    console:
      "在 Console 切換角色、讀取工作階段清單，以及在 Console 分頁上運作的功能",
    signin: "登入 Console（federation）與登入頁面",
    sessionChooser: "多重工作階段的工作階段選擇頁面",
    switchRole: "Switch Role 頁面",
    s3Object: "取得設定檔（S3）",
    s3RegionProbe: "舊版用來查詢儲存貯體所在的區域；現已不再使用",
    sts: "角色鏈的 AssumeRole（STS）",
    stsGlobal: "無法連線到區域 STS 時的備援（全域 STS）",
    portal: "從存取入口網站的工作階段借用角色憑證",
    oidc: "以 OIDC 方式登入",
    ssoPortal: "以 OIDC 方式取得帳戶、角色與憑證",
    loopback: "攔截 OIDC 登入的重新導向，以及原生本機服務",
  },
};
