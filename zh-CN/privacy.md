# 隐私政策

Session Workspace for AWS 不连接作者的任何服务器，不为作者收集数据，也不向分析服务或广告服务发送数据。它不运行远程代码：它运行的每一段脚本，要么随扩展程序打包，要么由你在设置页面编写，要么由你运行的 AI 代理提出、经你在设置页面采用。脚本在一个无法连接任何地方的沙箱页面中运行。

## 它会处理什么

以下内容都只用于提供扩展程序的功能。

- 为了切换角色、列出会话和登录，扩展程序使用浏览器中的 AWS Console 和 access portal 会话。它不读取 cookie。使用 OIDC 方式时，它会保留一个有效期约一小时的访问令牌，只放在会话内存中。它不保留角色凭证，也不保留长期有效的密钥。
- 它的内容脚本会读取 AWS Console 和登录页面上显示的账号、角色和会话列表。`tabs` 权限用于查找 AWS Console 标签页，并在其中打开会话。
- 配置文件、Provider、脚本、标签和设置由 Chrome 存储在本设备上。开启同步后，只有配置文件和脚本会保存到 Chrome 同步中，它属于你的 Google 账号。登录状态、会话和诊断信息永远不会被同步。
- 数据只会发送到 AWS、你配置的 S3 存储桶或本地服务，以及你本机上的 127.0.0.1。具体的主机列在 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) 中。
- 只有当你使用 **复制消息** 并自己粘贴，或者用你选择的代理运行 **交给 AI 代理** 时，数据才会到达 AI 服务。见[会发送什么](https://yacchi.github.io/session-workspace/zh-CN/ai.html#what-is-sent)。

从 Chrome API 获得的信息，其使用和传输遵守 [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/)，包括 Limited Use 的要求。数据不会出售，不会用于广告或信用评估，也不会被人查看。

## 问题报告 {#problem-reports}

扩展程序不会自动发送报告。当你自己在[报告问题](https://yacchi.github.io/session-workspace/zh-CN/report.html)发送时，你写的内容、粘贴的状态报告（如有）、填写的电子邮件地址（如有）以及接收时间会保存在 AWS 东京区域。包含真实名称的报告不会被接受。只有作者会收到，仅用于调查问题和回复你。调查时可能会使用 AI 服务，但不会向其提供你的电子邮件地址。报告会在 90 天后自动删除，删除完成可能还需要几天。发给作者的通知邮件只包含受理编号、不含名称的摘要（版本、错误代码、是否希望回复）以及 90 天后失效的链接；该邮件可能会保留更长时间。如需提前删除，请告诉我们受理编号。

## 删除你的数据

卸载扩展程序即可。你选择同步的数据，也可以在 Google 账号中清除 Chrome 同步数据来删除。

## 联系方式

如有疑问，请使用 [GitHub Issues](https://github.com/yacchi/session-workspace/issues)。安全问题请通过[私密漏洞报告](https://github.com/yacchi/session-workspace/security/advisories/new)提交。
