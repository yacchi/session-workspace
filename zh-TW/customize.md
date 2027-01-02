# 自訂清單

## 標籤

標籤用來為設定檔分類，在您於設定頁的**標籤**下設定規則之前，標籤本身不會產生任何作用。只有下面的規則中寫有條件時，才會根據角色名稱或帳戶名稱加上標籤。

### 撰寫標籤

- 在 INI 中，寫在 `sws_tags` 裡，以逗號分隔。標籤長度為 1 到 32 個字元，可使用小寫字母、數字、`.`、`_` 與 `-`，而且必須以字母或數字開頭。無效的標籤會被捨棄並顯示警告；最多保留 16 個。
- 在指令碼中，`arw.tag(tag, match)` 會把 `tag` 套用到 `match` 選中的每個設定檔。`match` 可以是設定檔名稱、用來測試名稱的 RegExp，或接收設定檔的函式。由其他行設定的標籤會保留。

### 標籤規則 {#tag-rules}

**標籤**區段是一張表。有規則的標籤依規則順序排在前面，其下是沒有規則的標籤，每個都有**新增規則**按鈕。**設定檔**欄是[實際使用的設定](https://yacchi.github.io/session-workspace/zh-TW/customize.html#effective-configuration)中帶有該標籤的設定檔數量。規則最多 32 條。一條規則包含：

- **附加條件**（0.7.0 或更新版本）：自動為符合條件的角色加上標籤。留空則不自動加上。請參閱[條件的寫法](https://yacchi.github.io/session-workspace/zh-TW/customize.html#tag-conditions)。
- **列出方式**：**一律列出**（預設）或**僅在搜尋時列出**。帶有「僅在搜尋時列出」標籤的設定檔，在您搜尋或選取該標籤之前不會出現在彈出式視窗中。
- **顏色**：用於帶有該標籤、但自身沒有 `color` 的設定檔。
- **排序權重（sws_priority）**：當彈出式視窗的排序選擇**依 sws_priority 排序**時，作為 `sws_priority`（−1000000 到 1000000）使用。

規則由上往下依序讀取；多條規則同時適用時，上面的優先。拖曳列左側的把手（⋮⋮）、使用 **↑** 和 **↓** 按鈕，或在把手取得焦點時按 Alt+↑、Alt+↓，都可以調整順序。這個順序就是組態檔案中 `[sws-tag]` 區段的順序，並隨組態檔案同步。設定檔本身的 `color` 和 `sws_priority` 優先於任何規則。

標籤規則表

在彈出式視窗中，每個有規則的標籤都會有一個按鈕。點選後只列出帶有該標籤的設定檔；再點一次則清除篩選。
開啟 **優先使用標籤顏色而非 Profile 的 color**（`prefer_tag_color`）後，符合帶顏色規則的 Profile 即使自己有 `color`，也會使用規則的顏色。適用於所有 Profile 都寫了 `color` 的設定。排序權重不變。

依標籤篩選

### 條件的寫法 {#tag-conditions}

條件寫在標籤名稱下方的欄位，或寫在組態檔案 `[sws-tag]` 區段的 `match` 中。

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` 與帳戶名稱比較。如果剛好是 12 位數字，則與帳戶 ID 比較。
- `Role` 與角色名稱比較。
- 名稱用 `` ` `` 或 `"` 括起來。以逗號分隔多個名稱時，符合其中任一個即可。`*` 代表任意文字，不區分大小寫。
- `&&` 表示且，`||` 表示或，`!` 表示非。可以用括號分組。

條件在指令碼之後生效，只會加上標籤，不會移除其他地方設定的標籤。預設的 `admin`、`poweruser` 與 `readonly` 規則也使用條件。如果您編輯過指令碼，其中原有的標籤處理會照常生效。條件無法表達的選擇，請在指令碼中使用 `arw.tag`。

## 指令碼 {#script}

所有來源都會經過同一個 JavaScript 指令碼，由它轉成設定檔，並決定名稱、顏色、標籤與篩選。系統已安裝預設指令碼，您不必去動它。如果想改動什麼，請在**指令碼**下編輯，並先按**不儲存先試執行**，在您真實的設定上預覽結果。

指令碼及其試跑

型別定義在 [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) 中，並顯示在編輯器旁邊。把該檔案放在指令碼旁邊，您的編輯器就會幫您檢查。

### 調整彈出式視窗

除了 `pipeline`，指令碼還可以宣告兩個選用的函式：

- `controls(context)` 回傳最多 6 個開關與下拉選單，顯示在彈出式視窗的左側欄。它們的狀態只儲存在這個瀏覽器中。
- `visibleProfiles(profiles, context)` 回傳要列出的設定檔及其順序。context 中包含各控制項的狀態、目前分頁的帳戶、已開啟的工作階段，以及現在可以開啟的設定檔名稱。

每次呼叫有 500 ms 的限制。如果函式擲出錯誤、回傳無效的值或太慢，彈出式視窗會在這次開啟時退回預設清單。

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

之後，彈出式視窗仍會套用搜尋、標籤按鈕、「僅在搜尋時列出」的標籤，以及目前頁面的帳戶範圍。

## 實際使用的設定 {#effective-configuration}

設定頁上的**實際使用的設定**會顯示彙整所有來源並經指令碼處理後實際使用的全部設定檔：帳戶、角色、顏色、標籤、來源、您的使用頻率，以及現在是否可以開啟。沒有出現在那裡的設定檔不會在任何地方使用。

可以在表格上方的搜尋欄依名稱或帳戶尋找。標籤按鈕的篩選方式與彈出視窗相同：只保留帶有所有已按下標籤的設定檔。

實際使用的設定
