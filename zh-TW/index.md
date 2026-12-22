# Session Workspace for AWS

這是一個 Chrome 擴充功能，用來在 AWS Console 中切換 AWS 角色，並讓多個 Console 工作階段並排開啟。

**僅適用於 AWS Console 的多工作階段。**本擴充功能透過 AWS 多工作階段登入，將每個角色當成獨立的工作階段開啟，因此需要在 AWS Console 中啟用多工作階段。未啟用時無法切換任何角色，本擴充功能也就沒有用處。請參閱[開始使用](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html#multi-session)。

[加到 Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [開始使用](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html)

顯示可用 AWS 角色的擴充功能彈出式視窗

## 概觀

- 可從 IAM Identity Center、S3 物件、`127.0.0.1` 上的本機服務、Builder ID 的 AWS 專案，或貼上的設定載入設定檔。AWS 共用 config 檔（`~/.aws/config`）和 AESR 設定都可以原樣貼上。
- 透過 AWS 多工作階段登入，將每個設定檔當成獨立的 AWS Console 工作階段開啟，因此正式環境與開發環境可以同時開著。Console 的標頭會套用設定檔的顏色；開啟**依帳戶將主控台分頁分組**後，每個帳戶的分頁會放在各自的分頁群組中。 正式環境與開發環境並排開啟，以分頁群組和標頭顏色區分
- 同一帳戶中的其他角色，可以在目前的工作階段旁開啟，也可以取代目前的工作階段開啟。彈出式視窗會詢問您要哪一種。 在目前的工作階段旁開啟同一帳戶中的其他角色
- 工作階段過期時，頁面上會顯示**恢復此角色**按鈕。按下後，會以新的工作階段回到同一個頁面。在您按下之前，擴充功能不會做任何事。 用按鈕恢復過期的頁面
- 在 AWS 的工作階段選擇頁面上，每個工作階段頂端會顯示其設定檔名稱。AWS 只依帳戶和角色列出工作階段，看名稱就能分辨是哪一個。 AWS 工作階段選擇頁面各卡片上顯示的設定檔名稱
- 自動沿著 `source_profile` 的角色鏈切換。
- 透過標籤、搜尋和一小段指令碼，控制哪些設定檔會顯示在彈出式視窗中，以及它們的名稱和顏色。
- 也可以讓 AI 代理程式起草設定與指令碼；在您採用之前不會有任何變更。

依標籤篩選並搜尋

## 文件

- [開始使用](https://yacchi.github.io/session-workspace/zh-TW/getting-started.html)：安裝擴充功能並開啟第一個角色
- [Provider](https://yacchi.github.io/session-workspace/zh-TW/providers.html)：從 IAM Identity Center、S3、本機服務或 AWS 專案載入設定檔
- [自訂清單](https://yacchi.github.io/session-workspace/zh-TW/customize.html)：標籤、指令碼與彈出式視窗的控制項
- [用 AI 代理程式設定](https://yacchi.github.io/session-workspace/zh-TW/ai.html)
- [疑難排解與常見問題](https://yacchi.github.io/session-workspace/zh-TW/help.html)：停止運作時該怎麼辦，以及常見問題
- [從 AESR 轉移](https://yacchi.github.io/session-workspace/zh-TW/aesr.html)
- [隱私權](https://yacchi.github.io/session-workspace/zh-TW/privacy.html)

## 隱私權

本擴充功能沒有自己的伺服器，不會把資料傳給作者、分析服務或廣告服務。它只會連線到 AWS、您設定的 S3 儲存貯體或本機服務，以及 127.0.0.1。角色憑證與長期有效的金鑰不會被儲存。詳情請見[隱私權政策](https://yacchi.github.io/session-workspace/zh-TW/privacy.html)，原始碼在 [GitHub](https://github.com/yacchi/session-workspace)。
