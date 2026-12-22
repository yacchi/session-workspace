# 核对已安装的版本

## 为什么要核对

这个扩展程序与您的 AWS 登录运行在同一个浏览器里。无论是您自己、所在组织的安全团队，还是请来审阅代码的 AI，审计时都需要确认所读的代码就是 Chrome 运行的代码。发布到 Chrome 应用商店的每个版本，在[源代码仓库](https://github.com/yacchi/session-workspace)中都有标签 `v<版本>`，并在[发布页](https://github.com/yacchi/session-workspace/releases)提供由该标签构建出的文件，可以用来与已安装的文件比对。

## 能证明什么，不能证明什么

如果一致，说明：

- 标签指向源代码中的唯一一个提交；
- 该仓库的 GitHub Actions 工作流用这个提交构建了发布页的 zip，并留下了带签名的声明（构建来源）；
- Chrome 安装的文件内容与该构建相同。

这并不说明：

- 代码是安全的。安全与否要靠阅读代码或审计来判断。所用的库以及工作流使用的 Actions 也属于审计范围；Actions 已在 `.github/workflows/actions.lock` 中固定版本。
- 构建工具、GitHub 或 Chrome 应用商店没有被入侵。核对只能说明各部分彼此一致。
- 之后的版本也相同。请对您安装的每个版本分别核对。

## 步骤

### 1. 找到已安装的文件夹

打开 `chrome://extensions`，开启**开发者模式**，在扩展程序的**详情**中查看 ID（`ebjgfmbkkbcpofhpjhhonahibpplednf`）和版本。Chrome 把安装的文件放在配置文件（只用一个时是 `Default`）下以版本命名的文件夹中：

| 系统 | 文件夹 |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<版本>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<版本>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<版本>_0/` |

其中的 `_metadata` 文件夹属于 Chrome 自身，不参与比对。

### 2. 下载清单

在[发布页](https://github.com/yacchi/session-workspace/releases)打开您所用版本（`v<版本>`）的发布，把 `FILES.sha256` 和 `FILES.normalized.sha256` 下载到同一个文件夹。`FILES.sha256` 为构建中的每个文件写一行：其 SHA-256 和路径。`session-workspace-<版本>.zip` 是构建本身；如果要确认来源，也请下载。

### 3. 比对文件

安装 [Node.js](https://nodejs.org/) 后，下载读取清单的两个小脚本（它们在源代码仓库中，可以先阅读），并在存放 `FILES.sha256` 的文件夹中运行：

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <扩展程序文件夹> FILES.sha256
```

脚本会逐个列出 `EQUIVALENT`、`MISMATCH`、`MISSING`、`EXTRA` 的文件并给出数量，只有在没有不一致、缺失或多余的文件时，才以 `OK` 结束并返回退出码 0。Chrome 应用商店在发布时会重新编码少数文件：JSON 会被重新排版，PNG 图标会被重新压缩，`manifest.json` 会增加 `key` 和 `update_url`。内容相同时，脚本把它们视为 `EQUIVALENT`，其他差异一概不接受。

没有 Node.js 时，在 macOS 或 Linux 上可以用 `shasum` 核对同一份清单。商店重新编码过的文件会显示 `FAILED`，其余文件都必须是 `OK`。清单之外的文件不会被报告。

```sh
cd <扩展程序文件夹>
shasum -a 256 -c /path/to/FILES.sha256
```

商店会重新编码的是 JSON 文件（`manifest.json` 和 `_locales/*/messages.json`）以及 `icons/` 中的 PNG 文件。

### 4. 确认构建的来源

用 [GitHub CLI](https://cli.github.com/) 把 zip 与它的来源声明核对：

```sh
gh attestation verify session-workspace-<版本>.zip -R yacchi/session-workspace
```

这能确认该 zip 由 `yacchi/session-workspace` 的 `release` 工作流构建。该声明只涵盖 zip。要把它与您比对过的清单联系起来，请把 zip 解压到空文件夹，运行 `node verify-installed.mjs <该文件夹> FILES.sha256`，结果必须以 `OK` 结束。

发布中还以文件 `session-workspace-<版本>.zip.intoto.jsonl` 提供了来源声明。如果想用这个文件验证，而不是从 GitHub 获取声明，请把它下载到 zip 所在的文件夹，然后运行：

```sh
gh attestation verify session-workspace-<版本>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<版本>.zip.intoto.jsonl
```

### 5. 或者自己构建

构建是可复现的：同一个提交会得到相同的文件。[README](https://github.com/yacchi/session-workspace#verifying-a-release) 列出了构建某个标签并将 `dist/` 与 `FILES.sha256` 比对的命令。
