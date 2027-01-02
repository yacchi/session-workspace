# 自定义列表

## 标签

标签用于给 配置文件 分类。在设置页面的 **标签** 下配置规则之前，标签本身不起任何作用。只有下面的规则中写有条件时，才会根据角色名或账号名添加标签。

### 编写标签

- 在 INI 中，写在 `sws_tags` 里，以逗号分隔。标签长度为 1 到 32 个字符，可使用小写字母、数字、`.`、`_` 和 `-`，并且必须以字母或数字开头。无效的标签会被丢弃并给出警告；最多保留 16 个。
- 在脚本中，`arw.tag(tag, match)` 会把 `tag` 应用到 `match` 选中的每个 配置文件。`match` 可以是 配置文件 名称、用于测试名称的 RegExp，或接收 配置文件 的函数。由其他行设置的标签会保留。

### 标签规则 {#tag-rules}

**标签** 部分是一张表。有规则的标签按规则顺序排在前面，其下是没有规则的标签，每个都有 **添加规则** 按钮。**配置文件** 列是[生效配置](https://yacchi.github.io/session-workspace/zh-CN/customize.html#effective-configuration)中带有该标签的配置文件数量。最多可有 32 条规则。一条规则包含：

- **附加条件**（0.7.0 或更高版本）：自动为符合条件的角色添加标签。留空则不自动添加。请参阅[条件的写法](https://yacchi.github.io/session-workspace/zh-CN/customize.html#tag-conditions)。
- **列出方式**：**始终列出**（默认）或 **仅搜索时列出**。带有“仅搜索时列出”标签的 配置文件，在你搜索或选中该标签之前不会出现在弹出窗口中。
- **颜色**：用于带有该标签、但自身没有 `color` 的 配置文件。
- **排序权重（sws_priority）**：弹出窗口的排序选为 **按 sws_priority** 时，用作 `sws_priority`（−1000000 到 1000000）。

规则从上到下依次读取；多条规则同时适用时，靠上的优先。拖动行左侧的手柄（⋮⋮）、使用 **↑** 和 **↓** 按钮，或在手柄获得焦点时按 Alt+↑、Alt+↓，都可以调整顺序。这个顺序就是配置文件中 `[sws-tag]` 小节的顺序，并随配置文件同步。配置文件自身的 `color` 和 `sws_priority` 优先于任何规则。

标签规则表

在弹出窗口中，每个有规则的标签都会有一个按钮。点击后只列出带有该标签的 配置文件；再次点击则清除筛选。
开启 **优先使用标签颜色而不是 Profile 的 color**（`prefer_tag_color`）后，命中带颜色规则的 Profile 即使自己有 `color`，也会使用规则的颜色。适用于所有 Profile 都写了 `color` 的配置。排序权重不变。

按标签筛选

### 条件的写法 {#tag-conditions}

条件写在标签名下方的输入框中，或写在配置文件 `[sws-tag]` 小节的 `match` 中。

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` 与账号名比较。如果恰好是 12 位数字，则与账号 ID 比较。
- `Role` 与角色名比较。
- 名称用 `` ` `` 或 `"` 括起来。用逗号分隔多个名称时，匹配其中任意一个即可。`*` 代表任意文字，不区分大小写。
- `&&` 表示且，`||` 表示或，`!` 表示非。可以用括号分组。

条件在脚本之后生效，只会添加标签，不会移除其他地方设置的标签。默认的 `admin`、`poweruser` 和 `readonly` 规则也使用条件。如果您编辑过脚本，其中原有的标签处理会照常生效。条件无法表达的选择，请在脚本中使用 `arw.tag`。

## 脚本 {#script}

所有来源都会经过同一个 JavaScript 脚本，由它转换为 配置文件，并决定名称、颜色、标签和筛选。扩展程序已装好默认脚本，你不必去动它。想改动的话，请在 **脚本** 下编辑，并先点击 **试运行（不保存）**，在你真实的配置上预览结果。

脚本及其试运行

类型定义在 [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) 中，也显示在编辑器旁边。把该文件放在脚本旁边，你的编辑器就会替你检查。

### 调整弹出窗口

除了 `pipeline`，脚本还可以声明两个可选函数：

- `controls(context)` 最多返回 6 个开关和下拉选择，显示在弹出窗口的左侧栏。它们的状态只保存在此浏览器中。
- `visibleProfiles(profiles, context)` 返回要列出的 配置文件 及其顺序。context 包含各控件的状态、当前标签页的账号、已打开的会话，以及现在可以打开的 配置文件 名称。

每次调用限时 500 ms。函数抛出错误、返回无效值或太慢时，弹出窗口这次打开会退回默认列表。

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

之后，弹出窗口仍会应用搜索、标签按钮、“仅搜索时列出”的标签，以及当前页面的账号范围。

## 生效的配置 {#effective-configuration}

设置页面上的 **生效配置** 会显示经过所有来源和脚本之后实际在用的全部 配置文件：账号、角色、颜色、标签、来源、你的使用频率，以及现在是否可以打开。没有出现在那里的 配置文件 哪里都不会用到。

可以在表格上方的搜索框中按名称或账号查找。标签按钮的筛选方式与弹出窗口相同：只保留带有所有已按下标签的 配置文件。

生效的配置
