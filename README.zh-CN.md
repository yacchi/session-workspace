# Session Workspace for AWS

[English](README.md) | [日本語](README.ja.md) | 简体中文

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/yacchi/session-workspace/badge)](https://scorecard.dev/viewer/?uri=github.com/yacchi/session-workspace)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18397/badge)](https://www.bestpractices.dev/projects/18397)

在浏览器工具栏中切换 AWS 控制台的角色，并借助 AWS 多会话登录同时打开多个账户和角色。

<img src="https://yacchi.github.io/session-workspace/assets/shots/zh-CN/light/popup.png" alt="扩展程序的弹出窗口：搜索框、按标签着色的 AWS 配置文件列表以及标签筛选" width="420">

- 可以直接粘贴 AWS Extend Switch Roles（AESR）的设置或 `~/.aws/config`。
- 在同一窗口的多个标签页中并排打开多个账户和角色的控制台。
- 从 IAM Identity Center、S3 或本地服务加载配置文件，并在团队中共享同一份配置。
- 通过搜索、标签和颜色查找配置文件。界面支持 9 种语言。

**[添加到 Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)** · **[使用指南](https://yacchi.github.io/session-workspace/zh-CN/)**

### 关于本仓库

代码公开是为了让你、你的组织或 AI 审查者能够审计其内容。以下各节说明扩展程序连接哪些地址、保存哪些数据、如何构建与检查，以及如何确认 Chrome 网上应用店中的版本是由这些代码构建的。

## 简介

这是一个 Chrome 扩展程序，从 S3 或本地服务获取 AWS 角色配置，并在 AWS 管理控制台中切换角色。它基于 AWS 控制台的多会话支持运行，没有该支持就没有用处。可从 [Chrome 应用商店](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)安装，也可以[从源码构建](#从源码构建)。

配置来自各个提供方（provider）：使用 IAM Identity Center 的 S3、`127.0.0.1` 上的本地服务，以及此浏览器已登录的 AWS 项目（Builder ID）。组织文档只会在你批准之后，从一个 S3 存储桶读取。

## 网络访问与权限

此扩展程序只与 AWS 主机和本机的 `127.0.0.1` 通信。它没有自己的服务器，不会向作者、统计分析或广告发送任何内容。扩展程序页面的 CSP `connect-src` 将连接限制为：

`'self'` `https://*.amazonaws.com` `https://console.aws.amazon.com` `https://*.console.aws.amazon.com` `https://signin.aws.amazon.com` `https://*.signin.aws.amazon.com` `https://*.app.aws` `http://127.0.0.1:*`

运行脚本的沙盒页面使用 `connect-src 'none'`，无法连接到任何地方。

### 来自设置页面的消息

扩展程序只接受来自设置页面 `https://yacchi.github.io/session-workspace/setup/*` 的消息。其他页面的消息会被忽略。发放设置链接的页面（`setup/` 及其 `index.html`）可以：

- 获取扩展程序的版本（`SETUP_LINK_HELLO`）；
- 在该页面所在标签旁边的新标签中打开设置链接的确认页面（`SETUP_LINK_OPEN`）；
- 以同样的方式打开检查设置链接的页面（`SETUP_LINK_CHECK`）。

`setup/` 下的任何页面（例如 `organization.json` 的编辑页面）都可以从顶层框架发送 `SITE_BRIDGE` 消息：

- 获取扩展程序的版本和支持的功能（`hello`）；
- 在该页面所在标签旁边的新标签中打开询问你是否提供设置的页面（`settings.request`），并取得你的回答（`settings.result`）；
- 在该页面所在标签旁边的新标签中打开 `organization.json` 草稿的预览（`preview.open`）。

只有在你按下“提供”之后，设置才会交给该页面，而且只包含当时显示的内容：组织可以分发的设置、标签规则和提供方，其中包括提供方名称、start URL、存储桶、账户 ID 和权限集名称。这三部分都可以排除。脚本、配置文件、角色列表和登录状态绝不会包含在内。回答只能由提出请求的页面在 5 分钟内取得一次。预览不会保存任何内容，不会连接到任何地方，也不会运行草稿中的脚本；预览结果不会发送给该页面。

这些消息都不能添加 Provider、请求权限、保存设置或连接。这些只会在设置链接的确认页面按下“批准”时进行。

### 安装时授予的主机

| 主机                                 | 用途                                                                 |
| ------------------------------------ | -------------------------------------------------------------------- |
| `https://*.console.aws.amazon.com/*` | 切换角色、读取控制台的会话列表，以及控制台标签页中的内容脚本         |
| `https://*.signin.aws.amazon.com/*`  | 登录控制台（联合身份）、切换角色页面、多会话选择页面，以及启用多会话 |

### 使用时按来源申请的主机

清单中声明的范围较宽，但扩展程序只会在你保存或连接提供方时，向 Chrome 申请所需的来源。如果你拒绝，该提供方就无法使用。Chrome 可能在一个对话框中列出多个主机，因此对话框的数量与授予的主机数量不同（例如，用门户会话方式连接时，门户和两个 STS 主机显示在同一个对话框中）。AI 桥接不使用此权限：桥接只通过 CORS 响应扩展程序页面，连接保持在 CSP 的 `http://127.0.0.1:*` 之内。

| 声明                        | 实际申请的来源                                                                           | 时机                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `https://*.amazonaws.com/*` | `https://<bucket>.s3.<region>.amazonaws.com/*`                                           | 保存 S3 位置时（所选区域的）                                 |
|                             | `https://sts.<region>.amazonaws.com/*` 和 `https://sts.amazonaws.com/*`                  | 连接 IAM Identity Center 提供方时（角色链的 AssumeRole）     |
|                             | `https://oidc.<region>.amazonaws.com/*` 和 `https://portal.sso.<region>.amazonaws.com/*` | 用 OIDC 方式连接时                                           |
|                             | `https://session-workspace-<account>-<region>-an.s3.<region>.amazonaws.com/*`            | 批准设置组织配置时，或检查设置链接时（组织配置账户的存储桶） |
|                             | `https://<bucket>.s3.<region>.amazonaws.com/*`                                           | 批准或检查指定了存储桶的设置链接时                           |
| `https://*.app.aws/*`       | `https://<instance>.portal.<region>.app.aws/*`                                           | 用门户会话方式连接时                                         |
| `http://127.0.0.1/*`        | `http://127.0.0.1/*`                                                                     | 接收 OIDC 登录重定向，以及本地原生服务                       |

### 查看并缩小已授予的权限

设置页面的“提供方”下有标题为 **已授予的访问** 的部分，列出已授予的访问。它分为安装时授予的和之后授予的，并显示使用每一项的提供方。之后授予且没有任何提供方使用的权限，可以在那里撤销。

删除提供方，或在此浏览器中修改并保存其 S3 位置、区域、起始 URL 或连接方式时，扩展程序会归还其他提供方不再使用的来源。从另一个浏览器同步来的更改不会比较：此时会列出未使用的来源，可以撤销。

如果 Chrome 的权限对话框显示了你不认识的存储桶主机，请拒绝。

### API 权限

| 权限                                  | 用途                                                                                                                                                                                                           |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                             | 保存设置和状态                                                                                                                                                                                                 |
| `tabs`                                | 查找控制台标签页，并在新标签页中打开会话；查找已打开的 IAM Identity Center 门户（`*.portal.*.app.aws`），并在设置页面、工具栏图标和弹出窗口中提示添加。Chrome 将其显示为“读取您的浏览记录”                     |
| `tabGroups`                           | 按账户为控制台标签页分组，仅在该设置开启时（默认开启）                                                                                                                                                         |
| `scripting`                           | 向已打开的控制台标签页注入内容脚本，仅限于上述主机                                                                                                                                                             |
| `alarms`                              | 检查会话到期                                                                                                                                                                                                   |
| `offscreen`                           | 在沙盒中运行脚本                                                                                                                                                                                               |
| `declarativeNetRequestWithHostAccess` | 将 OIDC 登录的返回地址（`127.0.0.1`）重定向到扩展程序页面。另外，会在 AWS 的会话选择页面和账户登录页面的地址上添加参数（`login_hint`），以便即使只有一个会话也显示选择页面，并保留链接中的账户；可在设置中关闭 |

## 它不保存什么、不做什么、无法防范什么

- **不保存长期密钥，也不保存角色凭证。** 门户会话方式完全不持有令牌。OIDC 方式最多保存一个约 1 小时有效的访问令牌，只在会话内存中，从不写入磁盘。
- **不读取 Cookie 或令牌。** 切换角色、读取控制台会话列表和登录，都使用浏览器自己的 AWS Cookie；附带 Cookie 的是浏览器，扩展程序从不读取。
- **没有远程代码。** 它运行的每一个脚本，要么是随扩展程序打包的，要么是你自己写的，要么是你运行的 AI 代理提出并由你采用的，要么是你的组织提供并在你采用后才运行的。脚本在 `connect-src` 为 `'none'` 的沙盒页面中运行。
- **没有遥测。** 不向作者、统计分析或广告发送任何内容。
- **设置保存在本设备上**（`chrome.storage.local`），除非你开启同步。登录状态、会话、诊断信息和组织记录从不同步。
- **AI 功能只发送你选择的内容。** **复制消息** 只是把文本放到剪贴板，由你粘贴。**请求 AI 代理** 会在 `127.0.0.1` 上运行一个桥接，只接受匹配的 `Host` 头，以及页面在桥接证明持有第二个密钥之后才发送的密钥。发送到 AI 的内容由 **包含实际输入值** 决定：关闭时只发送种类和数量，开启时还包括实际值。**允许 AI 采用** 默认关闭，连接结束后即关闭；它从不添加或删除提供方，也不更改提供方的读取来源。复制的请求会告诉代理[网站](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md)上的步骤，以及桥接程序的 SHA-256；该程序的源代码是 `src/application/script-agent-bridge.ts` 中的 `AGENT_BRIDGE_SOURCE`。步骤要求代理不要运行不匹配的程序。步骤文本本身不会被校验，扩展也不会为此连接该网站。桥接的密钥按设计保存在复制的请求和已保存的 `arw-connection.json` 中，桥接不会检查是哪个程序持有它们，所以请像对待密码一样对待这两者。浏览器策略键 `organizationDocument` 会不经审阅直接应用组织文档。

无法防范的情况：

- 被劫持的运行中的浏览器或扩展程序，或以你的用户身份运行的恶意软件，可以在浏览器会话内行动，并使用此扩展程序管理的会话。
- 主机权限无法阻止被劫持的扩展程序向外发送数据。扩展程序页面可以在 CSP 的 `connect-src` 范围内，访问任何响应 CORS 的 `*.amazonaws.com` 主机，而打开标签页不受 CSP 约束。主机权限的价值在于，你可以看到授予了什么并缩小范围。
- 关闭 **包含实际输入值** 会减少发送给 AI 的内容，但无法阻止 AI 有意把值编码进它返回的内容中，例如编写一个把值转换为配置文件数量的脚本。

## 隐私

本节是 Session Workspace for AWS 的隐私政策。

扩展程序没有自己的服务器。它不为作者收集任何内容，也不向统计分析或广告发送任何内容。没有远程代码（见上文）。

- **AWS 登录状态。** 它使用浏览器的 AWS 控制台和访问门户会话来切换角色、列出会话和登录。它不读取 Cookie。
- **AWS 控制台页面和标签页。** 内容脚本读取 AWS 控制台和登录页面上显示的账户、角色和会话列表。`tabs` 权限用于查找控制台标签页并在其中打开会话。设置页面、工具栏图标和弹出窗口也会读取已打开标签页的地址，仅用于提示添加尚未配置的 IAM Identity Center 门户（`https://ssoins-….portal.<区域>.app.aws`），不会发送到任何地方。选择不添加的门户记录在本设备上，不会同步。可以在设置中关闭此检测（`detect_open_portals`）。
- **你的配置。** 配置文件、提供方、脚本、标签和设置由 Chrome 保存在此设备上。如果在设置页面开启同步，手动配置和脚本会保存到 Chrome 同步中，它属于你的 Google 账户。写在手动配置中的设置、标签规则和提供方会随之同步；本地服务提供方从不同步。
- **组织设置。** 只有在你批准读取位置之后，才会用一个权限集的凭证，从一个 S3 存储桶读取一个文件（设置链接未另行指定时为 `organization.json`），并保存在此设备上。检查设置链接时，会在你按下检查按钮后用每个匹配的权限集读取同一文件，不保存任何内容。
- **数据发送到哪里。** 只发送到 AWS（[网络访问与权限](#网络访问与权限)中列出的主机）、你配置的 S3 存储桶或本地服务，以及本机的 `127.0.0.1`。
- **AI 功能。** 只有在你自己粘贴复制的消息，或用你选择的代理运行 **请求 AI 代理** 时，数据才会到达 AI 服务。

对从 Chrome API 收到的信息的使用和传输，遵守 [Chrome 应用商店用户数据政策](https://developer.chrome.com/docs/webstore/program-policies/)，包括有限使用的要求。不出售数据，不用于广告或信用评估，也不由人工阅读。

隐私方面的问题请发到 [GitHub Issues](https://github.com/yacchi/session-workspace/issues)。要删除数据，请卸载扩展程序。你选择同步的数据，也可以在 Google 账户中清除 Chrome 同步数据来删除。

## 安全

所做的事，都是可以核实的事实：

- **CodeQL**（扩展查询集）扫描每一次推送到 `main` 的代码。结果见仓库的代码扫描警报。
- **Dependabot** 警报和安全更新已开启，Dependabot 也负责更新 GitHub Actions。
- **零运行时依赖。** `package.json` 中只有开发依赖；扩展程序打包的是自己的代码。
- 已开启**密钥扫描**和推送保护。
- **可复现的构建。** 同一个提交构建出同样的文件。发布到 Chrome 应用商店的每个版本都有标签 `v<版本>`，以及附有 zip、SHA-256 清单和构建来源证明的 GitHub 发布。见[验证发布](#验证发布)。
- **OpenSSF Scorecard** 每周以及每次推送到 `main` 时运行；顶部的徽章链接到结果。
- **最小权限。** 工作流按作业授予权限，默认只读，GitHub Actions 在 `.github/workflows/actions.lock` 中固定到提交 SHA，扩展程序自身的权限列在上文。
- **没有自己的服务器，也没有长期密钥。** 扩展程序没有后端，发布工作流不使用保存的密钥（用 GitHub 的短期令牌登录）。

请通过 [GitHub 的私密漏洞报告](https://github.com/yacchi/session-workspace/security/advisories/new)私下报告漏洞，不要在 Issue 中报告。另见 [SECURITY.md](./SECURITY.md)。

## 验证发布

发布到 Chrome 应用商店的每个版本，在本仓库中都有标签 `v<版本>`（例如 `v0.2.1`），以及一个 [GitHub 发布](https://github.com/yacchi/session-workspace/releases)，其中是 `release` 工作流从该标签构建的产物：

- `session-workspace-<版本>.zip`：构建好的扩展程序，以固定的顺序和固定的时间戳打包。
- `session-workspace-<version>.zip.intoto.jsonl`：zip 的构建来源证明。
- `SHA256SUMS`：zip 的哈希。
- `FILES.sha256`：zip 中每个文件的哈希，每个文件一行 `<sha256>  <路径>`，已排序，路径相对于扩展程序根目录。
- `coverage-summary.txt`：该构建的测试覆盖率摘要。
- `FILES.normalized.sha256`：对于 JSON 和 PNG 文件，是与编码方式无关的内容哈希（见下文）。

发布只能证明构建的来源：这个仓库、这个标签、由这个工作流构建。它不能证明代码是安全的；这需要你去阅读代码。

**检查构建来源。** 用 [GitHub CLI](https://cli.github.com/)，在下载了 zip 的文件夹中运行：

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

如果要使用发布中的证明文件，而不是从 GitHub 获取：

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<version>.zip.intoto.jsonl
```

**自己重新构建。** 构建是可复现的：同一个提交会得到同样的文件。

```sh
git clone https://github.com/yacchi/session-workspace.git
cd session-workspace
git checkout v<version>
pnpm install --frozen-lockfile
pnpm build
node scripts/file-hashes.mjs dist | diff - FILES.sha256
```

要为旧标签创建发布，请从 `main` 手动运行 `release` 工作流并输入标签。在发布工作流出现之前创建的标签不包含 `scripts/file-hashes.mjs`；请用较新的检出版本中的脚本，对该标签的 `dist/` 运行。

**比较已安装的扩展程序。** Chrome 把已安装的文件保存在 `<profile>/Extensions/<扩展程序 ID>/<版本>_0/`，其中 `<profile>` 是 Chrome 用户数据目录中的 `Default` 之类的文件夹：

| 操作系统 | 用户数据目录                                  |
| -------- | --------------------------------------------- |
| macOS    | `~/Library/Application Support/Google/Chrome` |
| Windows  | `%LOCALAPPDATA%\Google\Chrome\User Data`      |
| Linux    | `~/.config/google-chrome`                     |

扩展程序 ID 是 Chrome 应用商店地址的最后一部分，`chrome://extensions` 中也会显示。把发布中的 `FILES.sha256` 和 `FILES.normalized.sha256` 下载到同一个文件夹，然后用 Node.js 运行：

```sh
node scripts/verify-installed.mjs <extension-dir> FILES.sha256
```

脚本会计算 `<extension-dir>` 中除 Chrome 添加的 `_metadata/` 之外所有文件的哈希，并报告 `MISMATCH`、`MISSING` 和 `EXTRA` 的文件。只有一个都没有时才以退出码 0 结束。Chrome 应用商店在发布时会重新编码部分文件：JSON 文件被重新格式化，PNG 文件被重新压缩，`manifest.json` 增加了 `key` 和 `update_url`。脚本使用 `FILES.sha256` 旁边的 `FILES.normalized.sha256`，在内容相同时把这些接受为 `EQUIVALENT`，不接受其他任何变更。没有该文件时，这些文件会显示为 `MISMATCH`。

## 参与贡献

- **欢迎提交 Issue。** 错误报告、问题和想法，请发到 [GitHub Issues](https://github.com/yacchi/session-workspace/issues)。
- **不接受拉取请求（PR）。** 只有维护者和 Dependabot 可以创建，由仓库设置强制执行。这是为了不让外部代码进入一个处理 AWS 登录的扩展程序。
- 由 Issue 引发的修复由维护者编写，并用 `Co-authored-by` 记录报告者。
- 请私下报告漏洞，不要在 Issue 中报告（见[安全](#安全)）。

另见 [CONTRIBUTING.md](./CONTRIBUTING.md)（英文）。

## 从源码构建

```sh
pnpm install --frozen-lockfile
pnpm build
```

然后在 `chrome://extensions`（开启开发者模式）中，用 **加载已解压的扩展程序** 加载 `dist/`。`pnpm check` 会运行格式检查、lint、类型检查、测试和构建，`pnpm test:coverage` 会输出覆盖率摘要。

## 许可证

[MIT](./LICENSE)

## 商标

这是一个独立项目。它与 Amazon Web Services, Inc. 及其关联公司没有隶属关系，也未获得其赞助或认可。Amazon Web Services、AWS 以及 AWS 服务的名称是 Amazon.com, Inc. 或其关联公司的商标。
