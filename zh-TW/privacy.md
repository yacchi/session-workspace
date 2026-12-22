# 隱私權政策

Session Workspace for AWS 不連線到作者的任何伺服器，不為作者蒐集資料，也不把資料傳給分析服務或廣告服務。它不執行遠端程式碼：它執行的每一段指令碼，只會來自擴充功能內建、您在設定頁撰寫，或由您執行的 AI 代理程式提議並經您在設定頁採用。指令碼在一個無法連線到任何地方的沙箱頁面中執行。

## 它會處理什麼

以下所有內容都只用於提供擴充功能的功能。

- 為了切換角色、列出工作階段與登入，擴充功能使用瀏覽器中的 AWS Console 與 AWS 存取入口網站工作階段。它不讀取 cookie。使用 OIDC 方式時，它會保留一個有效期限約一小時的存取權杖，且只存放在工作階段記憶體中。它不保留角色憑證，也不保留長期有效的金鑰。
- 它的內容指令碼會讀取 AWS Console 與登入頁面上顯示的帳戶、角色與工作階段清單。`tabs` 權限用於尋找 AWS Console 分頁，並在其中開啟工作階段。
- 設定檔、Provider、指令碼、標籤與設定由 Chrome 儲存在這台裝置上。開啟同步後，只有組態檔案和指令碼會儲存到 Chrome 同步，它屬於您的 Google 帳戶。登入狀態、工作階段與診斷資訊永遠不會被同步。
- 資料只會傳送到 AWS、您設定的 S3 儲存貯體或本機服務，以及您機器上的 127.0.0.1。具體的主機列在 [README](https://github.com/yacchi/session-workspace#network-access-and-permissions) 中。
- 只有在您使用**複製訊息**並自己貼上，或者用您選擇的代理程式執行**請 AI 代理程式協助**時，資料才會到達 AI 服務。請參閱[會傳送什麼](https://yacchi.github.io/session-workspace/zh-TW/ai.html#what-is-sent)。

對於從 Chrome API 取得的資訊，其使用與傳輸遵守 [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/)，包括 Limited Use 的要求。資料不會被出售，不會用於廣告或信用評估，也不會被人員閱讀。

## 問題回報 {#problem-reports}

擴充功能不會自動傳送報告。當您自己在[回報問題](https://yacchi.github.io/session-workspace/zh-TW/report.html)送出時，您寫的內容、貼上的狀態報告（如有）、填寫的電子郵件地址（如有）以及接收時間會儲存在 AWS 東京區域。包含真實名稱的報告不會被接受。只有作者會收到，僅用於調查問題和回覆您。調查時可能會使用 AI 服務，但不會向其提供您的電子郵件地址。報告會在 90 天後自動刪除，刪除完成可能還需要幾天。寄給作者的通知郵件只包含受理編號、不含名稱的摘要（版本、錯誤代碼、是否希望回覆）以及 90 天後失效的連結；該郵件可能會保留更久。如需提前刪除，請告訴我們受理編號。

## 刪除您的資料

解除安裝擴充功能即可。您選擇同步的資料，也可以透過在 Google 帳戶中清除 Chrome 同步資料來刪除。

## 聯絡方式

如有疑問，請使用 [GitHub Issues](https://github.com/yacchi/session-workspace/issues)。資安問題請透過[私密漏洞通報](https://github.com/yacchi/session-workspace/security/advisories/new)提交。
