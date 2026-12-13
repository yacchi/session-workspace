import type { ConfigurationCopy } from "../en/configuration";

export const configurationCopyJa: ConfigurationCopy = {
  renewBeforeMinutesLabel: "更新を始める、期限の何分前",
  renewBeforeMinutesHelp:
    "セッションの長さは AWS が決めます。ここで決めるのは、その期限からどれだけ手前で更新するかです。",
  renewalNoticeSecondsLabel: "表示する秒数",
  renewalNoticeSecondsHelp: "0 にすると、押して消すまで残ります。",
  autoRefreshLabel: "自動 Fetch の間隔",
  autoRefreshHelp:
    "設定がどれだけ古くなってよいかを、すべての Provider に共通で指定します。",
  autoRefreshDetail:
    "実際の Fetch は、AWS Console のタブを開いたとき・ポップアップを開いたとき・設定ページを開いたときに、期限を過ぎている Provider だけを対象に行います。誰も使っていない間は Fetch しません。",
  autoRefreshNames: {
    "0": "しない",
    "15": "15 分",
    "60": "1 時間",
    "360": "6 時間",
    "1440": "24 時間",
  },
  effectiveIntro:
    "有効な Provider と手動設定をスクリプトにかけた結果、いま実際に使われている Profile の一覧です。ここに出ていない Profile は、どこにも使われていません。",
  effectiveRefresh: "最新の状態に更新",
  effectiveEmpty:
    "有効な設定がまだありません。Provider から Fetch するか、手動設定を有効化してください。",
  effectiveRevision: (revision: string) => `設定リビジョン ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `切り替えに使える Profile ${usable} 件 / 全 ${total} 件`,
  effectiveNotSwitchable:
    "切り替えに使える Profile が 1 件もありません。この設定ではロールを切り替えられません。",
  effectiveFilter: "Profile を絞り込む",
  effectiveColumnsSummary: "表示する列",
  effectiveFilterHelp:
    "Profile 名・アカウント・ロール名・Provider 名・タグで絞り込みます。空白で区切るとすべてを含むものだけが残ります。",
  effectiveFilterEmpty: "条件に一致する Profile はありません。",
  effectiveNoProfiles:
    "スクリプトを通した結果、Profile が一つも残りませんでした。取得した内容か、スクリプトの絞り込み条件を確認してください。",
  columnProfile: "Profile",
  columnDisplay: "表示名",
  columnAccountRole: "アカウント / ロール",
  columnAccountName: "アカウント名",
  columnColor: "color",
  columnTags: "タグ",
  columnOrigin: "出どころ",
  columnRenew: "自動更新",
  columnUses: "利用回数",
  columnUsesHelp: "この端末で popup から切り替えた回数",
  columnUsable: "使用可否",
  effectiveOriginManual: "手動設定",
  effectiveOriginDerived: "スクリプトが生成",
  effectiveOriginMultiple: (names: string) => `複数の Provider: ${names}`,
  effectiveOriginUnknown: (id: string) => `不明な Provider (${id})`,
  effectiveRenewOn: "有効",
  effectiveRenewOff: "無効",
  effectiveUsable: "使用可",
  effectiveUnusable: "使用不可",
  effectiveBase: "元になる Profile（切り替え対象ではありません）",
  effectiveSortBy: (column: string) => `${column} でソート`,
  effectiveResizeColumn: (column: string) => `${column} の列の幅`,
  effectiveResetWidths: "列の幅を自動に戻す",
  effectiveShowAll: (shown: string, total: string) =>
    `${shown} 件を表示中。${total} 件すべてを表示`,
  effectiveNoColor: "color の指定なし",
  effectiveColorOwn: "Profile 自身",
  effectiveFromTag: (tag: string) => `タグ ${tag} から`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}（タグ ${tag} から）`,
  effectiveNoAccountName: "アカウント名なし",
  effectiveNoDisplayName: "表示名なし",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Profile に紐づかない指摘",
  effectiveFailed: "実際に使われる設定を読み取れませんでした。",
  scriptSavedWithProvider:
    "取得したものと手動設定を切り替え用の Profile に変換し、ポップアップの操作と一覧の見せ方も決める JavaScript です。変換は pipeline が受け持ち、すべての取得内容が pipeline を通るため、色づけ・絞り込み・表示名の変更はすべてここで行います。ポップアップの操作と一覧は controls と visibleProfiles で決めます（どちらも省略できます）。Provider ごとではなく、すべての Provider で共有されます。既定のスクリプトが最初から入っています。",
  manualHelp:
    "INI を貼り付けて有効化します。AESR 形式の INI もそのまま貼れます。これは Provider の 1 つではなく、Provider とは別にいつでも使える設定です。有効な Provider があっても、ここで貼り付けた設定は Provider の内容と一緒にスクリプトにかけられ、実際に使われる設定に含まれます。",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "設定を有効化",
  manualDiagnosticLine: (line: string) => `${line} 行目:`,
  manualValidating: "設定を検証しています…",
  manualActivated: "設定を有効化しました。",
  manualRejected: "設定は拒否されました。",
  manualNoUsableProfile:
    "有効にできる Profile がありません。[sso-session] だけでは有効にできないので、それを使う [profile …] を 1 つ書いてください。",
  manualFailed: "設定の有効化に失敗しました。",
  fieldInvalid: (label: string) => `${label} の値が不正です。`,
  originsRevoked:
    "サインインは有効ですが、AWS への通信が許可されていません。Connect を押して許可し直してください。",
  notConnectedYet:
    "まだ接続していません。Connect を押すと、AWS への通信の許可とサインインを求めます。",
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
    "設定をこのブラウザだけに保存するか、Chrome sync でほかの端末にも引き継ぐかを選びます。保存先はこのブラウザごとの設定で、同期の対象にはなりません。",
  storageSynced:
    "同期されるもの: Provider の定義、表示設定、手動設定 (INI)、スクリプト。",
  storageNotSynced:
    "同期されないもの: 認証の実行状態（アクセストークン、OIDC クライアントシークレット、AWS 一時認証情報）、診断ログ、セッション一覧、進行中の遷移、自動更新の実行状態、承認ウィンドウの位置、設定ページで最後に開いていた項目、S3 から取得した有効な設定（Provider の定義から再取得できます）。",
  storageMode: "保存先",
  storageModeNames: {
    local: "このブラウザのみ",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "「Chrome sync」にすると、同じ Chrome プロファイルでサインインしたほかの端末にも設定が引き継がれます。",
  storageApply: "保存先を変更",
  storageSwitchedToSync:
    "Chrome sync に切り替えました。現在の設定を同期にアップロードしました。",
  storageSwitchedToLocal:
    "このブラウザのみに切り替えました。同期側の値をこのブラウザにコピーし、以降は同期に書き込みません。ほかの端末が使い続けられるよう、同期側のデータは削除していません。",
  storageSwitchFailed: "保存先の変更に失敗しました。",
  storageBudgetTitle: "同期の使用量",
  storageBudgetItem: "項目",
  storageBudgetSize: "圧縮後のサイズ",
  storageBudgetState: "状態",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `合計 ${used} / ${budget}（Chrome sync の上限 ${quota}）`,
  storageItemNames: {
    "configuration.manualIni": "手動設定 (INI)",
    "configuration.script": "スクリプト",
    "configuration.provider.settings": "Provider の定義",
    "settings.ui": "表示設定",
  },
  storageStateNames: {
    synced: "同期中",
    "local-mode": "このブラウザのみ",
    pending: "まだ同期に書き込めていません（容量の問題ではありません）",
    "too-large": "大きすぎるため同期していません",
    "quota-exceeded": "空き容量不足のため同期していません",
    absent: "未設定",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `同期領域の空きがないため同期していません（合計 ${used} / ${budget}）。使用しているのは ${filled} です。`,
  storageQuotaNothingStored:
    "同期されている項目はありません（ほかの拡張機能や端末の書き込みが同期領域を使っています）",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `同期できなかった項目があります。このブラウザにのみ保存されています: ${detail}`,
  storageRemoteChanged:
    "ほかの端末で設定が変更されたため、この画面を最新の内容に更新しました。",
  storageLocalTitle: "この端末だけに保存されているもの",
  storageLocalSource: "取得した Source データ",
  storageLocalCache: "スクリプト実行後の設定（キャッシュ）",
  storageLastRun: (when: string) => `最後にスクリプトを実行した日時: ${when}`,
  storageNeverRun: "まだスクリプトを実行していません。",
  storageCacheStale: (code: string, when: string) =>
    `${when} 以降、スクリプトが失敗しています (${code})。表示中の設定は最後に成功したときのものです。`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit}（${percent}%）`,
  scriptSave: "保存",
  scriptUnsaved: "未保存の変更があります。保存するまで有効になりません。",
  scriptSaveNeedsTrial:
    "「保存せずに試す」はこの端末の実データでスクリプトを走らせ、結果だけを表示します（何も保存しません）。成功すると保存できるようになります。",
  scriptRestoreDefault: "既定のスクリプトに戻す",
  scriptRestoreDefaultHelp:
    "編集内容を破棄し、拡張機能に同梱された既定のスクリプトに戻します。",
  scriptRestoreConfirm:
    "編集中の内容を破棄して既定のスクリプトに戻します。よろしいですか。",
  scriptIsDefault: "いまは既定のスクリプトのままです。",
  scriptTypesTitle: "型リファレンス",
  scriptTypesHelp:
    "スクリプトが受け取る Source と、返す Profile の形です。拡張機能が同梱しているファイルそのままなので、手元にコピーすればエディタの補完にも使えます。",
  scriptTypesFile: (path: string) => `収録場所: ${path}`,
  assistantEntry: "AI と書く",
  assistantTarget: (name: string) => `依頼の対象: ${name}`,
  aiMessageHelp:
    "「AI エージェントに頼む」を押すと、エージェントに貼る依頼文が一つコピーされ、このページがエージェントからの問い合わせに答えます。エージェントは今の設定を読み、何を変えたいかを具体例を挙げて私に尋ねます。その問いに答えてください。エージェントにできるのは、手動設定とスクリプトの案の検査・プレビュー、提案の表示、Provider の取得し直しです。「AI に採用も任せる」がオンのときに限り、自分の提案を採用することもできます。それ以外では、提案は私が採用するまで保存も有効化もされません。「メッセージをコピー」は、型・いまのスクリプト・入力の形を添えたメッセージだけをコピーします。Claude Code や claude.ai などの AI に貼ってください。",
  aiMessageIncludeValues: "入力の実際の値を含める",
  aiMessageValuesOff:
    "含めるのは Source の種類と件数、手動設定と実際に使われる設定の形と件数だけです。キー名は、よく知られたキー（AWS の設定キーとこの拡張機能のキー）だけを含め、ほかのキーは名前を出さずに数だけを数えます。Profile 名と値、プレビューの失敗の詳細、診断の文は入りません。エージェントに返すプレビューの結果とコンテキストも同じ範囲です。いまのスクリプトは書いたとおりに入ります。コピーしたメッセージと返す結果は、貼った先の外部サービスへ渡ります。",
  aiMessageValuesOn:
    "アカウント ID・ロール名・start URL・Profile 名などの実際の値と手動設定の本文がメッセージに入り、エージェントに返す結果にも入ります。コピーしたメッセージと返す結果は、貼った先の外部サービスへ渡ります。",
  aiMessageCopy: "メッセージをコピー",
  aiMessageCopied: "メッセージをコピーしました。",
  aiMessageCopyFailed: "コピーできませんでした。",
  aiAgentButton: "AI エージェントに頼む",
  aiAgentStop: "停止",
  aiAgentWaiting:
    "待機中: 依頼文をコピーしました。AI エージェントに貼ってください。（AI が橋渡し（serve）を起動するまで、コンソールに接続の失敗が出ますが正常です。）",
  aiAgentConnected: (kind: string) => `接続中。最後の依頼: ${kind}`,
  aiAgentIdle:
    "橋渡し（serve）につながらなくなりました。AI に serve が動いているか確かめてもらい、止まっていれば起動し直してもらってください。",
  aiAgentKinds: {
    context: "設定と入力の形の取得",
    inspect: "入力の調査",
    preview: "プレビュー",
    refresh: "Provider の取得し直し",
    apply: "採用",
  },
  aiAgentStopped: "停止しました。",
  aiAgentExpired: (minutes: number) =>
    `最後のやり取りから ${minutes} 分たったので終わりました。「待ち受けを再開」を押してください。`,
  aiAgentReplaced: "新しい依頼に置き換えました。",
  aiAgentResume: "待ち受けを再開",
  aiAgentResumed: "待ち受けを再開しました。",
  aiAgentReloaded:
    "このページを読み込み直したので、いまは待ち受けていません。「待ち受けを再開」を押すと、同じ依頼文のまま続けられます。依頼文を貼り直す必要はありません。",
  aiAgentRefused:
    "このポートで答えたプログラムが、このページを拒否したか、この依頼文の橋渡しであることを示せませんでした。古い依頼文の橋渡しか、別のプログラムかもしれません。AI に新しい依頼文を渡すか、AI が使っている依頼文が最新か確かめてください。",
  aiAgentCopyFailed:
    "依頼文をコピーできなかったので、エージェントは待ち受けていません。",
  aiAgentPendingTitle: "AI の提案（まだ採用していません）",
  aiAgentPendingNote:
    "採用すると、手動設定は有効化し、設定と Provider は保存し、スクリプトは保存します（いつもの保存と同じ検査を通ります）。Provider の採用では、Source へのアクセスの許可を求めることがあります。まとめて採用するときは、手動設定・設定・Provider・スクリプトの順です。",
  aiProposalItems: {
    manualIni: "手動設定",
    settings: "設定",
    providers: "Provider",
    script: "スクリプト",
  },
  aiProposalDiff: (item: string) =>
    `${item}: いまのエディタとの違い（追加は +、削除は -）`,
  aiPlanDiff: (item: string) =>
    `${item}: いまの値との違い（追加は +、変更は ~、削除は -）`,
  aiSettingsNone: "変わる設定はありません。",
  aiProvidersNone: "Provider の追加・削除・変更はありません。",
  aiProvidersEffect:
    "採用して取得し直すまで、実際に使われる設定は変わりません。取得は採用では行いません。",
  aiPlanFailed: (code: string) => `検査に通りませんでした: ${code}`,
  aiPlanUnavailable: "いまの値との違いを計算できませんでした。",
  aiProposalSame: "いまのエディタと同じ内容です。",
  aiEffectiveTitle: "実際に使われる設定の変化",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profile ${before.profileCount} → ${after.profileCount} 件（使えるもの ${before.usableCount} → ${after.usableCount} 件）`,
  aiEffectiveNone: "Profile の増減と変更はありません。",
  aiEffectiveUnavailable: "変化を計算できませんでした。",
  aiAdoptItem: {
    manualIni: "手動設定を採用",
    settings: "設定を採用",
    providers: "Provider を採用",
    script: "スクリプトを採用",
  },
  aiAdoptAll: "まとめて採用",
  aiAdopting: "採用しています…",
  aiAdopted: (item: string) => `${item}を採用しました。`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item}は採用できませんでした: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `手動設定を採用できなかったので、${item}は採用しませんでした。`,
  aiAgentDiscard: "破棄",
  aiSignInRequest: (name: string) =>
    `AI が「${name}」を取り直すため、サインインを待っています。`,
  aiSignInButton: "サインイン",
  aiDelegateLabel: "AI に採用も任せる",
  aiDelegateNote:
    "オンの間、AI は提案を私の確認なしで採用できます。新しい許可が要る Provider は採用せず、保留にします。Provider の追加と削除、読み込み先の変更（種類・Source・S3 の場所・IAM Identity Center インスタンス・エンドポイント）は AI が採用することはなく、私が採用するまで保留にします。接続が終わるか切れるとオフに戻り、保存しません。",
  aiAgentActed: (message: string) => `AI が実行しました: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item}はまだ許可していないアクセスが要るので、採用せず保留にしました。「Provider を採用」を押してください。`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}は Provider の追加・削除・読み込み先の変更を含み、これは AI に任せず自分で採用するものなので、保留にしました。「Provider を採用」を押してください。`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `AI が Provider を取得し直しました（${total} 件中 ${succeeded} 件が成功）。`,
  previewRun: "保存せずに試す",
  previewResultsTitle: "試し実行の結果",
  previewNoProfiles:
    "この実行では Profile が一つも生成されませんでした。スクリプトの絞り込み条件か、取得しているデータを確認してください。",
  previewRunning: "プレビューを実行しています…",
  previewNotSaved:
    "これはプレビューです。スクリプトは保存しておらず、いま有効な設定・キャッシュ・取得状態のいずれも変更していません。",
  previewSucceeded: "プレビューを実行しました（保存はしていません）。",
  previewFailed: "プレビューは失敗しました（保存はしていません）。",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `サンドボックスの報告: ${detail}`,
  previewNoDetail: "サンドボックスからの追加情報はありません。",
  previewSources: (names: string) => `対象にした Source: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "明示的な操作が必要です。",
    SCRIPT_SYNTAX_INVALID:
      "スクリプトを関数として読み込めませんでした（構文エラー）。",
    SCRIPT_IMPORT_UNSUPPORTED: "import / eval / Function は使えません。",
    SCRIPT_INPUT_OVERSIZED: "入力が上限を超えています。",
    SCRIPT_OUTPUT_INVALID: "返された結果の形式が不正です。",
    SCRIPT_OUTPUT_OVERSIZED: "返された結果が大きすぎます。",
    SCRIPT_NONDETERMINISTIC:
      "同じ入力で結果が変わりました（毎回同じ結果になる必要があります）。",
    SCRIPT_TIMEOUT:
      "実行時間の上限（2 秒）を超えたため中断しました。無限ループや重い処理がないか確認してください。",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "サンドボックスを用意できず、実行が始まりませんでした。",
    SCRIPT_HOST_UNAVAILABLE:
      "変換を実行するページを用意できず、実行が始まりませんでした。",
    SCRIPT_MESSAGE_INVALID: "サンドボックスとの通信が不正でした。",
    SCRIPT_CONTRACT_MISMATCH:
      "第 1 引数は Source の配列です。sources[i].text を読んでください。",
    SCRIPT_SAMPLE_FAILED: "サンプル入力での実行に失敗しました。",
    SCRIPT_RESULT_INVALID:
      "実行中に例外が発生したか、結果が設定として読み取れませんでした。",
    CONFIGURATION_CHANGED: "実行中に有効な設定が変わりました。",
    CONFIRMATION_REQUIRED: "確認が必要です。",
    SCRIPT_SOURCE_MISSING:
      "この端末に取得済みデータがありません。先に Provider から Fetch してください。",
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
      "AWS access portal のサインインを確認できませんでした。サインインしてから、もう一度押してください。",
    PORTAL_WINDOW_REFUSED: "AWS access portal の窓を開けませんでした。",
    PORTAL_API_BROKEN:
      "AWS access portal の API が想定と違う応答を返しました（AWS 側の変更の可能性があります）。設定ページで一時的に OIDC の方式へ切り替えられます。",
  },
};
