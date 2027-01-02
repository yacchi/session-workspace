# 管理员指南：组织设置

本页为机器翻译，以英文版为准。

组织可以给所有成员下发相同的初始配置：设置、标签规则、Provider 和脚本，其中一部分可以固定，成员无法更改。配置是放在某个 AWS 账户 S3 存储桶里的一个 JSON 文件 `organization.json`。只需要告诉成员它在哪里。

## 工作原理

1. **入口。** 四个值告诉扩展程序去哪里找：IAM Identity Center 的起始 URL、它的区域、拥有存储桶的账户，以及成员使用的权限集名称（用逗号分隔；`*` 匹配任意字符；最多 8 个）。可以通过[设置链接](https://yacchi.github.io/session-workspace/zh-CN/setup-link.html)、Chrome 托管策略或 AWS 配置文件中的几行来分发。
2. **存储桶。** 扩展程序从该账户的存储桶 `session-workspace-<账户 ID>-<区域>-an` 中读取 `organization.json`。它使用成员自己的权限集通过 IAM Identity Center 登录，并确认该账户拥有这个存储桶。
3. **文档。** `organization.json` 包含设置、标签规则、Provider 和脚本。每项设置要么是 `recommended`（成员可以更改），要么是 `fixed`（成员不能更改）。脚本是例外：在每位成员于脚本编辑器中采用之前，它不会运行。
4. **确认一次。** 第一次应用从存储桶读取的文档之前，会请成员确认一次。通过 Chrome 托管策略送达的文档无需确认。

## 生成这些值

[创建设置链接](https://yacchi.github.io/session-workspace/zh-CN/setup-link.html)页面接收这四个值，生成设置链接、托管策略 JSON、配置文件中的几行以及 `organization.json` 的骨架。所有计算都在您的浏览器中完成。

## 1. 创建存储桶

在账户区域命名空间中创建存储桶，这样名称就为您的账户保留。在 `us-east-1` 中省略 `--create-bucket-configuration`。保持“阻止公共访问”开启。

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

成员通过权限集读取该文件。只给权限集（或其内联策略）读取这份文档的权限：

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::session-workspace-210987654321-ap-northeast-1-an/organization.json"
        }
    ]
}
```

要使用已有的存储桶，请在创建[设置链接](https://yacchi.github.io/session-workspace/zh-CN/setup-link.html)时指定设置文件的 S3 URL，并为成员的权限集允许该对象的 `s3:GetObject`。浏览器策略和 AWS 配置文件只能使用默认存储桶。

## 2. 编写 organization.json

将文件以这个名称原样上传到存储桶的顶层。下面是一个小例子，包含一项 recommended 和一项 fixed 设置：

```json
{
    "version": 1,
    "settings": {
        "sameAccountEntry": {
            "strength": "recommended",
            "value": "ask"
        },
        "providerCacheMaxAgeMinutes": {
            "strength": "fixed",
            "value": 30
        }
    }
}
```

应用组织设置时，组织的 Provider 会在同一次操作中连接。Provider 的 `awsDeployment` 中可以省略 `method`，省略时为 `portal-session`。只有使用 OIDC 的 Provider 才写 `"method": "oidc"`。下面是 `organization.json` 中 `providers` 的一个元素：

```json
{
    "id": "org-data",
    "strength": "fixed",
    "kind": "s3",
    "name": "Organization",
    "sources": ["s3"],
    "region": "ap-northeast-1",
    "bucket": "session-workspace-210987654321-ap-northeast-1-an",
    "key": "profiles.ini",
    "awsDeployment": {
        "kind": "identity-center",
        "startUrl": "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        "oidcRegion": "ap-northeast-1"
    },
    "fetchIdentity": null
}
```

Provider、标签规则和脚本写在同一个文件里，详见 [Provider](https://yacchi.github.io/session-workspace/zh-CN/providers.html)和[整理列表](https://yacchi.github.io/session-workspace/zh-CN/customize.html)页面。不要写 `policy` 键：它是保留的，如果其中有扩展程序不认识的键，扩展程序会请成员更新。

## 3. 把入口交给成员

任选其一，它们都指向同一个地方。

### 设置链接

发送在[创建设置链接](https://yacchi.github.io/session-workspace/zh-CN/setup-link.html)页面生成的链接。成员打开后批准即可。无法打开链接时，可在扩展程序的**选项 → 组织**中粘贴。所有人使用同一个链接。

### AWS 配置文件

在 `~/.aws/config` 中添加类似下面的一节。不能包含 `sws_s3_url`、`sws_s3_region` 和 `sws_s3_profile`。成员连接该 IAM Identity Center Provider 后，会出现应用组织设置的按钮。

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Chrome 托管策略

托管策略成员无法移除。扩展程序读取策略键 `organizationLocation`（与设置链接相同的四个值组成的对象）。也支持 `organizationDocument`，即以 JSON 文本形式给出的文档本身。扩展程序 ID 是 `ebjgfmbkkbcpofhpjhhonahibpplednf`。

#### Google 管理控制台

打开**设备 → Chrome → 应用和扩展程序**，选择该扩展程序，把下面的内容粘贴到**扩展程序政策**中：

```json
{
    "organizationLocation": {
        "Value": {
            "sso_start_url": "https://d-1234567890.awsapps.com/start",
            "sso_region": "ap-northeast-1",
            "sso_account_id": "210987654321",
            "sso_role_name": "SessionWorkspaceReader"
        }
    }
}
```

#### Windows 和 Intune

把这些值写到扩展程序的 `3rdparty` 策略路径下。`.reg` 文件、组策略首选项或 Intune 的 PowerShell 脚本都可以：

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

通过您的 MDM 部署配置描述文件。负载类型是扩展程序的托管偏好设置域：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadType</key>
    <string>Configuration</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadIdentifier</key>
    <string>com.example.session-workspace</string>
    <key>PayloadUUID</key>
    <string>00000000-0000-0000-0000-000000000001</string>
    <key>PayloadDisplayName</key>
    <string>Session Workspace for AWS</string>
    <key>PayloadContent</key>
    <array>
        <dict>
            <key>PayloadType</key>
            <string>com.google.Chrome.extensions.ebjgfmbkkbcpofhpjhhonahibpplednf</string>
            <key>PayloadVersion</key>
            <integer>1</integer>
            <key>PayloadIdentifier</key>
            <string>com.example.session-workspace.chrome</string>
            <key>PayloadUUID</key>
            <string>00000000-0000-0000-0000-000000000002</string>
            <key>organizationLocation</key>
            <dict>
                <key>sso_start_url</key>
                <string>https://d-1234567890.awsapps.com/start</string>
                <key>sso_region</key>
                <string>ap-northeast-1</string>
                <key>sso_account_id</key>
                <string>210987654321</string>
                <key>sso_role_name</key>
                <string>SessionWorkspaceReader</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

请把标识符和 UUID 换成您自己的。

## 成员会看到什么 {#member-view}

无论入口以哪种方式送达，成员都需要用 IAM Identity Center 登录，扩展程序随后读取文档。第一次会列出这些值，成员确认一次即可应用。之后 **Fixed** 的值不能更改，**Recommended** 的值可以更改。如果入口放在托管策略里，成员无需输入任何内容，也无法移除它。如果成员的权限集与模式不匹配，或找不到文档，设置页面的“组织”部分会提示。

上面的账户 ID、起始 URL 和权限集名称都是示例值。

### 与编辑页面的交互 {#editor-screens}

[生成组织设置](https://yacchi.github.io/session-workspace/zh-CN/organization.html)页面可以向 0.7.0 或更高版本的扩展程序请求以下两项操作。两者都会打开扩展程序的页面，并且不会更改您的设置。

- **提供您的设置。**先显示将要提供给页面的全部内容，只有在您按下按钮后才会提供。不包含脚本、您自己编写的配置文件、角色列表和登录信息。页面只在浏览器中使用收到的内容，不会发送或保存。
- **草稿预览。**显示使用该草稿时，您自己的角色的颜色和显示方式会如何变化。角色列表不会提供给页面。
