# 从 AWS Extend Switch Roles 迁移

Session Workspace 可以原样读取你现有的 AWS Extend Switch Roles（AESR）配置。AESR 配置与 AWS 共享配置文件（`~/.aws/config`）使用相同的 INI 格式，后者 Session Workspace 也能读取。

1. 在 AESR 的选项中，复制你的整份配置。
2. [安装 Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)，并打开它的设置页面。
3. 打开 **配置文件**，粘贴配置，然后点击 **启用配置**。
4. 打开 **生效配置**，确认所有 配置文件 都在，并且可以打开。

AESR 的标准键保持原有含义：`aws_account_id`、`role_name`、`role_arn`、`source_profile`、`target_role_name`、`color`、`region`、`image` 和 `role_name_display`。

## 不同之处

- 每个 配置文件 通过 AWS 多会话登录作为独立的 Console 会话打开，因此多个账号可以并排保持打开。开启 **按账号为 Console 标签页分组** 后，每个账号的标签页会放在各自的标签页分组中。 生产环境和开发环境并排打开，通过标签页分组和页头颜色区分
- 同一账号中的其他角色，可以与当前会话并排打开，也可以替换当前会话打开；弹出窗口会询问你选择哪一种。 将同一账号中的其他角色与当前会话并排打开
- 会话过期后，页面上会显示 **恢复此角色** 按钮，点击即可回到同一页面。 通过按钮恢复已过期的页面
- 除了粘贴的 INI，配置文件 还可以来自 [IAM Identity Center、S3、本地服务或 AWS 项目](https://yacchi.github.io/session-workspace/zh-CN/providers.html)。
- 标签和脚本可以调整弹出窗口。见[自定义列表](https://yacchi.github.io/session-workspace/zh-CN/customize.html)。
- 同步默认关闭：除非你在 **配置同步** 下开启 Chrome 同步，否则设置只保留在本设备上。

试用期间，两个扩展程序可以同时安装。
