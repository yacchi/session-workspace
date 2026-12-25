# Provider

Provider 是 配置文件 的来源。在设置页面的 **Provider** 下添加。每个已启用的 Provider 都会与配置文件合并，再经过[脚本](https://yacchi.github.io/session-workspace/zh-CN/customize.html)处理，生成生效的配置。

| 种类 | 读取内容 | 登录 |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/zh-CN/providers.html#identity-center) | 分配给你的账号和角色、一个 S3 对象，或两者都读 | 借用 access portal 会话，或使用 OIDC |
| [本地服务](https://yacchi.github.io/session-workspace/zh-CN/providers.html#native-local-service) | 127.0.0.1 上的一个端点 | 无 |
| [AWS 项目（Builder ID）](https://yacchi.github.io/session-workspace/zh-CN/providers.html#aws-projects-builder-id) | 此浏览器已登录的项目 | 不用令牌 |

## Provider 列表

**Provider** 页面的列表上方有 **全部刷新** 和 **添加 Provider**。列表下方的 **Provider 设置** 有两项设置：

- **检测已打开的 IAM Identity Center 门户**（`detect_open_portals`）：当标签页中打开了尚未设置的 IAM Identity Center 门户时，工具栏图标上的徽标和弹出窗口中的一行会提示将其添加为 Provider。点击 **添加** 会确认 sso-session 的名称，然后一步完成保存和连接。点击 **不添加** 会关闭该门户的提示。
- **重新获取列表前的时间（分钟）**（`provider_cache_max_age_minutes`）：参见[何时重新获取 Provider](https://yacchi.github.io/session-workspace/zh-CN/settings.html#cache)。

Provider 列表

S3 对象或本地服务里该放什么，见[在 S3 或本地服务中放什么](https://yacchi.github.io/session-workspace/zh-CN/providers.html#what-to-publish)。

只有当你保存或连接需要某个主机的 Provider 时，扩展程序才会向 Chrome 申请该主机的权限。各主机及其用途见 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions)。

## IAM Identity Center {#identity-center}

### 设置

添加 IAM Identity Center Provider

在 **类型** 中选择 **IAM Identity Center**，然后填写：

- **名称**：列表中显示的名称。重命名 Provider 不会影响它的授权和已获取的数据。
- **sso-session**：从配置文件的 `[sso-session …]` 小节中选择。start URL（`sso_start_url`）和区域（`sso_region`）取自它。要修改这些值，请改配置文件。
- **连接方式**：**门户会话（默认）** 或 **OIDC**。见下文。
- **数据源**：**Identity Center API（账号和角色列表）**、**S3 对象**，或两者都选。两者都选时，脚本会从该 Provider 收到两个来源。
- **S3 URI (s3://bucket/key)**：仅在选择 **S3 对象** 时使用。`s3://<bucket>/<key>` 或 `https://<bucket>.s3.<region>.amazonaws.com/<key>`。
- **存储桶区域**：仅在选择 **S3 对象** 时使用。区域填错时，扩展程序会告知存储桶所在的区域，并且不保存。
- **账户 ID** 和 **权限集**：仅在使用 **S3 对象** 时指定。读取对象的角色所在的账户和权限集。权限集可以使用模式（见[权限集模式](https://yacchi.github.io/session-workspace/zh-CN/providers.html#permission-set-patterns)）。

在 Provider 的详情中，start URL 是指向 AWS access portal 的链接。

### S3 URL {#s3-url}

**S3 URL** 的格式为 `s3://<存储桶>/<键>` 或 `https://<存储桶>.s3.<区域>.amazonaws.com/<键>`。保存时，Chrome 只会请求访问该存储桶主机的权限。区域默认取 sso-session 的 `sso_region`；URL 中包含区域时使用该区域。

键中可以写变量，会被替换为已登录用户的值。每次获取时都会替换。

| 变量 | 替换为 |
| --- | --- |
| `{sso_user_name}` | IAM Identity Center 的用户名 |
| `{sso_email}` | 用户的电子邮件地址 |
| `{sso_attr:<键>}` | IAM Identity Center 中用户属性的值 |

示例：`users/{sso_user_name}/roles.ini`。不能使用其他变量。值为空，或包含 `/`、`{`、`}`、`*`、`?` 时，不会获取该对象。

### 权限集模式 {#permission-set-patterns}

S3 对象使用所指定账户中某个权限集的角色来读取（sso-session 中的 `sws_s3_account_id` 和 `sws_s3_role_name`）。权限集用模式书写。

- `*` 匹配任意字符。
- 用逗号分隔，最多可以写 8 个。
- 从左到右依次检查，使用第一个恰好匹配分配给你的一个权限集的模式。没有匹配项的模式会被跳过。
- 遇到匹配多个权限集的模式时，因为有歧义，不会获取 S3 对象。请缩小模式范围。
- 没有任何模式匹配时同样不会获取。界面会列出分配给你的权限集。

### 为每个权限集分别设置 S3 URL {#s3-url-per-permission-set}

要让个人的权限集和组的权限集读取不同的对象，请在 Provider 的编辑界面打开 **为每个权限集分别设置 S3 URL**，并为每个权限集填写一行。在配置文件中，按照 `sws_s3_role_name` 中模式的顺序，在 `sws_s3_url` 中用逗号分隔写入 URL。

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- 只读取与所用模式配对的 URL。如果无法读取，获取就会失败，不会尝试其他 URL。
- URL 只写一个，或与模式数量相同。所有 URL 必须使用相同的存储桶和区域。
- 此设置只选择读取哪个文件，并不限制访问。请用权限集策略或存储桶策略限制谁可以读取。
- 使用多个 URL 之前，请将所有浏览器中的扩展更新到 0.4.1 或更高版本。旧版本无法读取这样的 Provider；如果 `organization.json` 中包含它，旧版本会拒绝整个文件。

### 配置文件中的键 {#ini-keys}

在手动配置的 `[sso-session …]` 节中，用以下键描述 Provider。粘贴包含其中任意一个键的节后，它会显示在 **Provider** 列表中，等待连接。

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| 键 | 含义 |
| --- | --- |
| `sws_sources` | 要读取的内容：`identity-center`、`s3`，或用逗号分隔的两者。省略时，有 S3 URL 则读取两者，否则只读取 `identity-center` |
| `sws_s3_url` | S3 URL，也可以为每个权限集模式各写一个 |
| `sws_s3_region` | 存储桶的区域。仅当与 `sso_region` 不同且 URL 中不包含区域时才需要 |
| `sws_s3_account_id` | 读取该对象的角色所在的账户 |
| `sws_s3_role_name` | 权限集模式，用逗号分隔 |
| `sws_tags` | 添加到此 Provider 所有配置文件的标签 |

### 门户会话（默认） {#portal-session}

扩展程序使用浏览器中已有的 AWS access portal 会话，不注册 OIDC 客户端，也不保存令牌或凭证。角色凭证每次使用时都重新获取。

- start URL 必须是 app.aws 形式：`https://ssoins-….portal.<region>.app.aws`。可以在 `~/.aws/config` 的 `sso_start_url` 或 IAM Identity Center 控制台中找到。如果 start URL 是 `awsapps.com`，请使用 OIDC。
- **Connect** 会一次性请求 portal 主机的权限。
- 你发起的操作（连接、点击某个角色或 **Fetch**）发现没有 portal 会话时，会在一个小窗口中打开 access portal。登录后窗口自动关闭，操作继续。
- 定时刷新不会打开该窗口。
- 设置页面会显示 portal 会话的剩余时间；会话快要过期时，弹出窗口中也会显示。
- 如果 portal 自身的 API 不再按预期响应，设置页面会提供临时切换到 OIDC 的选项。无论切换到哪一方，都由你决定。

使用外部 SAML 身份提供商时，app.aws portal 会向 IdP 发送 ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`。如果 IdP 的 SAML 应用中只有 `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`，那么在 IdP 完成认证之后，AWS 会拒绝此次登录。请在 IdP 一侧添加该 ACS URL，或者使用 `awsapps.com` start URL 并配合 OIDC。

### OIDC {#oidc}

1. 在设置页面点击 **Connect**。首次使用时，Chrome 会请求 S3 和 IAM Identity Center 的主机权限，以及用于接收登录重定向的 `http://127.0.0.1/*`。请允许。
2. AWS 登录页会在一个小窗口中打开。登录并允许访问，或关闭窗口以取消。
3. 设置页面会显示结果。点击 **Fetch**。

扩展程序只保留客户端注册信息和一个有效期约一小时的访问令牌，两者都只放在会话内存中，从不保留刷新令牌。令牌过期后，你发起的下一次操作会打开批准窗口。如果 IAM Identity Center 或 IdP 的登录仍然有效，窗口会自动关闭，操作继续。定时刷新不会打开此窗口。

### 故障排除

设置页面的 **诊断日志** 会显示每个请求的端点、状态和耗时，以及获取到的配置被拒绝的原因。想在扩展程序之外测试整条链路，请用[源代码](https://github.com/yacchi/session-workspace)中的 `scripts/probe-identity-center.ts`。

## 本地服务 {#native-local-service}

添加原生本地服务 Provider

适用于配置由你自己的工具（例如 `aws sso login` 加一个小型本地服务）管理的情况。

1. 在 **类型** 中选择 **本地服务**，并输入其 URL。
2. 点击 **保存并连接**，再点击 **Connect**（Chrome 会请求 `http://127.0.0.1/*`），然后点击 **Fetch**。

端点必须满足：

- 严格为 `http://127.0.0.1:<port>/<path>`，仅支持 `GET`，不允许重定向
- 返回带配置的 `200`，或在没有变化时返回 `304`
- UTF-8 编码，Content-Type 为 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini` 或 `application/json`
- 可另带版本头 `x-arw-revision: <token>`

它可以返回现成的 INI，也可以返回任何能由你的脚本转换为 配置文件 的数据。

## 在 S3 或本地服务中放什么 {#what-to-publish}

### 与 `~/.aws/config` 相同的 INI

最简单的做法是发布一份 AWS 共享配置文件（`~/.aws/config`）格式的 INI，也就是可以粘贴到配置文件中的同一种格式。无需脚本。

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

配置文件 的 `source_profile` 可以指向其他来源（例如配置文件）中定义的 配置文件：所有来源会一起经过脚本处理。

- UTF-8，最大 4 MiB。
- S3 接受 Content-Type 为 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini`、`application/json` 或 `application/octet-stream` / `binary/octet-stream`（不指定类型上传时 S3 设置的值）的对象。例如：`aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`。
- 本地服务必须以 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini` 或 `application/json` 响应，不接受 `application/octet-stream`。

### 其他格式，由你的脚本读取

扩展程序无法按 INI 读取的内容，会交给你的[脚本](https://yacchi.github.io/session-workspace/zh-CN/customize.html#the-script)：声明 `parseSource(source)`，并返回 配置文件。`source.text` 是内容，`source.kind` 和 `source.identity` 说明来源（`s3` 带 bucket 和 key，或 `loopback` 带端点）。

对于这样的 JSON：

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

在脚本中加入：

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

不是你要处理的内容就返回 `null`。保存前可点击 **试运行（不保存）** 查看结果。

### 最小的本地服务

任何在 127.0.0.1 上通过 HTTP 提供该文件的程序都可以。例如用 Python：

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

然后把 `http://127.0.0.1:8080/config.txt` 作为 URL。文件请以 `.txt` 命名：Python 会以 `text/plain` 提供 `.txt`，而 `.ini` 是 `application/octet-stream`，本地服务不能使用。

## AWS 项目（Builder ID） {#aws-projects-builder-id}

添加 AWS 项目 Provider

把你用 Builder ID 登录的项目转换为 配置文件，无需编写 INI。

1. 在 **类型** 中选择 **AWS 项目（Builder ID）**。
2. 点击 **保存并连接**。项目会马上获取一次。

- 它不持有令牌，而是借助浏览器的 AWS 登录状态读取 `https://signin.aws.amazon.com/sessions/v1/connected-accounts`。
- 每个项目会成为一个 配置文件，带有 `aws_account_id`、`role_name`、`aws_account_name` 和 `sws_source = projects`。其他 配置文件 可以用 `source_profile` 链接到其中某一个。
- 未登录时，Provider 会显示指向 `https://settings.aws.com/projects` 的 **登录** 链接，弹出窗口的状态行会提示你已退出登录。最近一次获取到的项目 会保留，直到下一次获取成功。
