# 疑難排解與常見問題

問題請在疑難排解中查找，疑問請在常見問題中查找。每一項先寫明可以先嘗試什麼，並連結到包含詳細說明的頁面。

## 疑難排解 {#troubleshooting}

### 彈出視窗或設定頁面一直在載入 {#stays-on-loading}

擴充功能的背景處理程序已停止回應。請關閉擴充功能，然後重新開啟。您的設定會保留。

**從 0.3.4 版開始，** 發生這種情況時，彈出視窗和設定頁面會顯示**重新啟動擴充功能**按鈕。請先點選該按鈕，然後重新開啟頁面。如果沒有按鈕，或點選後仍未恢復，請依照以下步驟操作。

1. 開啟 `chrome://extensions`。
2. 關閉 **Session Workspace for AWS**，然後重新開啟。
3. 重新開啟彈出視窗或設定頁面。從 0.3.2 版開始，發生這種情況時頁面會直接提示（「擴充功能的背景程序沒有回應」）。

請不要移除擴充功能，移除會清除您的設定。您可能也需要重新登入 AWS。如果頁面仍然無法載入，請重新啟動 Chrome。還是不行時，請依照[如何回報問題](https://yacchi.github.io/session-workspace/zh-TW/help.html#report-problem)告訴我們。

### 角色無法開啟 {#role-does-not-open}

一個原因是 AWS 管理主控台中的多工作階段已關閉。此時彈出視窗會顯示「此 AWS 管理主控台已停用多工作階段。請啟用後再切換角色。」

1. 在 AWS 管理主控台右上角開啟帳戶選單，並啟用多工作階段支援。啟用它不會讓任何人登出。
2. 在彈出視窗中再次點選該角色。

如果出現其他提示，提示中會說明需要檢查什麼。「切換來源的工作階段未開啟」表示需要開啟切換來源工作階段的分頁。「AWS 回覆：進行切換的工作階段無法擔任此角色」表示該設定檔的 `source_profile` 沒有擔任此角色的權限。請參閱[入門指南](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html#multi-session)。

### 工作階段已過期 {#session-expired}

工作階段過期後，頁面上會出現 **恢復此角色** 按鈕。擴充功能不會自行續期工作階段。

1. 點選過期頁面上的 **恢復此角色**，或在彈出視窗中點選該設定檔。
2. 如果跳出 IAM Identity Center 登入視窗，請在其中確認。確認後角色會恢復。

如果沒有出現該按鈕，可能是此功能已關閉。請參閱 [AWS 管理主控台的變更](https://yacchi.github.io/session-workspace/zh-TW/settings.html#console)。

### 清單中缺少角色或角色已過時 {#roles-missing}

請依下列順序檢查。

1. **標籤篩選。** 彈出視窗只顯示所按標籤的設定檔。再次按同一標籤即可取消篩選。設為**僅在搜尋時列出**的標籤，其設定檔會一直隱藏，直到您搜尋或選擇該標籤。
2. **重新取得。** 在設定頁面的 **Provider** 中點選 **全部重新整理**，或在某個 Provider 上點選 **取得／重新整理**。開啟彈出視窗或設定頁面時，如果距離上次取得已超過 [Provider 重新取得的時間](https://yacchi.github.io/session-workspace/zh-TW/settings.html#cache)，清單也會重新取得。
3. **Provider 錯誤。** 如果彈出視窗顯示「取得設定失敗」，或 Provider 的 **上次取得** 顯示失敗，請在設定頁面開啟 **診斷**，查看失敗原因。

標籤規則請參閱[自訂清單](https://yacchi.github.io/session-workspace/zh-TW/customize.html#tag-rules)。

### 從 IAM Identity Center 或 S3 取得失敗 {#fetch-fails}

在設定頁面開啟 **診斷** 區段閱讀。其中會顯示每個要求，以及取得的組態被拒絕的原因。

1. 使用 **入口網站工作階段** 時，起始 URL 必須是 `https://ssoins-….portal.<region>.app.aws` 格式。`awsapps.com` 起始 URL 需要使用 **OIDC**。
2. 讀取 S3 物件時，**儲存貯體區域** 必須是該儲存貯體所在的區域。
3. 讀取 S3 物件時，權限集模式從左到右依序嘗試。使用第一個恰好符合指派給您的一個權限集的模式。沒有符合項的模式會被略過。如果某個模式符合多個權限集，或沒有任何模式符合權限集，則取得失敗。

各項設定的詳細說明請參閱 [Provider：IAM Identity Center](https://yacchi.github.io/session-workspace/zh-TW/providers.html#identity-center)。

### 設定不同步，或儲存中止 {#settings-not-synced}

- **儲存中止並提示更新擴充功能。** 其他裝置使用較新版本的擴充功能寫入了同步的設定。請在此裝置上更新擴充功能，同步會繼續。
- **部分項目未同步。** Chrome 同步有 96 KB 的上限，組態檔案和指令碼共用此上限。在設定頁面的 **同步使用量** 中可以查看已用空間。放不下的項目只會保留在此瀏覽器中。
- **完全沒有同步。** 只有在 **設定同步** 中選擇 **Chrome 同步** 時才會同步。請參閱[設定同步](https://yacchi.github.io/session-workspace/zh-TW/settings.html#sync)。

### 已達到開啟工作階段的上限 {#session-limit}

AWS 允許同時開啟的工作階段最多五個，包括您登入時使用的那個。彈出視窗也會提示「AWS 最多允許同時開啟五個工作階段」。

1. 在 AWS 管理主控台中登出其中一個工作階段。
2. 再次切換到該角色。

### 開啟連結時顯示工作階段選擇頁面 {#session-chooser}

如果 Console 連結沒有指明屬於哪個帳戶，AWS 會顯示工作階段選擇頁面。但只有一個工作階段時，AWS 通常會略過選擇頁面，直接以該工作階段開啟，即使連結是給其他帳戶的。**此擴充功能在這種情況下也會顯示選擇頁面**，以免您在錯誤的帳戶中操作。

- **使用清單中的工作階段：** 選擇該工作階段，即可開啟原本的頁面。
- **使用其他角色：** 按下頁面上的 **選擇角色**，再於彈出視窗中選擇。

沒有開啟任何工作階段時，仍會照常顯示 AWS 的登入頁面。指明帳戶的連結，如果該帳戶有一個工作階段，會直接開啟。

若要恢復 AWS 原本的行為，請在設定頁面關閉 **即使只有一個工作階段，開啟沒有帳戶的連結時也顯示工作階段選擇頁面**（[變更清單](https://yacchi.github.io/session-workspace/zh-TW/settings.html#console)）。

### 如何回報問題 {#report-problem}

1. 開啟[回報問題](https://yacchi.github.io/session-workspace/zh-TW/report.html)，寫下發生了什麼事。不需要登入，也不需要 GitHub 帳號。
2. 如果設定頁面能開啟，請進入 **診斷**，在 **分享此擴充功能的狀態** 下點選 **複製**，然後貼到回報頁面。
3. 點選 **送出**，並記下受理編號。如果也要在 [GitHub](https://github.com/yacchi/session-workspace/issues) 提出公開的 Issue，請寫上這個編號，不要附上報告。

您送出的內容不會公開。只有作者會收到，僅用於調查問題，並在 90 天後自動刪除。報告中的設定檔、帳戶、角色、使用者等名稱已替換為 `profile-1` 這樣的代稱，不包含憑證或權杖。**0.3.2 及更早版本的報告包含真實名稱。** 回報頁面不會接受，請只送出問題描述，也不要貼到公開的 Issue。詳情請參閱[隱私權](https://yacchi.github.io/session-workspace/zh-TW/privacy.html#problem-reports)。

## 常見問題 {#faq}

### 與 AESR 有什麼不同，可以遷移過來嗎？ {#aesr}

Session Workspace 會原樣讀取您的 AESR 設定，使用相同的鍵，因此可以直接貼上。主要差別在於，每個角色都會透過 AWS 多工作階段登入，作為各自獨立的 AWS 管理主控台工作階段開啟。試用期間，兩個擴充功能可以同時安裝。請參閱[從 AESR 遷移](https://yacchi.github.io/session-workspace/zh-TW/aesr.html)。

### 可以直接使用我的 `~/.aws/config` 嗎？ {#aws-config}

可以。將其貼到設定頁面的 **組態檔案** 中，然後點選 **啟用設定**。連接 IAM Identity Center Provider 後，單一登入的設定檔即可開啟。不要貼上 `~/.aws/credentials`，因為本擴充功能不使用存取金鑰。請參閱[入門指南](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html)。

### 可以在同一帳戶中開啟多個角色嗎？ {#same-account-roles}

可以。同一帳戶中的角色會在目前角色旁邊開啟，或取代目前角色。除非您在設定頁面中選擇了預設行為，否則彈出視窗會詢問您要哪一種。請參閱[同一帳戶中的角色](https://yacchi.github.io/session-workspace/zh-TW/settings.html#same-account)。

### 會儲存憑證嗎？資料會送到哪裡？ {#data}

不會儲存角色憑證或長期有效的秘密資料。OIDC 方式只會在工作階段記憶體中保留一個約一小時有效的存取權杖。設定檔與設定由 Chrome 儲存在此裝置上。如果在 **設定同步** 中選擇 **Chrome 同步**，組態檔案和指令碼還會儲存到您的 Google 帳戶中的 Chrome 同步。資料只會送到 AWS、您設定的 S3 儲存貯體或本機服務，以及您電腦上的 `127.0.0.1`。只有在您使用 **複製訊息** 並自行貼上，或用您選擇的代理程式執行 **請 AI 代理程式協助** 時，資料才會到達 AI 服務。請參閱[隱私權](https://yacchi.github.io/session-workspace/zh-TW/privacy.html)。

### 需要哪些權限，為什麼？ {#permissions}

權限以及各權限用於什麼，列在 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) 中。只有在您儲存或連接某個 Provider 時，擴充功能才會向 Chrome 請求存取該 Provider 的主機。

### 能在 Edge、Brave 或 Firefox 中使用嗎？ {#browsers}

本擴充功能是為 Chrome 127 及更新版本發布的。本網站並未說明它可在其他瀏覽器中使用，因此請使用 Chrome。

### 會自動續期工作階段嗎？ {#renew}

不會。自動續期已在 0.3.0 版中移除。擴充功能絕不會開啟您沒有要求的新 AWS 工作階段。工作階段過期後，請點選 **恢復此角色**。請參閱 [AWS 管理主控台的變更](https://yacchi.github.io/session-workspace/zh-TW/settings.html#console)。

### 可以與團隊分享設定嗎？ {#team}

可以，有兩種方式。團隊成員可以透過 IAM Identity Center Provider 讀取 S3 中的一個 INI 檔案，請參閱[在 S3 或本機服務中放置的內容](https://yacchi.github.io/session-workspace/zh-TW/providers.html#what-to-publish)。管理員也可以發布組織設定，其中部分設定會被固定，成員無法變更。請參閱[管理員指南](https://yacchi.github.io/session-workspace/zh-TW/admin.html)。

### 是否免費？原始碼是否公開？ {#free}

是免費的，原始碼以 MIT 授權公開。原始碼位於 [GitHub](https://github.com/yacchi/session-workspace)。

### 如何遷移到另一台電腦，或備份設定？ {#backup}

在設定頁面的 **設定同步** 中選擇 **Chrome 同步**。這樣組態檔案和指令碼就會同步到您的其他裝置。如果不使用同步，請將 **組態檔案** 和 **指令碼** 中的文字複製到您自己保存的檔案中。請參閱[設定同步](https://yacchi.github.io/session-workspace/zh-TW/settings.html#sync)。

### 依情況推薦的設定 {#recommended-setup}

在表格中找到您的情況，連結會指向包含具體步驟的頁面。

| 情況 | 使用什麼 | 詳細資料 |
| --- | --- | --- |
| 正從 AESR 遷移 | 原樣貼上您的 AESR 設定 | [從 AESR 遷移](https://yacchi.github.io/session-workspace/zh-TW/aesr.html) |
| 有 `~/.aws/config` | 貼到 **組態檔案** 中 | [入門指南](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html) |
| 公司使用 IAM Identity Center | 一個 IAM Identity Center Provider | [Provider：IAM Identity Center](https://yacchi.github.io/session-workspace/zh-TW/providers.html#identity-center) |
| 團隊從 S3 共用一份設定 | S3 中的一個 INI 檔案，透過 IAM Identity Center Provider 讀取 | [在 S3 或本機服務中放置的內容](https://yacchi.github.io/session-workspace/zh-TW/providers.html#what-to-publish) |
| 管理員向整個組織部署 | S3 中的 `organization.json`，透過設定代碼、Chrome 原則或組態檔案交付 | [管理員指南](https://yacchi.github.io/session-workspace/zh-TW/admin.html) |
| 您自己的工具產生設定檔 | `127.0.0.1` 上的原生本機服務 | [Provider](https://yacchi.github.io/session-workspace/zh-TW/providers.html#native-local-service) |
| 角色很多，想縮小範圍 | 標籤和指令碼 | [自訂清單](https://yacchi.github.io/session-workspace/zh-TW/customize.html) |
