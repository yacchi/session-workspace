# 用 AI 代理进行配置

在设置页面，你可以用两种方式把配置分享给 AI：

- **复制消息** 会复制一条消息，内容包括类型定义、当前脚本和输入数据的结构。把它粘贴到 claude.ai 之类的聊天中，再自己把回答复制回来。
- **交给 AI 代理** 会复制一份给 Claude Code 之类编码代理的请求。请求只有几行：本站上步骤的位置、用于核对桥接程序的值，以及连接信息。代理会下载这个小型桥接程序，并用 Node.js 在你的机器上运行它。代理通过它读取你的配置、检查并预览草稿、发送改动，以及重新获取 Provider。

AI 发送的改动会显示在设置页面上，你采用之前不会生效。

## 会发送什么 {#what-is-sent}

**包含输入的实际值** 决定 AI 能收到什么：

- **关闭**：来源的种类和数量、配置文件和生效配置的结构、常见的键名、当前脚本的原文，以及除标签规则之外的设置（标签规则只发送数量）。不发送 配置文件 名称和各项值。
- **开启**：同时发送实际的值，包括账号 ID、角色名、start URL 和 配置文件 名称。

发送出去的内容都会传输到 AI 的服务。

## 让 AI 直接采用

默认关闭，并且只对当前连接有效，不会保存。开启期间，AI 可以自行采用它对配置文件、设置、脚本，以及已有 Provider 的名称、启用状态和用于获取的身份所做的改动。

AI 不会新增或删除 Provider，不会更改 Provider 的读取来源，也不会碰登录、同步或多会话。这些仍留在设置页面，由你自己修改。

## 本地桥接

- 它只监听 127.0.0.1，并拒绝任何其他 Host 头。
- 步骤要求代理将下载的程序与请求中的 SHA-256 进行比较，不一致就不运行。步骤文本本身不会被核对。无法打开 `github.io` 时，请使用 **复制消息**。
- 复制的请求和保存的 `arw-connection.json` 中包含一个密钥，任何持有它的对象都会被视为该代理。请像对待密码一样保管它们。
- 只有当桥接程序证明自己持有来自同一请求的第二个密钥之后，设置页面才会发送那个密钥。

## 用于编写配置的技能 {#skill}

如果要让代理在不连接设置页面的情况下编写配置文件（例如团队使用的 S3 配置），可以使用本站发布的技能。它包含步骤和检查要点，只在需要时读取本指南。

```sh
# 不安装，只使用一次（Claude Code）
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# 安装
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- 在 Claude Code 中安装后，用 `/session-workspace-config` 调用。Claude 不会自行加载它。
- `npx skills` 是第三方工具，会发送匿名使用数据。要停止发送，请设置 `DISABLE_TELEMETRY=1`。
- 不使用 `npx` 时，请将 [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) 保存为 `~/.claude/skills/session-workspace-config/SKILL.md`（Claude Code），或将其 URL 告诉代理。
