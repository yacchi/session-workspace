import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyZhCN: HostAccessCopy = {
  title: "已授予的访问权限",
  intro:
    "Chrome 允许此扩展程序访问的主机。之后授予的主机会注明使用它的 Provider；没有任何 Provider 使用的主机可以移除。",
  installTime: "安装时授予",
  optional: "之后授予",
  hostHeader: "主机",
  purposeHeader: "用途",
  usedByHeader: "使用它的 Provider",
  unused: "未使用",
  remove: "移除",
  none: "无",
  unreadable: "无法读取已授予的访问权限。",
  purpose: {
    console:
      "在 Console 中切换角色、读取会话列表，以及在 Console 标签页上运行的功能",
    signin: "登录 Console（federation）及登录页面",
    sessionChooser: "多会话的会话选择页面",
    switchRole: "Switch Role 页面",
    s3Object: "获取配置文件（S3）",
    s3RegionProbe: "旧版本用于查找存储桶所在的区域；现已不再使用",
    sts: "角色链的 AssumeRole（STS）",
    stsGlobal: "无法访问区域 STS 时的后备方案（全局 STS）",
    portal: "从访问门户的会话借用角色凭证",
    oidc: "使用 OIDC 方式登录",
    ssoPortal: "使用 OIDC 方式获取账号、角色及凭证",
    loopback: "捕获 OIDC 登录的重定向，以及本地服务",
  },
};
