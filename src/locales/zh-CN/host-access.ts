import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyZhCN: HostAccessCopy = {
  title: "已授予的访问权限",
  intro:
    "Chrome 允许此扩展程序访问的主机。之后授予的主机会显示使用它的 Provider。没有任何 Provider 使用的主机可以移除。",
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
    switchRole: "切换角色页面",
    s3Object: "从 S3 获取配置文件",
    s3RegionProbe: "旧版本用于查找存储桶所在的区域（现已不再使用）",
    sts: "在角色链中担任角色（STS AssumeRole）",
    stsGlobal: "无法访问区域 STS 时使用的全局 STS",
    portal: "使用 AWS 访问门户的会话获取角色凭证",
    oidc: "使用 OIDC 方式登录",
    ssoPortal: "使用 OIDC 方式列出账号和角色并获取凭证",
    loopback: "从 OIDC 登录返回，以及从本地服务 Provider 获取配置",
  },
};
