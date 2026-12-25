# 用 AI 代理程式設定

在設定頁，您可以用兩種方式把設定分享給 AI：

- **複製訊息**會複製一則訊息，其中包含型別定義、目前的指令碼與輸入資料的結構。把它貼到 claude.ai 之類的聊天中，再自己把回答複製回來。
- **請 AI 代理程式協助**會複製一份給 Claude Code 之類程式碼代理程式的請求。該請求只有幾行：本站上步驟的位置、用於核對橋接程式的值，以及連線資訊。代理程式會下載這個小型橋接程式，並用 Node.js 在您的機器上執行它。透過它，代理程式可以讀取您的設定、檢查並預覽草稿、送出變更，以及重新取得 Provider。

AI 送出的變更會顯示在設定頁上，在您採用之前不會生效。

## 會傳送什麼 {#what-is-sent}

**包含實際的輸入值**決定哪些內容會到達 AI：

- **關閉**：來源的種類與數量、組態檔案與實際使用的設定的結構、常見的鍵名、目前指令碼的原文，以及除標籤規則之外的設定（標籤規則只傳送數量）。不會傳送設定檔名稱與各項值。
- **開啟**：同時傳送實際的值，包括帳戶 ID、角色名稱、起始 URL 與設定檔名稱。

所有傳送出去的內容都會傳輸到 AI 的服務。

## 讓 AI 直接採用

預設關閉，而且只對目前的連線有效，不會被儲存。開啟期間，AI 可以自行採用它對組態檔案、設定、指令碼，以及既有 Provider 的名稱、啟用狀態與讀取所用身分所做的變更。

AI 不會新增或刪除 Provider，不會變更 Provider 的讀取來源，也不會碰觸登入、同步或多工作階段。這些仍然留在設定頁，由您自己修改。

## 本機橋接

- 它只監聽 127.0.0.1，並拒絕任何其他 Host 標頭。
- 步驟要求代理程式將下載的程式與請求中的 SHA-256 比較，不一致就不執行。步驟文字本身不會被核對。無法開啟 `github.io` 時，請使用**複製訊息**。
- 複製的請求與儲存的 `arw-connection.json` 中包含一個金鑰，任何持有它的對象都會被視為該代理程式。請像對待密碼一樣對待它們。
- 只有當橋接程式證明自己持有來自同一個請求的第二個金鑰之後，設定頁才會送出那個金鑰。

## 用於撰寫設定的技能 {#skill}

若要讓代理程式在不連接設定頁面的情況下撰寫設定檔（例如團隊使用的 S3 設定），可以使用本站發布的技能。它包含步驟與檢查要點，只在需要時讀取本指南。

```sh
# 不安裝，只使用一次（Claude Code）
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# 安裝
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- 在 Claude Code 中安裝後，以 `/session-workspace-config` 呼叫。Claude 不會自行載入它。
- `npx skills` 是第三方工具，會傳送匿名使用資料。若要停止傳送，請設定 `DISABLE_TELEMETRY=1`。
- 不使用 `npx` 時，請將 [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) 儲存為 `~/.claude/skills/session-workspace-config/SKILL.md`（Claude Code），或將其 URL 告訴代理程式。
