# 开始使用

## 1. 安装

从 [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) 添加扩展程序。需要 Chrome 127 或更高版本。

如果想自己构建，请看[源代码](https://github.com/yacchi/session-workspace)：执行 `pnpm install`、`pnpm build`，然后在开启 **开发者模式** 的 `chrome://extensions` 中加载 `dist/`。

## 2. 启用多会话 {#multi-session}

本扩展程序只在 AWS Console 启用多会话时才能使用。登录 AWS Console，打开右上角的账号菜单，启用多会话。启用不会让任何人退出登录。之后 Console 在同一浏览器中最多可保持五个会话。

多会话关闭时，弹出窗口会提示这一点，也不会切换任何角色。

## 3. 添加第一批 配置文件

最快的办法是粘贴你现有的配置：

1. 打开设置页面：右键点击扩展程序图标并选择 **选项**，或点击弹出窗口中的齿轮图标。
2. 打开 **配置文件**，粘贴配置，然后点击 **启用配置**。

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

AWS 共享配置文件（`~/.aws/config`）可以原样粘贴。以下内容都能读取：带有 `role_arn` 和 `source_profile` 的 `[profile …]` 段，使用 `[sso-session …]`、`sso_account_id` 和 `sso_role_name` 的 AWS CLI 单点登录 配置文件，以及由 `aws login` 写入的 配置文件。单点登录 配置文件 需要先连接 [IAM Identity Center Provider](https://yacchi.github.io/session-workspace/zh-CN/providers.html#iam-identity-center) 才能打开。AESR 配置同样可以原样使用。本扩展程序不使用访问密钥，因此请勿粘贴 `~/.aws/credentials` 文件。

若要改为从 IAM Identity Center、S3 或其他来源读取 配置文件，请添加 [Provider](https://yacchi.github.io/session-workspace/zh-CN/providers.html)。

## 4. 打开角色

从工具栏打开弹出窗口，点击某个 配置文件。它会在自己的标签页中作为 AWS Console 会话打开。可以按 配置文件、角色或账号搜索；排序方式可以是按名称、按使用频率，或按 `sws_priority`。

弹出窗口

## 设置页面

| 部分 | 内容 |
| --- | --- |
| 常规 | 主题、语言、Console 选项，以及已授予扩展程序的主机 |
| Provider | 获取 配置文件 的来源 |
| 配置文件 | 你粘贴或编写的配置（`~/.aws/config` 或 AESR 格式） |
| 标签 | 针对 配置文件 标签的规则 |
| 脚本 | 将所有来源转换为 配置文件 并调整弹出窗口的 JavaScript |
| 生效配置 | 汇总所有来源并经脚本处理后，实际在用的全部 配置文件 |
| 借助 AI 进行设置 | 用 AI 代理进行配置 |
| 配置同步 | 设置是只保留在本设备，还是通过 Chrome 同步 |
| 组织 | 由你的组织分发的设置（仅在有组织设置时显示） |
| 诊断 | 获取或登录失败时的详细信息，以及已打开会话的列表 |

生效的配置
