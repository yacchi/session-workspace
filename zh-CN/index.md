# Session Workspace for AWS

一个 Chrome 扩展程序，用于在 AWS Console 中切换 AWS 角色，并让多个 Console 会话并排保持打开。

**仅适用于 AWS Console 的多会话。**本扩展程序通过 AWS 多会话登录，把每个角色作为独立会话打开，因此必须在 AWS Console 中启用多会话。未启用时无法切换任何角色，本扩展程序也就没有用处。见[开始使用](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html#multi-session)。

[添加到 Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [开始使用](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html)

显示可用 AWS 角色的扩展弹出窗口

## 概览

- 可从 IAM Identity Center、S3 对象、`127.0.0.1` 上的本地服务、Builder ID 的 AWS 项目，或粘贴的配置中加载 配置文件。AWS 共享配置文件（`~/.aws/config`）和 AESR 配置都可以原样粘贴。
- 通过 AWS 多会话登录，将每个 配置文件 作为独立的 AWS Console 会话打开，因此生产环境和开发环境可以同时保持打开。Console 的页头会显示 配置文件 的颜色；开启 **按账号为 Console 标签页分组** 后，每个账号的标签页会放在各自的标签页分组中。 生产环境和开发环境并排打开，通过标签页分组和页头颜色区分
- 同一账号中的其他角色，可以与当前会话并排打开，也可以替换当前会话打开。弹出窗口会询问你选择哪一种。 将同一账号中的其他角色与当前会话并排打开
- 会话过期后，页面上会显示 **恢复此角色** 按钮。点击它，即可用新的会话回到同一页面。在你点击之前，扩展程序不会做任何操作。 通过按钮恢复已过期的页面
- 在 AWS 的会话选择页面上，每个会话顶部会显示其配置文件名称。AWS 只按账号和角色列出会话，借助名称就能分清各个会话。 AWS 会话选择页面各卡片上显示的配置文件名称
- 自动沿着 `source_profile` 的角色链切换。
- 通过标签、搜索和一小段脚本，控制哪些 配置文件 显示在弹出窗口中，以及它们的名称和颜色。
- 还可以让 AI 代理起草配置和脚本；你采用之前不会有任何改动。

按标签筛选并搜索

## 文档

- [开始使用](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html)：安装扩展程序并打开第一个角色
- [Provider](https://yacchi.github.io/session-workspace/zh-CN/providers.html)：从 IAM Identity Center、S3、本地服务或 AWS 项目 加载 配置文件
- [自定义列表](https://yacchi.github.io/session-workspace/zh-CN/customize.html)：标签、脚本和弹出窗口的控件
- [用 AI 代理进行配置](https://yacchi.github.io/session-workspace/zh-CN/ai.html)
- [故障排除与常见问题](https://yacchi.github.io/session-workspace/zh-CN/help.html)：停止工作时怎么办，以及常见问题
- [从 AESR 迁移](https://yacchi.github.io/session-workspace/zh-CN/aesr.html)
- [隐私](https://yacchi.github.io/session-workspace/zh-CN/privacy.html)

## 隐私

本扩展程序没有自己的服务器，不会向作者、分析服务或广告服务发送数据。它只连接 AWS、你配置的 S3 存储桶或本地服务，以及 127.0.0.1。角色凭证和长期有效的密钥不会被保存。详情见[隐私政策](https://yacchi.github.io/session-workspace/zh-CN/privacy.html)，源代码在 [GitHub](https://github.com/yacchi/session-workspace)。
