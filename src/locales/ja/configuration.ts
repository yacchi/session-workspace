import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyJa: ConfigurationCopy = {
  renewBeforeMinutesLabel: "期限の何分前に更新するか",
  renewBeforeMinutesHelp: "AWS が決める期限の何分前に更新するかです。",
  effectiveIntro:
    "有効な Provider と設定ファイルをスクリプトにかけた結果の Profile です。ここにない Profile は使われません。",
  effectiveRefresh: "最新の状態に更新",
  effectiveEmpty:
    "有効な設定がまだありません。Provider から Fetch するか、設定ファイルを有効化してください。",
  effectiveRevision: (revision: string) => `設定リビジョン ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `切り替えに使える Profile ${usable} 件 / 全 ${total} 件`,
  effectiveNotSwitchable:
    "切り替えに使える Profile がありません。この設定ではロールを切り替えられません。",
  effectiveFilter: "Profile を絞り込む",
  effectiveColumnsSummary: "表示する列",
  effectiveFilterPlaceholder: "名前・アカウント・ロール・Provider・タグ",
  effectiveFilterEmpty: "条件に一致する Profile はありません。",
  effectiveNoProfiles:
    "スクリプトの結果、Profile が 1 つも残りませんでした。Fetch した内容か、スクリプトの絞り込みを確認してください。",
  columnProfile: "Profile",
  columnDisplay: "表示名",
  columnAccountRole: "アカウント / ロール",
  columnAccountName: "アカウント名",
  columnColor: "color",
  columnTags: "タグ",
  columnOrigin: "提供元",
  columnRenew: "自動更新",
  columnUses: "利用回数",
  columnUsesHelp: "この端末のポップアップから切り替えた回数",
  columnUsable: "使用可否",
  effectiveOriginManual: "設定ファイル",
  effectiveOriginDerived: "スクリプトが生成",
  effectiveOriginMultiple: (names: string) => `複数の Provider: ${names}`,
  effectiveOriginUnknown: (id: string) => `不明な Provider (${id})`,
  effectiveRenewOn: "有効",
  effectiveRenewOff: "無効",
  effectiveUsable: "使用可",
  effectiveUnusable: "使用不可",
  effectiveBase: "元になる Profile（切り替え先ではありません）",
  effectiveSortBy: (column: string) => `${column} でソート`,
  effectiveResizeColumn: (column: string) => `${column} の列の幅`,
  effectiveResetWidths: "列の幅を自動に戻す",
  effectiveShowAll: (shown: string, total: string) =>
    `${shown} 件を表示中。${total} 件すべてを表示`,
  effectiveNoColor: "color の指定なし",
  effectiveColorOwn: "Profile で指定",
  effectiveFromTag: (tag: string) => `タグ ${tag} から`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（タグ ${tag} から）`,
  effectiveNoAccountName: "アカウント名なし",
  effectiveNoDisplayName: "表示名なし",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Profile に関係しない診断",
  effectiveFailed: "実際に使われる設定を読み取れませんでした。",
  scriptSavedWithProvider:
    "Fetch した内容と設定ファイルから Profile を作り、ポップアップの表示を決める JavaScript です。色・絞り込み・表示名はここで変えます。",
  manualIntro:
    "既定から変えた設定、IAM Identity Center の Provider、タグの規則を INI で書いたものです。",
  manualHelp:
    "INI で書きます（AESR 形式も可）。有効にすると他の欄と相互に反映されます。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "設定を有効化",
  manualDiagnosticLine: (line: string) => `${line} 行目:`,
  manualValidating: "設定を検証しています…",
  manualActivated: "設定を有効化しました。",
  saveRefusedUpdateRequired:
    "新しい版の拡張機能が書いた設定があるため、保存できません。拡張機能を更新してください。",
  manualRejected: "設定に誤りがあるため、有効化しませんでした。",
  manualNoUsableProfile:
    "有効にできる Profile がありません。[sso-session] だけでは有効にできないので、それを使う [profile …] を 1 つ書いてください。",
  manualFailed: "設定の有効化に失敗しました。",
  fieldInvalid: (label: string) => `${label} の値が不正です。`,
  originsRevoked:
    "サインインしていますが、AWS への通信が許可されていません。Connect を押して、もう一度許可してください。",
  notConnectedYet:
    "まだ接続していません。Connect を押して、AWS への通信を許可し、サインインしてください。",
  diagnosticsTitle: "診断ログ",
  diagnosticsClear: "診断ログを消去",
  diagnosticsRefresh: "診断ログを更新",
  diagnosticsEmpty: "診断ログはありません。",
  rejectionTitle: "拒否された設定の詳細",
  rejectionEmpty: "拒否された設定はありません。",
  severityLabel: (severity: string) =>
    ({ error: "エラー", warning: "警告", info: "情報" })[
      severity.toLowerCase()
    ] ?? "診断",
  sectionStorage: "設定の同期",
  storageIntro:
    "設定をこのブラウザだけに保存するか、Chrome sync でほかの端末にも同期するかを選びます。",
  storageMode: "保存先",
  storageModeHelp: "この選択自体は同期されません。",
  storageModeNames: {
    local: "このブラウザのみ",
    sync: "Chrome sync",
  },
  storageApply: "保存先を変更",
  storageSwitchedToSync: "Chrome sync に切り替え、いまの設定を同期しました。",
  storageSwitchedToLocal:
    "このブラウザのみに切り替えました。同期されていた設定をこのブラウザにコピーしました。ほかの端末で使えるよう、同期側の設定は残してあります。",
  storageSwitchFailed: "保存先の変更に失敗しました。",
  storageBudgetTitle: "同期の使用量",
  storageBudgetItem: "項目",
  storageBudgetSize: "圧縮後のサイズ",
  storageBudgetState: "状態",
  storageBudgetTotal: (used: string, budget: string) =>
    `合計 ${used} / ${budget}`,
  storageItemNames: {
    "configuration.manualIni": "設定ファイル",
    "configuration.script": "スクリプト",
  },
  storageStateNames: {
    synced: "同期中",
    "local-mode": "このブラウザのみ",
    pending: "まだ同期していません（容量不足ではありません）",
    "quota-exceeded": "同期の空き容量が足りないため同期していません",
    "update-required":
      "新しい版の拡張機能が書いたデータがあります。拡張機能を更新してください。",
    absent: "未設定",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同期の空き容量が足りないため同期していません（合計 ${used} / ${budget}）。使っているのは ${filled} です。`,
  storageQuotaNothingStored:
    "この拡張機能の項目以外（ほかの拡張機能や端末の書き込み）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `同期できなかった項目は、このブラウザにだけ保存しています: ${detail}`,
  storageRemoteChanged:
    "ほかの端末で設定が変わったため、この画面を更新しました。",
  storageLocalTitle: "この端末だけに保存されているもの",
  storageLocalSource: "取得した Source データ",
  storageLocalCache: "スクリプトにかけた後の設定（キャッシュ）",
  storageLastRun: (when: string) => `最後にスクリプトを実行した日時: ${when}`,
  storageNeverRun: "まだスクリプトを実行していません。",
  storageCacheStale: (code: string, when: string) =>
    `${when} からスクリプトが失敗しています (${code})。最後に成功したときの設定を使っています。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "保存",
  scriptUnsaved: "保存していない変更があります。保存するまで反映されません。",
  scriptSaveNeedsTrial:
    "先に「保存せずに試す」を押してください。この端末のデータで試して成功すると、保存できるようになります。",
  scriptRestoreDefault: "既定のスクリプトに戻す",
  scriptRestoreDefaultHelp: "編集内容を破棄して、既定のスクリプトに戻します。",
  scriptRestoreConfirm:
    "編集中の内容を破棄して、既定のスクリプトに戻しますか？",
  scriptIsDefault: "既定のスクリプトから変更していません。",
  scriptTypesTitle: "型リファレンス",
  scriptTypesHelp:
    "スクリプトの入出力の型です。コピーするとエディタで補完が効きます。",
  scriptTypesFile: (path: string) => `同梱のファイル: ${path}`,
  assistantEntry: "AI で書く",
  assistantTarget: (name: string) => `依頼の対象: ${name}`,
  aiMessageHelp: "依頼文をコピーして AI エージェントに貼ります。",
  aiMessageIncludeValues: "入力の実際の値を含める",
  aiMessageValuesOff:
    "実際の値は含めません。貼り付け先の外部サービスに渡ります。",
  aiMessageValuesOn:
    "アカウント ID・Profile 名などの実際の値も貼り付け先に渡ります。",
  aiMessageCopy: "メッセージをコピー",
  aiMessageCopied: "メッセージをコピーしました。",
  aiMessageCopyFailed: "コピーできませんでした。",
  aiAgentButton: "AI エージェントに頼む",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "依頼文をコピーしました。AI エージェントに貼ってください。エージェントがブリッジを起動するまで、デベロッパー ツールのコンソールに接続エラーが出ますが、問題ありません。",
  aiAgentConnected: (kind: string) => `接続中。最後の依頼: ${kind}`,
  aiAgentIdle:
    "ブリッジにつながらなくなりました。ブリッジが動いているか AI エージェントに確かめてもらい、止まっていれば起動し直すよう頼んでください。",
  aiAgentKinds: {
    context: "設定と入力の形の読み取り",
    inspect: "入力の調査",
    preview: "プレビュー",
    refresh: "Provider の取得し直し",
    apply: "採用",
  },
  aiAgentStopped: "停止しました。",
  aiAgentExpired: (minutes: number) =>
    `${minutes} 分間やり取りがなかったため、待ち受けを終了しました。続けるには「待ち受けを再開」を押してください。`,
  aiAgentReplaced: "新しい依頼に置き換えました。",
  aiAgentResume: "待ち受けを再開",
  aiAgentResumed: "待ち受けを再開しました。",
  aiAgentReloaded:
    "ページを再読み込みしたため、待ち受けが止まっています。「待ち受けを再開」を押すと、同じ依頼文のまま続けられます。",
  aiAgentRefused:
    "このポートで応答したプログラムを、この依頼文のブリッジと確認できませんでした。古い依頼文のブリッジか、別のプログラムかもしれません。AI エージェントに新しい依頼文を渡すか、エージェントが使っている依頼文が最新か確かめてください。",
  aiAgentCopyFailed:
    "依頼文をコピーできなかったため、待ち受けを始めませんでした。",
  aiAgentPendingTitle: "AI の提案（未採用）",
  aiAgentPendingNote:
    "採用すると保存され、自分で保存するときと同じ検査を通ります。",
  aiProposalItems: {
    manualIni: "設定ファイル",
    script: "スクリプト",
  },
  aiProposalDiff: (item: string) =>
    `${item}: いまのエディタとの違い（追加は +、削除は -）`,
  aiProposalSame: "いまのエディタと同じ内容です。",
  aiEffectiveTitle: "実際に使われる設定の変化",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount} 件（使えるもの ${before.usableCount} → ${after.usableCount} 件）`,
  aiEffectiveNone: "Profile の追加・削除・変更はありません。",
  aiEffectiveUnavailable: "変化を計算できませんでした。",
  aiAdoptItem: {
    manualIni: "設定ファイルを採用",
    script: "スクリプトを採用",
  },
  aiAdoptAll: "まとめて採用",
  aiAdopting: "採用しています…",
  aiAdopted: (item: string) => `${item}を採用しました。`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item}は採用できませんでした: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `設定ファイルを採用できなかったので、${item}は採用しませんでした。`,
  aiAgentDiscard: "破棄",
  aiSignInRequest: (name: string) =>
    `AI が「${name}」を取得し直すため、サインインを待っています。`,
  aiSignInButton: "サインイン",
  aiDelegateLabel: "AI に採用も任せる",
  aiDelegateNote:
    "オンの間、AI は確認なしで採用できます。接続が切れるとオフに戻り、保存されません。",
  aiAgentActed: (message: string) => `AI が実行しました: ${message}`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI が Provider を取得し直しました（${total} 件中 ${succeeded} 件が成功）。`,
  previewRun: "保存せずに試す",
  previewResultsTitle: "試し実行の結果",
  previewNoProfiles:
    "Profile が 1 件も作られませんでした。スクリプトの絞り込み条件か、取得したデータを確認してください。",
  previewRunning: "プレビューを実行しています…",
  previewNotSaved:
    "プレビューなので、スクリプトは保存していません。いま使われている設定も変わっていません。",
  previewSucceeded: "プレビューを実行しました（保存はしていません）。",
  previewFailed: "プレビューに失敗しました（保存はしていません）。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `詳細: ${detail}`,
  previewNoDetail: "詳細はありません。",
  previewSources: (names: string) => `使った Source: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "自分で操作して実行してください。",
    SCRIPT_SYNTAX_INVALID:
      "構文エラーのため、スクリプトを読み込めませんでした。",
    SCRIPT_IMPORT_UNSUPPORTED: "import / eval / Function は使えません。",
    SCRIPT_INPUT_OVERSIZED: "入力が大きすぎます。",
    SCRIPT_OUTPUT_INVALID: "スクリプトが返した値の形式が正しくありません。",
    SCRIPT_OUTPUT_OVERSIZED: "スクリプトが返した値が大きすぎます。",
    SCRIPT_NONDETERMINISTIC:
      "同じ入力で結果が変わりました。毎回同じ結果を返すようにしてください。",
    SCRIPT_TIMEOUT:
      "2 秒以内に終わらなかったため、中断しました。無限ループや重い処理がないか確認してください。",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "スクリプトの実行環境を用意できず、実行できませんでした。",
    SCRIPT_HOST_UNAVAILABLE:
      "スクリプトを実行するページを用意できず、実行できませんでした。",
    SCRIPT_MESSAGE_INVALID: "スクリプトの実行環境から不正な応答が返りました。",
    SCRIPT_CONTRACT_MISMATCH:
      "第 1 引数は Source の配列です。sources[i].text を読んでください。",
    SCRIPT_SAMPLE_FAILED: "サンプル入力での実行に失敗しました。",
    SCRIPT_RESULT_INVALID:
      "スクリプトで例外が発生したか、結果を設定として読み取れませんでした。",
    CONFIGURATION_CHANGED:
      "実行中に、使われている設定が変わりました。もう一度お試しください。",
    CONFIRMATION_REQUIRED: "確認が必要です。",
    SCRIPT_SOURCE_MISSING:
      "この端末には、まだ取得したデータがありません。先に Provider で Fetch してください。",
  } as Record<string, string>,
  save: "Provider を保存",
  connect: "Connect",
  reconnect: "再接続",
  fetch: "Fetch",
  disconnect: "Disconnect",
  retryStatus: "再読み込み",
  script: "スクリプト",
  preview: "サンプルをプレビュー",
  confirm: "確認して保存",
  loading: "処理中…",
  success: "完了しました。",
  empty: "変更はありません。",
  cancelled: "キャンセルしました。",
  failure: "処理に失敗しました。",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "AWS アクセスポータルへのサインインを確認できませんでした。サインインしてから、もう一度押してください。",
    PORTAL_WINDOW_REFUSED:
      "AWS アクセスポータルのウィンドウを開けませんでした。",
    PORTAL_API_BROKEN:
      "AWS アクセスポータルから想定外の応答が返りました。設定ページで、一時的に OIDC の方式へ切り替えられます。",
  },
};
