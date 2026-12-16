import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyZhTW: HostAccessCopy = {
  title: "已授予的存取權限",
  intro:
    "Chrome 允許此擴充功能存取的主機。之後授予的主機會顯示使用它的 Provider。沒有任何 Provider 使用的主機可以移除。",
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
    console: "在主控台切換角色、讀取工作階段清單，以及在主控台分頁上運作的功能",
    signin: "登入主控台（聯合身分）與登入頁面",
    sessionChooser: "多工作階段的工作階段選擇頁面",
    switchRole: "切換角色頁面",
    s3Object: "從 S3 取得設定",
    s3RegionProbe: "舊版用來查詢儲存貯體所在的區域（現已不再使用）",
    sts: "在角色鏈中擔任角色（STS AssumeRole）",
    stsGlobal: "無法連線到區域 STS 時使用的全域 STS",
    portal: "使用 AWS 存取入口網站的工作階段取得角色憑證",
    oidc: "以 OIDC 方式登入",
    ssoPortal: "以 OIDC 方式列出帳戶與角色，並取得憑證",
    loopback: "從 OIDC 登入返回，以及從本機服務 Provider 取得設定",
  },
};
