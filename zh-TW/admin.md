# 管理員指南：組織設定

本頁為機器翻譯，以英文版為準。

組織可以為所有成員提供相同的初始設定：設定、標籤規則、Provider 和指令碼，其中一部分可以固定，成員無法變更。設定是放在某個 AWS 帳戶 S3 儲存貯體中的一個 JSON 檔案 `organization.json`。只需要告訴成員它在哪裡。

## 運作方式

1. **入口。** 四個值告訴擴充功能要去哪裡找：IAM Identity Center 的起始 URL、它的區域、擁有儲存貯體的帳戶，以及成員使用的許可集名稱（以逗號分隔；`*` 可比對任意字元；最多 8 個）。可以透過[設定連結](https://yacchi.github.io/session-workspace/zh-TW/setup-link.html)、Chrome 受管政策或 AWS 設定檔中的幾行來發放。
2. **儲存貯體。** 擴充功能從該帳戶的儲存貯體 `session-workspace-<帳戶 ID>-<區域>-an` 讀取 `organization.json`。它使用成員自己的許可集透過 IAM Identity Center 登入，並確認該帳戶擁有這個儲存貯體。
3. **文件。** `organization.json` 包含設定、標籤規則、Provider 和指令碼。每項設定不是 `recommended`（成員可以變更），就是 `fixed`（成員不能變更）。指令碼是例外：在每位成員於指令碼編輯器中採用之前，它不會執行。
4. **確認一次。** 第一次套用從儲存貯體讀取的文件之前，會請成員確認一次。透過 Chrome 受管政策送達的文件不需要確認。

## 產生這些值

[建立設定連結](https://yacchi.github.io/session-workspace/zh-TW/setup-link.html)頁面接收這四個值，產生設定連結、受管政策 JSON、設定檔中的幾行，以及 `organization.json` 的骨架。所有運算都在您的瀏覽器中完成。

## 1. 建立儲存貯體

在帳戶區域命名空間中建立儲存貯體，這樣名稱就會為您的帳戶保留。在 `us-east-1` 中省略 `--create-bucket-configuration`。保持「封鎖公開存取」開啟。

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

成員透過許可集讀取該檔案。只給許可集（或其內嵌政策）讀取這份文件的權限：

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

若要使用既有的儲存貯體，請在建立[設定連結](https://yacchi.github.io/session-workspace/zh-TW/setup-link.html)時指定設定檔案的 S3 URL，並為成員的許可集允許該物件的 `s3:GetObject`。瀏覽器政策和 AWS 設定檔只能使用預設儲存貯體。

## 2. 撰寫 organization.json

將檔案以這個名稱原樣上傳到儲存貯體的最上層。下面是一個小範例，包含一項 recommended 和一項 fixed 設定：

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

套用組織設定時，組織的 Provider 會在同一次操作中連線。Provider 的 `awsDeployment` 中可以省略 `method`，省略時為 `portal-session`。只有使用 OIDC 的 Provider 才寫 `"method": "oidc"`。以下是 `organization.json` 中 `providers` 的一個元素：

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

Provider、標籤規則和指令碼寫在同一個檔案中，詳見 [Provider](https://yacchi.github.io/session-workspace/zh-TW/providers.html)和[整理清單](https://yacchi.github.io/session-workspace/zh-TW/customize.html)頁面。請不要寫 `policy` 鍵：它是保留的，如果其中有擴充功能不認識的鍵，擴充功能會請成員更新。

## 3. 把入口交給成員

任選其一，它們都指向同一個地方。

### 設定連結

傳送在[建立設定連結](https://yacchi.github.io/session-workspace/zh-TW/setup-link.html)頁面產生的連結。成員開啟後核准即可。無法開啟連結時，可在擴充功能的**選項 → 組織**中貼上。所有人使用同一個連結。

### AWS 設定檔

在 `~/.aws/config` 中加入類似下面的一節。不能包含 `sws_s3_url`、`sws_s3_region` 和 `sws_s3_profile`。成員連線該 IAM Identity Center Provider 後，會出現套用組織設定的按鈕。

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Chrome 受管政策

受管政策成員無法移除。擴充功能讀取政策鍵 `organizationLocation`（由與設定連結相同的四個值組成的物件）。也支援 `organizationDocument`，即以 JSON 文字提供的文件本身。擴充功能 ID 是 `ebjgfmbkkbcpofhpjhhonahibpplednf`。

#### Google 管理控制台

開啟**裝置 → Chrome → 應用程式和擴充功能**，選取該擴充功能，將下列內容貼到**擴充功能政策**中：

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

將這些值寫到擴充功能的 `3rdparty` 政策路徑下。`.reg` 檔案、群組原則偏好設定或 Intune 的 PowerShell 指令碼都可以：

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

透過您的 MDM 部署設定描述檔。負載類型是擴充功能的受管偏好設定網域：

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

請將識別碼和 UUID 換成您自己的。

## 成員會看到什麼 {#member-view}

無論入口以哪種方式送達，成員都需要以 IAM Identity Center 登入，擴充功能隨後讀取文件。第一次會列出這些值，成員確認一次即可套用。之後 **Fixed** 的值不能變更，**Recommended** 的值可以變更。如果入口放在受管政策中，成員不需要輸入任何內容，也無法移除它。如果成員的許可集與模式不符，或找不到文件，設定頁面的「組織」區段會提示。

上面的帳戶 ID、起始 URL 和許可集名稱都是範例值。

### 與編輯頁面的互動 {#editor-screens}

[建立組織設定](https://yacchi.github.io/session-workspace/zh-TW/organization.html)頁面可以向 0.7.0 或更新版本的擴充功能要求以下兩項操作。兩者都會開啟擴充功能的頁面，而且不會變更您的設定。

- **提供您的設定。**先顯示將要提供給頁面的所有內容，只有在您按下按鈕後才會提供。不包含指令碼、您自己撰寫的設定檔、角色清單和登入資訊。頁面只在瀏覽器中使用收到的內容，不會傳送或儲存。
- **草稿預覽。**顯示使用該草稿時，您自己的角色的顏色和顯示方式會如何變化。角色清單不會提供給頁面。
