# 開始使用

## 1. 安裝

從 [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) 加入擴充功能。需要 Chrome 127 或更新版本。

若想自行建置，請參閱[原始碼](https://github.com/yacchi/session-workspace)：執行 `pnpm install`、`pnpm build`，然後在開啟**開發人員模式**的 `chrome://extensions` 中載入 `dist/`。

## 2. 啟用多工作階段 {#multi-session}

本擴充功能僅在 AWS Console 啟用多工作階段時可用。登入 AWS Console，開啟右上角的帳戶選單，啟用多工作階段。啟用不會讓任何人登出。之後 Console 可在同一個瀏覽器中最多保持五個工作階段。

如果多工作階段處於關閉狀態，彈出式視窗會提示這一點，且不會切換任何角色。

## 3. 加入第一批設定檔

最快的方式是貼上您現有的設定：

1. 開啟設定頁：在擴充功能圖示上按右鍵並選擇**選項**，或點選彈出式視窗中的齒輪圖示。
2. 開啟**組態檔案**，貼上設定，然後按下**啟用設定**。

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

可以原樣貼上 AWS 共用 config 檔（`~/.aws/config`）：帶有 `role_arn` 和 `source_profile` 的 `[profile …]` 區段、使用 `[sso-session …]`、`sso_account_id` 和 `sso_role_name` 的 AWS CLI 單一登入設定檔，以及由 `aws login` 寫入的設定檔，都能讀取。單一登入設定檔需要先連線 [IAM Identity Center Provider](https://yacchi.github.io/session-workspace/zh-TW/providers.html#iam-identity-center) 才能開啟。AESR 設定同樣可以原樣使用。本擴充功能不使用存取金鑰，因此請勿貼上 `~/.aws/credentials` 檔。

若要改從 IAM Identity Center、S3 或其他來源讀取設定檔，請加入 [Provider](https://yacchi.github.io/session-workspace/zh-TW/providers.html)。

## 4. 開啟角色

從工具列開啟彈出式視窗，點選某個設定檔。它會在自己的分頁中以 AWS Console 工作階段開啟。可以依設定檔、角色或帳戶搜尋；排序方式可以是依名稱、依使用頻率，或依 `sws_priority`。

彈出式視窗

## 設定頁

| 區段 | 內容 |
| --- | --- |
| 一般 | 佈景主題、語言、Console 選項，以及已授予擴充功能的主機 |
| Provider | 取得設定檔的來源 |
| 組態檔案 | 您貼上或撰寫的設定（`~/.aws/config` 或 AESR 格式） |
| 標籤 | 針對設定檔標籤的規則 |
| 指令碼 | 將所有來源轉成設定檔並調整彈出式視窗的 JavaScript |
| 實際使用的設定 | 彙整所有來源並經指令碼處理後，實際使用的全部設定檔 |
| 使用 AI 設定 | 用 AI 代理程式設定 |
| 設定同步 | 設定是只留在這台裝置，還是透過 Chrome 同步 |
| 組織 | 由您的組織發送的設定（只有在有組織設定時才會顯示） |
| 診斷 | 取得或登入失敗時的詳細資訊，以及已開啟工作階段的清單 |

實際使用的設定
