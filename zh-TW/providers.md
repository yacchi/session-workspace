# Provider

Provider 是設定檔的來源。在設定頁的**Provider**下加入。每個已啟用的 Provider 都會與組態檔案合併，再經過[指令碼](https://yacchi.github.io/session-workspace/zh-TW/customize.html)處理，產生實際使用的設定。

| 種類 | 讀取內容 | 登入 |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/zh-TW/providers.html#identity-center) | 指派給您的帳戶與角色、一個 S3 物件，或兩者都讀 | 借用 AWS 存取入口網站工作階段，或使用 OIDC |
| [原生本機服務](https://yacchi.github.io/session-workspace/zh-TW/providers.html#native-local-service) | 127.0.0.1 上的一個端點 | 無 |
| [AWS 專案（Builder ID）](https://yacchi.github.io/session-workspace/zh-TW/providers.html#aws-projects-builder-id) | 這個瀏覽器已登入的專案 | 無權杖 |

## Provider 清單

**Provider** 頁面的清單上方有 **全部重新整理** 和 **新增 Provider**。清單下方的 **Provider 設定** 有兩項設定：

- **偵測已開啟的 IAM Identity Center 入口網站**（`detect_open_portals`）：當分頁中開啟了尚未設定的 IAM Identity Center 入口網站時，工具列圖示上的徽章和彈出視窗中的一行會提示新增為 Provider。按下**新增**會確認 sso-session 的名稱，然後一次完成儲存與連線。按下**不新增**會關閉該入口網站的提示。
- **重新取得清單前的時間（分鐘）**（`provider_cache_max_age_minutes`）：請參閱[何時重新取得 Provider](https://yacchi.github.io/session-workspace/zh-TW/settings.html#cache)。

Provider 清單

關於 S3 物件或本機服務中應放什麼內容，請參閱[在 S3 或本機服務中放什麼](https://yacchi.github.io/session-workspace/zh-TW/providers.html#what-to-publish)。

只有在您儲存或連線需要某個主機的 Provider 時，擴充功能才會向 Chrome 要求該主機的權限。各個主機及其用途列在 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) 中。

## IAM Identity Center {#identity-center}

### 設定

新增 IAM Identity Center Provider

在**種類**中選擇**IAM Identity Center**，然後填寫：

- **名稱**：清單中顯示的名稱。重新命名 Provider 不會影響它的授權與已取得的資料。
- **sso-session**：從組態檔案的 `[sso-session …]` 區段中選擇。它提供起始 URL（`sso_start_url`）與區域（`sso_region`）。若要修改這些值，請修改組態檔案。
- **連線方式**：**入口網站工作階段**（預設）或**OIDC**。見下文。
- **資料來源**：**Identity Center API（帳戶與角色）**、**S3 物件**，或兩者都選。兩者都選時，指令碼會從該 Provider 收到兩個來源。
- **S3 URI（s3://bucket/key）**：僅在選擇**S3 物件**時使用。`s3://<bucket>/<key>` 或 `https://<bucket>.s3.<region>.amazonaws.com/<key>`。
- **儲存貯體區域**：僅在選擇**S3 物件**時使用。如果儲存時填錯區域，擴充功能會告訴您儲存貯體所在的區域，並且不會儲存。
- **帳戶 ID** 與 **權限集**：僅在使用 **S3 物件** 時指定。讀取物件的角色所在的帳戶與權限集。權限集可以使用模式（見[權限集模式](https://yacchi.github.io/session-workspace/zh-TW/providers.html#permission-set-patterns)）。

在 Provider 的詳細資料中，起始 URL 是指向 AWS 存取入口網站的連結。

### S3 URL {#s3-url}

**S3 URL** 的格式為 `s3://<儲存貯體>/<索引鍵>` 或 `https://<儲存貯體>.s3.<區域>.amazonaws.com/<索引鍵>`。儲存時，Chrome 只會要求存取該儲存貯體主機的權限。區域預設取 sso-session 的 `sso_region`；URL 中包含區域時使用該區域。

索引鍵中可以寫變數，會被取代為已登入使用者的值。每次擷取時都會取代。

| 變數 | 取代為 |
| --- | --- |
| `{sso_user_name}` | IAM Identity Center 的使用者名稱 |
| `{sso_email}` | 使用者的電子郵件地址 |
| `{sso_attr:<索引鍵>}` | IAM Identity Center 中使用者屬性的值 |

範例：`users/{sso_user_name}/roles.ini`。無法使用其他變數。值為空，或包含 `/`、`{`、`}`、`*`、`?` 時，不會擷取該物件。

### 權限集模式 {#permission-set-patterns}

S3 物件使用所指定帳戶中某個權限集的角色來讀取（sso-session 中的 `sws_s3_account_id` 與 `sws_s3_role_name`）。權限集以模式書寫。

- `*` 比對任意字元。
- 以逗號分隔，最多可寫 8 個。
- 由左至右依序檢查，使用第一個恰好符合指派給您的一個權限集的模式。沒有符合項目的模式會被略過。
- 遇到符合多個權限集的模式時，因為有歧義，不會擷取 S3 物件。請縮小模式範圍。
- 沒有任何模式符合時同樣不會擷取。畫面會列出指派給您的權限集。

### 為每個權限集分別設定 S3 URL {#s3-url-per-permission-set}

若要讓個人的權限集與群組的權限集讀取不同的物件，請在 Provider 的編輯畫面開啟 **為每個許可集分別設定 S3 URL**，並為每個權限集填寫一列。在設定檔中，依照 `sws_s3_role_name` 中模式的順序，在 `sws_s3_url` 以逗號分隔寫入 URL。

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- 只讀取與所用模式配對的 URL。如果無法讀取，擷取就會失敗，不會嘗試其他 URL。
- URL 只寫一個，或與模式數量相同。所有 URL 必須使用相同的儲存貯體和區域。
- 此設定只選擇讀取哪個檔案，並不限制存取。請以權限集政策或儲存貯體政策限制誰可以讀取。
- 使用多個 URL 之前，請將所有瀏覽器中的擴充功能更新至 0.4.1 或更新版本。舊版本無法讀取這樣的 Provider；如果 `organization.json` 中包含它，舊版本會拒絕整個檔案。

### 設定檔中的鍵 {#ini-keys}

在手動設定的 `[sso-session …]` 區段中，以下列鍵描述 Provider。貼上包含其中任一鍵的區段後，它會顯示在 **Provider** 清單中，等待連線。

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| 鍵 | 意義 |
| --- | --- |
| `sws_sources` | 要讀取的內容：`identity-center`、`s3`，或以逗號分隔的兩者。省略時，有 S3 URL 則讀取兩者，否則只讀取 `identity-center` |
| `sws_s3_url` | S3 URL，也可以為每個權限集模式各寫一個 |
| `sws_s3_region` | 儲存貯體的區域。僅在與 `sso_region` 不同且 URL 中不包含區域時才需要 |
| `sws_s3_account_id` | 讀取該物件的角色所在的帳戶 |
| `sws_s3_role_name` | 權限集模式，以逗號分隔 |
| `sws_tags` | 加到此 Provider 所有設定檔的標籤 |

### 入口網站工作階段（預設） {#portal-session}

擴充功能使用瀏覽器中既有的 AWS 存取入口網站工作階段，不註冊 OIDC 用戶端，也不儲存權杖或憑證。每次使用時都會重新取得角色憑證。

- 起始 URL 必須是 app.aws 形式：`https://ssoins-….portal.<region>.app.aws`。可以在 `~/.aws/config` 的 `sso_start_url` 或 IAM Identity Center 主控台中找到。如果起始 URL 是 `awsapps.com`，請使用 OIDC。
- 按下**Connect**時，Chrome 會要求入口網站主機的權限，只問一次。
- 當您發起的操作（連線、點選某個角色或**Fetch**）發現沒有入口網站工作階段時，會在一個小視窗中開啟 AWS 存取入口網站。登入後視窗會自動關閉，操作繼續進行。
- 依計時器進行的重新整理不會開啟該視窗。
- 設定頁會顯示入口網站工作階段的剩餘時間；工作階段快要過期時，彈出式視窗中也會顯示。
- 如果入口網站本身的 API 不再依預期回應，設定頁會提供暫時切換到 OIDC 的選項。任一方向的切換都由您決定。

使用外部 SAML 身分提供者時，app.aws 入口網站會向 IdP 傳送 ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`。如果 IdP 的 SAML 應用程式中只有 `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`，那麼在 IdP 完成驗證之後，AWS 會拒絕這次登入。請在 IdP 端加入該 ACS URL，或者使用 `awsapps.com` 起始 URL 並搭配 OIDC。

### OIDC {#oidc}

1. 在設定頁按下**Connect**。第一次使用時，Chrome 會要求 S3 與 IAM Identity Center 的主機權限，以及用來接收登入重新導向的 `http://127.0.0.1/*`。請接受。
2. AWS 登入頁會在一個小視窗中開啟。登入並允許存取，或關閉視窗以取消。
3. 設定頁會顯示結果。按下**Fetch**。

擴充功能只保留用戶端註冊資訊與一個有效期限約一小時的存取權杖，兩者都只存放在工作階段記憶體中，而且從不保留重新整理權杖。權杖過期後，您發起的下一次操作會開啟核准視窗。如果 IAM Identity Center 或 IdP 的登入仍然有效，視窗會自動關閉，操作繼續進行。依計時器進行的重新整理不會開啟此視窗。

### 疑難排解

設定頁的**診斷**會顯示每個要求的端點、狀態與耗時，以及取得的設定被拒絕的原因。若要在擴充功能之外測試整個連線流程，請使用[原始碼](https://github.com/yacchi/session-workspace)中的 `scripts/probe-identity-center.ts`。

## 原生本機服務

新增原生本機服務 Provider

適用於由您自己的工具（例如 `aws sso login` 加上一個小型本機服務）管理設定的情況。

1. 在**Provider**中選擇**原生本機服務**，並輸入其 URL。
2. 按下**儲存並連線**，再按**Connect**（Chrome 會要求 `http://127.0.0.1/*`），然後按**Fetch**。

端點必須符合：

- 嚴格為 `http://127.0.0.1:<port>/<path>`，僅支援 `GET`，不允許重新導向
- 回傳帶有設定的 `200`，或在沒有變更時回傳 `304`
- 使用 UTF-8，Content-Type 為 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini` 或 `application/json`
- 可選擇性地帶有版本標頭 `x-arw-revision: <token>`

它可以回傳現成的 INI，也可以回傳任何由您的指令碼轉成設定檔的資料。

## 在 S3 或本機服務中放什麼 {#what-to-publish}

### 與 `~/.aws/config` 相同的 INI

最簡單的做法是發布一份 AWS 共用 config 檔（`~/.aws/config`）格式的 INI，也就是可以貼到組態檔案中的同一種格式。不需要指令碼。

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

設定檔可以指定在其他來源（例如組態檔案）中定義的 `source_profile`：所有來源會一起經過指令碼處理。

- UTF-8，最大 4 MiB。
- S3 接受物件的 Content-Type 為 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini`、`application/json` 或 `application/octet-stream` / `binary/octet-stream`（不指定類型上傳時 S3 設定的值）。例如：`aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`。
- 本機服務必須以 `text/plain`、`text/ini`、`text/x-ini`、`application/x-ini` 或 `application/json` 回應，不接受 `application/octet-stream`。

### 其他格式，由您的指令碼讀取

擴充功能無法當作 INI 讀取的內容，會交給您的[指令碼](https://yacchi.github.io/session-workspace/zh-TW/customize.html#the-script)：宣告 `parseSource(source)` 並回傳設定檔。`source.text` 是內容，`source.kind` 與 `source.identity` 表示來源（`s3` 帶 bucket 與 key，或 `loopback` 帶端點）。

對於像這樣的 JSON：

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

在指令碼中加入：

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

對不屬於您的內容回傳 `null`。儲存前可按下**不儲存先試執行**，先查看結果。

### 最小的本機服務

任何在 127.0.0.1 上透過 HTTP 提供該檔案的程式都可以。例如使用 Python：

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

然後將 `http://127.0.0.1:8080/config.txt` 當作 URL。檔案請命名為 `.txt`：Python 會把 `.txt` 當作 `text/plain` 提供，而 `.ini` 則是 `application/octet-stream`，本機服務不接受此類型。

## AWS 專案（Builder ID）

新增 AWS 專案 Provider

將您以 Builder ID 登入的專案轉成設定檔，不必撰寫 INI。

1. 在**Provider**中選擇**AWS 專案（Builder ID）**。
2. 按下**儲存並連線**。專案會立即取得一次。

- 它不持有權杖。它藉助瀏覽器的 AWS 登入狀態讀取 `https://signin.aws.amazon.com/sessions/v1/connected-accounts`。
- 每個專案會成為一個設定檔，帶有 `aws_account_id`、`role_name`、`aws_account_name` 與 `sws_source = projects`。其他設定檔可以用 `source_profile` 串接到其中某一個。
- 未登入時，Provider 會顯示指向 `https://settings.aws.com/projects` 的**登入**連結，彈出式視窗的狀態列會提示您已登出。最近一次取得的專案會保留，直到下一次成功取得。
