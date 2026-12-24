# 故障排除与常见问题

问题请在故障排除中查找，疑问请在常见问题中查找。每一项先写明可以先尝试什么，并链接到包含详细说明的页面。

## 故障排除 {#troubleshooting}

### 弹出窗口或设置页面一直在加载 {#stays-on-loading}

扩展程序的后台进程已停止响应。请关闭扩展程序，然后重新开启。您的设置会保留。

**从 0.3.4 版本开始，** 出现这种情况时，弹出窗口和设置页面会显示**重新启动扩展程序**按钮。请先点击该按钮，然后重新打开页面。如果没有按钮，或点击后仍未恢复，请按以下步骤操作。

1. 打开 `chrome://extensions`。
2. 关闭 **Session Workspace for AWS**，然后重新开启。
3. 重新打开弹出窗口或设置页面。从 0.3.2 版本开始，出现这种情况时页面会直接提示（“扩展程序的后台进程没有响应”）。

请不要删除扩展程序，删除会清除您的设置。您可能还需要重新登录 AWS。如果页面仍然无法加载，请重启 Chrome。还是不行时，请按照[如何报告问题](https://yacchi.github.io/session-workspace/zh-CN/help.html#report-problem)告诉我们。

### 角色无法打开 {#role-does-not-open}

一个原因是 AWS 控制台中的多会话功能已关闭。此时弹出窗口会显示“此 AWS Console 未启用多会话。请启用后再切换角色。”

1. 在 AWS 控制台右上角打开账户菜单，并启用多会话支持。启用它不会让任何人退出登录。
2. 在弹出窗口中再次点击该角色。

如果出现其他提示，提示中会说明需要检查什么。“切换来源的会话未打开”表示需要打开切换来源会话的标签页。“AWS 回复称，发起切换的会话无法担任此角色”表示该配置文件的 `source_profile` 没有担任此角色的权限。请参阅[入门指南](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html#multi-session)。

### 会话已过期 {#session-expired}

会话过期后，页面上会出现 **恢复此角色** 按钮。扩展程序不会自行续期会话。

1. 点击过期页面上的 **恢复此角色**，或在弹出窗口中点击该配置文件。
2. 如果弹出 IAM Identity Center 登录窗口，请在其中确认。确认后角色会恢复。

如果没有出现该按钮，可能是此功能已关闭。请参阅 [AWS 控制台的更改](https://yacchi.github.io/session-workspace/zh-CN/settings.html#console)。

### 列表中缺少角色或角色已过时 {#roles-missing}

请按以下顺序检查。

1. **标签筛选。** 弹出窗口只显示所按标签的配置文件。再次按同一标签即可取消筛选。设为**仅搜索时列出**的标签，其配置文件会一直隐藏，直到您搜索或选择该标签。
2. **重新获取。** 在设置页面的 **Provider** 中点击 **全部刷新**，或在某个 Provider 上点击 **获取**。打开弹出窗口或设置页面时，如果距离上次获取已超过 [Provider 重新获取的时间](https://yacchi.github.io/session-workspace/zh-CN/settings.html#cache)，列表也会重新获取。
3. **Provider 错误。** 如果弹出窗口显示“获取设置失败”，或 Provider 的 **上次获取** 显示失败，请在设置页面打开 **诊断**，查看失败原因。

标签规则请参阅[自定义列表](https://yacchi.github.io/session-workspace/zh-CN/customize.html#tag-rules)。

### 从 IAM Identity Center 或 S3 获取失败 {#fetch-fails}

在设置页面打开 **诊断** 部分阅读。其中会显示每个请求，以及获取到的配置被拒绝的原因。

1. 使用 **门户会话** 时，起始 URL 必须是 `https://ssoins-….portal.<region>.app.aws` 格式。`awsapps.com` 起始 URL 需要使用 **OIDC**。
2. 读取 S3 对象时，**存储桶区域** 必须是该存储桶所在的区域。
3. 读取 S3 对象时，权限集模式从左到右依次尝试。使用第一个恰好匹配分配给您的一个权限集的模式。没有匹配项的模式会被跳过。如果某个模式匹配到多个权限集，或者没有任何模式匹配到权限集，则获取失败。

各项设置的详细说明请参阅 [Provider：IAM Identity Center](https://yacchi.github.io/session-workspace/zh-CN/providers.html#identity-center)。

### 设置不同步，或保存中止 {#settings-not-synced}

- **保存中止并提示更新扩展程序。** 其他设备使用更新版本的扩展程序写入了同步的设置。请在此设备上更新扩展程序，同步会随之继续。
- **部分项目未同步。** Chrome 同步有 96 KB 的上限，配置文件和脚本共用这一上限。在设置页面的 **同步用量** 中可以查看已用空间。放不下的项目只保留在此浏览器中。
- **完全没有同步。** 只有在 **配置同步** 中选择 **Chrome 同步** 时才会同步。请参阅[设置同步](https://yacchi.github.io/session-workspace/zh-CN/settings.html#sync)。

### 已达到打开会话的上限 {#session-limit}

AWS 允许同时打开的会话最多为 5 个，包括您登录时使用的那个。弹出窗口也会提示“AWS 最多允许同时打开 5 个会话”。

1. 在 AWS 控制台中退出其中一个会话。
2. 再次切换到该角色。

### 打开链接时显示会话选择页面 {#session-chooser}

如果 Console 链接没有说明属于哪个账户，AWS 会显示会话选择页面。但只有一个会话时，AWS 通常会跳过选择页面，直接用该会话打开，即使链接是给其他账户的。**此扩展程序在这种情况下也会显示选择页面**，以免您在错误的账户中操作。

- **使用列表中的会话：** 选择该会话，即可打开原来的页面。
- **使用其他角色：** 点击页面上的 **选择角色**，然后在弹出窗口中选择。

没有打开任何会话时，仍会照常显示 AWS 的登录页面。指明了账户的链接，如果该账户有一个会话，会直接打开。

要恢复 AWS 原来的行为，请在设置页面关闭 **即使只有一个会话，打开不带账户的链接时也显示会话选择页面**（[更改列表](https://yacchi.github.io/session-workspace/zh-CN/settings.html#console)）。

### 如何报告问题 {#report-problem}

1. 打开[报告问题](https://yacchi.github.io/session-workspace/zh-CN/report.html)，写下发生了什么。无需登录，也不需要 GitHub 账号。
2. 如果设置页面能打开，请进入 **诊断**，在 **分享此扩展程序的状态** 下点击 **复制**，然后粘贴到报告页面。
3. 点击 **发送**，并记下受理编号。如果还要在 [GitHub](https://github.com/yacchi/session-workspace/issues) 上提交公开的 Issue，请写上这个编号，不要附上报告。

您发送的内容不会公开。只有作者会收到，仅用于调查问题，并在 90 天后自动删除。报告中的配置文件、账户、角色、用户等名称已替换为 `profile-1` 这样的代称，不包含凭证或令牌。**0.3.2 及更早版本的报告包含真实名称。** 报告页面不会接受，请只发送问题描述，也不要粘贴到公开的 Issue 中。详情请参阅[隐私](https://yacchi.github.io/session-workspace/zh-CN/privacy.html#problem-reports)。

## 常见问题 {#faq}

### 与 AESR 有什么不同，能迁移过来吗？ {#aesr}

Session Workspace 会原样读取您的 AESR 配置，使用相同的键，因此可以直接粘贴。主要区别在于，每个角色都会通过 AWS 多会话登录，作为各自独立的 AWS 控制台会话打开。试用期间，两个扩展程序可以同时安装。请参阅[从 AESR 迁移](https://yacchi.github.io/session-workspace/zh-CN/aesr.html)。

### 可以直接使用我的 `~/.aws/config` 吗？ {#aws-config}

可以。将其粘贴到设置页面的 **配置文件** 中，然后点击 **启用配置**。连接 IAM Identity Center Provider 后，单点登录的配置文件即可打开。不要粘贴 `~/.aws/credentials`，因为本扩展程序不使用访问密钥。请参阅[入门指南](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html)。

### 可以在同一账户中打开多个角色吗？ {#same-account-roles}

可以。同一账户中的角色会在当前角色旁边打开，或替换当前角色。除非您在设置页面中选择了默认行为，否则弹出窗口会询问您要哪一种。请参阅[同一账户中的角色](https://yacchi.github.io/session-workspace/zh-CN/settings.html#same-account)。

### 会保存凭证吗？数据会发送到哪里？ {#data}

不会保存角色凭证或长期有效的密钥。OIDC 方式只会在会话内存中保存一个约一小时有效的访问令牌。配置文件和设置由 Chrome 保存在此设备上。如果在 **配置同步** 中选择 **Chrome 同步**，配置文件和脚本还会保存到您的 Google 账户中的 Chrome 同步。数据只会发送到 AWS、您配置的 S3 存储桶或本地服务，以及您电脑上的 `127.0.0.1`。只有在使用 **复制消息** 并自行粘贴，或用您选择的代理运行 **交给 AI 代理** 时，数据才会到达 AI 服务。请参阅[隐私](https://yacchi.github.io/session-workspace/zh-CN/privacy.html)。

### 需要哪些权限，为什么？ {#permissions}

权限以及各权限用于什么，列在 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) 中。只有在您保存或连接某个 Provider 时，扩展程序才会向 Chrome 请求访问该 Provider 的主机。

### 能在 Edge、Brave 或 Firefox 中使用吗？ {#browsers}

本扩展程序面向 Chrome 127 及更高版本发布。本网站并未说明它可在其他浏览器中使用，因此请使用 Chrome。

### 会自动续期会话吗？ {#renew}

不会。自动续期已在 0.3.0 版本中移除。扩展程序绝不会打开您没有请求的新 AWS 会话。会话过期后，请点击 **恢复此角色**。请参阅 [AWS 控制台的更改](https://yacchi.github.io/session-workspace/zh-CN/settings.html#console)。

### 可以与团队共享设置吗？ {#team}

可以，有两种方式。团队成员可以通过 IAM Identity Center Provider 读取 S3 中的一个 INI 文件，请参阅[在 S3 或本地服务中放置的内容](https://yacchi.github.io/session-workspace/zh-CN/providers.html#what-to-publish)。管理员也可以发布组织配置，其中部分设置会被固定，成员无法更改。请参阅[管理员指南](https://yacchi.github.io/session-workspace/zh-CN/admin.html)。

### 是否免费？源代码是否公开？ {#free}

是免费的，源代码以 MIT 许可证公开。源代码位于 [GitHub](https://github.com/yacchi/session-workspace)。

### 如何迁移到另一台电脑，或备份设置？ {#backup}

在设置页面的 **配置同步** 中选择 **Chrome 同步**。这样配置文件和脚本就会同步到您的其他设备。如果不使用同步，请将 **配置文件** 和 **脚本** 中的文本复制到您自己保存的文件中。请参阅[设置同步](https://yacchi.github.io/session-workspace/zh-CN/settings.html#sync)。

### 按情况推荐的设置 {#recommended-setup}

在表格中找到您的情况，链接会指向包含具体步骤的页面。

| 情况 | 使用什么 | 详情 |
| --- | --- | --- |
| 正从 AESR 迁移 | 原样粘贴您的 AESR 配置 | [从 AESR 迁移](https://yacchi.github.io/session-workspace/zh-CN/aesr.html) |
| 有 `~/.aws/config` | 粘贴到 **配置文件** 中 | [入门指南](https://yacchi.github.io/session-workspace/zh-CN/getting-started.html) |
| 公司使用 IAM Identity Center | 一个 IAM Identity Center Provider | [Provider：IAM Identity Center](https://yacchi.github.io/session-workspace/zh-CN/providers.html#identity-center) |
| 团队从 S3 共享一份配置 | S3 中的一个 INI 文件，通过 IAM Identity Center Provider 读取 | [在 S3 或本地服务中放置的内容](https://yacchi.github.io/session-workspace/zh-CN/providers.html#what-to-publish) |
| 管理员向整个组织部署 | S3 中的 `organization.json`，通过设置代码、Chrome 策略或配置文件交付 | [管理员指南](https://yacchi.github.io/session-workspace/zh-CN/admin.html) |
| 您自己的工具生成配置文件 | `127.0.0.1` 上的原生本地服务 | [Provider](https://yacchi.github.io/session-workspace/zh-CN/providers.html#native-local-service) |
| 角色很多，想缩小范围 | 标签和脚本 | [自定义列表](https://yacchi.github.io/session-workspace/zh-CN/customize.html) |
