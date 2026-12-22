# 核對已安裝的版本

## 為什麼要核對

這個擴充功能與您的 AWS 登入執行在同一個瀏覽器中。無論是您自己、所屬組織的資安團隊，還是請來檢視程式碼的 AI，稽核時都需要確認所讀的程式碼就是 Chrome 執行的程式碼。發布到 Chrome 線上應用程式商店的每個版本，在[原始碼儲存庫](https://github.com/yacchi/session-workspace)中都有標籤 `v<版本>`，並在[發布頁面](https://github.com/yacchi/session-workspace/releases)提供由該標籤建置出的檔案，可用來與已安裝的檔案比對。

## 能證明什麼，不能證明什麼

如果一致，代表：

- 標籤指向原始碼中唯一的一個提交；
- 該儲存庫的 GitHub Actions 工作流程用這個提交建置了發布頁面的 zip，並留下帶簽章的聲明（建置來源）；
- Chrome 安裝的檔案內容與該建置相同。

這並不代表：

- 程式碼是安全的。安全與否要靠閱讀程式碼或稽核來判斷。所用的程式庫以及工作流程使用的 Actions 也屬於稽核範圍；Actions 已在 `.github/workflows/actions.lock` 中固定版本。
- 建置工具、GitHub 或 Chrome 線上應用程式商店沒有被入侵。核對只能說明各部分彼此一致。
- 之後的版本也相同。請對您安裝的每個版本分別核對。

## 步驟

### 1. 找到已安裝的資料夾

開啟 `chrome://extensions`，開啟**開發人員模式**，在擴充功能的**詳細資料**中查看 ID（`ebjgfmbkkbcpofhpjhhonahibpplednf`）和版本。Chrome 把安裝的檔案放在設定檔（只用一個時是 `Default`）底下以版本命名的資料夾中：

| 系統 | 資料夾 |
| --- | --- |
| macOS | `~/Library/Application Support/Google/Chrome/Default/Extensions/<ID>/<版本>_0/` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data\Default\Extensions\<ID>\<版本>_0\` |
| Linux | `~/.config/google-chrome/Default/Extensions/<ID>/<版本>_0/` |

其中的 `_metadata` 資料夾屬於 Chrome 本身，不納入比對。

### 2. 下載清單

在[發布頁面](https://github.com/yacchi/session-workspace/releases)開啟您所用版本（`v<版本>`）的發布，把 `FILES.sha256` 和 `FILES.normalized.sha256` 下載到同一個資料夾。`FILES.sha256` 為建置中的每個檔案寫一行：其 SHA-256 和路徑。`session-workspace-<版本>.zip` 是建置本身；若要確認來源，也請下載。

### 3. 比對檔案

安裝 [Node.js](https://nodejs.org/) 後，下載讀取清單的兩個小指令碼（它們在原始碼儲存庫中，可以先閱讀），並在存放 `FILES.sha256` 的資料夾中執行：

```sh
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/file-hashes.mjs
curl -O https://raw.githubusercontent.com/yacchi/session-workspace/main/scripts/verify-installed.mjs
node verify-installed.mjs <擴充功能資料夾> FILES.sha256
```

指令碼會逐一列出 `EQUIVALENT`、`MISMATCH`、`MISSING`、`EXTRA` 的檔案並給出數量，只有在沒有不一致、缺少或多餘的檔案時，才以 `OK` 結束並回傳結束碼 0。Chrome 線上應用程式商店在發布時會重新編碼少數檔案：JSON 會被重新排版，PNG 圖示會被重新壓縮，`manifest.json` 會增加 `key` 和 `update_url`。內容相同時，指令碼把它們視為 `EQUIVALENT`，其他差異一概不接受。

沒有 Node.js 時，在 macOS 或 Linux 上可以用 `shasum` 核對同一份清單。商店重新編碼過的檔案會顯示 `FAILED`，其餘檔案都必須是 `OK`。清單之外的檔案不會被回報。

```sh
cd <擴充功能資料夾>
shasum -a 256 -c /path/to/FILES.sha256
```

商店會重新編碼的是 JSON 檔案（`manifest.json` 和 `_locales/*/messages.json`）以及 `icons/` 中的 PNG 檔案。

### 4. 確認建置的來源

用 [GitHub CLI](https://cli.github.com/) 把 zip 與它的來源聲明核對：

```sh
gh attestation verify session-workspace-<版本>.zip -R yacchi/session-workspace
```

這能確認該 zip 由 `yacchi/session-workspace` 的 `release` 工作流程建置。該聲明只涵蓋 zip。要把它與您比對過的清單連結起來，請把 zip 解壓縮到空資料夾，執行 `node verify-installed.mjs <該資料夾> FILES.sha256`，結果必須以 `OK` 結束。

發行版本中也以檔案 `session-workspace-<版本>.zip.intoto.jsonl` 提供了來源聲明。如果想用這個檔案驗證，而不是從 GitHub 取得聲明，請把它下載到 zip 所在的資料夾，然後執行：

```sh
gh attestation verify session-workspace-<版本>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<版本>.zip.intoto.jsonl
```

### 5. 或者自己建置

建置是可重現的：同一個提交會得到相同的檔案。[README](https://github.com/yacchi/session-workspace#verifying-a-release) 列出了建置某個標籤並將 `dist/` 與 `FILES.sha256` 比對的指令。
