# 從 AWS Extend Switch Roles 轉移

Session Workspace 可以原樣讀取您現有的 AWS Extend Switch Roles（AESR）設定。AESR 設定與 AWS 共用 config 檔（`~/.aws/config`）使用相同的 INI 格式，Session Workspace 同樣可以讀取後者。

1. 在 AESR 的選項中，複製您的整份設定。
2. [安裝 Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)，並開啟它的設定頁。
3. 開啟**組態檔案**，貼上設定，然後按下**啟用設定**。
4. 開啟**實際使用的設定**，確認所有設定檔都在，而且可以開啟。

AESR 的標準鍵維持原本的含義：`aws_account_id`、`role_name`、`role_arn`、`source_profile`、`target_role_name`、`color`、`region`、`image` 與 `role_name_display`。

## 不同之處

- 每個設定檔透過 AWS 多工作階段登入，以獨立的 Console 工作階段開啟，因此多個帳戶可以並排開著。開啟**依帳戶將主控台分頁分組**後，每個帳戶的分頁會放在各自的分頁群組中。 正式環境與開發環境並排開啟，以分頁群組和標頭顏色區分
- 同一帳戶中的其他角色，可以在目前的工作階段旁開啟，也可以取代目前的工作階段開啟；彈出式視窗會詢問您要哪一種。 在目前的工作階段旁開啟同一帳戶中的其他角色
- 工作階段過期時，頁面上會顯示**恢復此角色**按鈕，按下即可回到同一個頁面。 用按鈕恢復過期的頁面
- 除了貼上的 INI，設定檔還可以來自 [IAM Identity Center、S3、本機服務或 AWS 專案](https://yacchi.github.io/session-workspace/zh-TW/providers.html)。
- 標籤與指令碼用於調整彈出式視窗。請參閱[自訂清單](https://yacchi.github.io/session-workspace/zh-TW/customize.html)。
- 同步需要主動開啟：除非您在**設定同步**下開啟 Chrome 同步，否則設定只留在這台裝置上。

試用期間，兩個擴充功能可以同時安裝。
