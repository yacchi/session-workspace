import { networkDeadline } from "../domain/network-deadline";
import {
  PROJECT_PROVIDER_NAME,
  isProjectSignedOut,
} from "../domain/project-entry";
import {
  validateProviderIntegrationResponse,
  type ProviderIntegrationRequest,
  type ProviderIntegrationResponse,
  type ProviderRefreshSummary,
} from "../shared/provider-integration-messages";
import type { AutoRefreshIntervalMinutes } from "../domain/provider-refresh";
import {
  MAX_PROVIDER_NAME_LENGTH,
  canonicalProviderSourceKinds,
  generateProviderEntryId,
  providerEntrySourceKinds,
  type ProviderEntry,
  type ProviderEntryKind,
  type ProviderSourceKind,
  type SelectableProviderSourceKind,
} from "../domain/provider-integration";
import type { SignedInUser } from "../domain/identity-center-authorization";
import type { ProviderAuthState } from "../domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import type { Diagnostic } from "../domain/diagnostics";
import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
  type AwsCredentialDeployment,
  type ProviderFetchIdentity,
} from "../domain/identity-center-authorization";
import {
  exactS3ObjectUrl,
  exactS3PermissionOrigin,
  isCommercialAwsRegion,
  isDnsCompatibleS3Bucket,
  isExactS3Key,
} from "../domain/s3-configuration";
import type {
  SyncBudgetItem,
  SyncItemState,
  SyncableStorageKey,
} from "../domain/sync-storage";
import type { LifecycleLocale } from "./lifecycle-view-controller";

export type ProviderUiLocale = LifecycleLocale;
export type { ProviderEntry, ProviderEntryKind };

export const providerCopy = (locale: ProviderUiLocale) =>
  locale === "ja"
    ? {
        select: "操作する Provider",
        selectHelp:
          "Connect・Fetch・Disconnect の対象になる Provider を選びます。",
        kindNames: {
          s3: "IAM Identity Center",
          loopback: "ローカルサービス",
          project: "AWS のプロジェクト（Builder ID）",
        },
        projectProviderName: "AWS のプロジェクト",
        sourceKindNames: {
          "identity-center": "Identity Center API（アカウントとロールの一覧）",
          s3: "S3 オブジェクト",
          loopback: "ローカルサービス",
          project: "プロジェクトの一覧",
        },
        sourceKindHelp: {
          "identity-center":
            "この接続が認証している IAM Identity Center から、割り当て済みのアカウントとロールを読み取ります。この Source 固有の設定はありません。",
          s3: "S3 上の設定オブジェクトを 1 件読み取ります。読み取る位置はこの下で指定します。",
        },
        authStateNames: {
          connected: "接続済み",
          expired: "期限切れ",
          "not-connected": "未接続",
          unreachable: "到達不可",
        },
        providersIntro:
          "設定を取得する Provider を一覧で管理します。有効な Provider はそれぞれ 1 件の Source としてスクリプトに渡されます。手動設定は Provider ではなく、メニューの独立した項目です。",
        providersEmpty: "Provider はまだありません。",
        providersUnreadable:
          "Provider の一覧を読み込めませんでした。設定は消えていません。",
        providersNone: "Provider が設定されていません。",
        providerAdd: "Provider を追加",
        providerRemove: "削除",
        providerRemoveTitle: "Provider の削除",
        providerRemoveConfirm: (name: string) =>
          `Provider「${name}」を削除します。この Provider の認証状態と取得済みデータも削除されます。よろしいですか?`,
        rowDetails: "詳細",
        rowEnable: "有効にする",
        rowRunning: "実行中",
        rowSignIn: "サインイン",
        listStatusScope: "Provider 一覧:",
        refreshAll: "すべて Fetch",
        refreshAllHelp:
          "有効な Provider すべてから取得し直し、スクリプトをもう一度実行します。Provider ごとの結果はそれぞれの行に表示します。",
        refreshRunning: "Fetch しています…",
        refreshSkipped: "無効のため対象外です。",
        refreshNone:
          "有効な Provider がありません。先にどれか 1 件を有効にしてください。",
        refreshSummary: (result: {
          ok: number;
          failed: number;
          skipped: number;
        }): string => {
          const attempted = result.ok + result.failed;
          const parts = [
            `有効な Provider ${attempted} 件のうち ${result.ok} 件を取得しました。`,
          ];
          if (result.failed > 0)
            parts.push(
              `${result.failed} 件が失敗しました（結果は各行に表示）。`,
            );
          if (result.skipped > 0)
            parts.push(`無効な Provider ${result.skipped} 件は対象外です。`);
          return parts.join("");
        },
        detailsEdit: "設定を編集",
        detailsClose: "閉じる",
        discardTitle: "編集の破棄",
        discardMessage:
          "保存していない変更があります。破棄して詳細に戻りますか?",
        discardKeep: "編集を続ける",
        discardConfirm: "変更を破棄",
        providerTooLarge:
          "Provider の一覧が同期できる上限を超えます。名前・S3 キー・start URL を短くするか、不要な Provider を削除してください。",
        columnName: "名前",
        columnKind: "種別",
        columnTarget: "取得先",
        portal: "ポータル",
        columnAuth: "認証",
        columnSources: "データソース",
        providerSources: "データソース",
        providerSourcesHelp:
          "この接続から取得するものを選びます。両方を選ぶと、スクリプトにはこの Provider から 2 件の Source が渡されます。",
        providerSourcesRequired:
          "データソースを 1 つ以上選んでください。1 つも選ばないと、この Provider は何も取得しません。",
        providerSourcesNone: "なし",
        editorAddTitle: "Provider の追加",
        detailsTitle: "Provider の詳細",
        detailsSettingsTitle: "設定",
        providerName: "名前",
        providerNameHelp:
          "一覧に表示される名前です。名前を変えても認証状態や取得済みデータは失われません。",
        providerKind: "種別",
        providerKindHelp:
          "S3 は IAM Identity Center で認証します。ローカルサービスは 127.0.0.1 の HTTP エンドポイントです。",
        projectKindHelp:
          "このブラウザがサインインしている AWS のプロジェクト（Builder ID）の一覧を読みます。トークンは持ちません。ブラウザに 1 つだけ追加でき、名前は「AWS のプロジェクト」に決まっています。保存するとすぐに 1 回取得します。",
        providerEnabled: "有効にする",
        providerEnabledHelp:
          "無効にすると設定は残したまま、Fetch もスクリプトへの受け渡しも行いません。",
        cancel: "キャンセル",
        stateDisabled: "無効",
        stateSignedOut: "サインインしていません",
        stateNotFetched: "まだ取得していません",
        uri: "S3 URI (s3://bucket/key)",
        uriHelp:
          "設定ファイルの正確な位置を s3://<バケット>/<キー> か https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形で指定します。保存すると、そのバケットのリージョン付きのホストへの権限だけを求めます。",
        s3Region: "バケットのリージョン",
        s3RegionHelp:
          "バケットがあるリージョン。初期値は sso-session の sso_region です。https://<バケット>.s3.<リージョン>.amazonaws.com/<キー> の形で S3 の位置を入れたときは、その URL のリージョンを使います。",
        bucketRegionElsewhere: (region: string) =>
          `バケットは ${region} にあります。リージョンを直して保存してください。`,
        bucketRegionUnverified:
          "バケットのリージョンを確かめられませんでした。バケット名とリージョンを確かめて、もう一度保存してください。",
        startUrl: "IAM Identity Center start URL",
        startUrlHelp: "例: https://example.awsapps.com/start",
        oidcRegion: "OIDC リージョン",
        oidcRegionHelp:
          "IAM Identity Center インスタンスのリージョン。例: ap-northeast-1",
        accountId: "AWS アカウント ID (12 桁)",
        accountIdHelp: "設定ファイルを読むロールが存在するアカウントです。",
        roleName: "ロール名",
        identityCenterSession: "sso-session",
        identityCenterSessionSummary: (startUrl: string, region: string) =>
          `${startUrl}（${region}）に接続します。`,
        identityCenterSessionSummaryNamed: (
          sessionName: string,
          startUrl: string,
          region: string,
        ) =>
          `手動設定の [sso-session ${sessionName}] です。${startUrl}（${region}）に接続します。この値は手動設定側で変えてください。`,
        identityCenterSessionHelp:
          "手動設定にある [sso-session …] から選びます。既に追加済みのものは出ません。",
        identityCenterMethod: "接続の方式",
        identityCenterMethodHelp:
          "ポータルのセッションは、ブラウザでサインインしている AWS access portal のセッションを借ります。拡張機能はトークンを持ちません。OIDC もブラウザの IAM Identity Center のサインインを借ります。保持するのはクライアント登録と 1 時間のアクセストークンだけで、refresh token は持ちません。トークンが切れたあとの次の操作で承認ウィンドウが再び開き、そのサインインが続いている間は自動で閉じます。ポータルの API が使えなくなったときは、一時的に OIDC に切り替えて使えます。",
        identityCenterMethodPortal: "ポータルのセッション（既定）",
        identityCenterMethodOidc: "OIDC",
        identityCenterPortalNeedsAppAws:
          "この start URL は awsapps.com の形なので、使えるのは OIDC だけです。ポータルのセッションを使うには、手動設定の sso_start_url を app.aws の形（https://ssoins-….portal.<リージョン>.app.aws）にしてください。その URL は ~/.aws/config の sso_start_url か、IAM Identity Center のコンソールの設定で確かめられます。",
        identityCenterPortalUnavailable:
          "ポータルのセッションは、app.aws の形の start URL（https://ssoins-….portal.<リージョン>.app.aws）で使えます。",
        portalAwaitingSignIn:
          "AWS access portal を別の窓で開きました。サインインが済むと窓は自動で閉じ、操作が続きます。",
        portalSessionRemaining: "ポータルのセッションの残り",
        portalBroken:
          "AWS access portal の API が想定と違う応答を返しました。AWS 側の変更で使えなくなった可能性があります。一時的に OIDC の方式へ切り替えられます。",
        portalSwitchToOidc: "一時的に OIDC に切り替える",
        portalSwitchedToOidc:
          "OIDC の方式に切り替えました。Connect でサインインしてください。ポータルのセッションへ戻すときは、詳細の編集で「接続の方式」を選び直してください。",
        identityCenterNoSession:
          "追加できる sso-session がありません。手動設定に [sso-session …] を書いてから有効化してください。",
        fetchAssignmentLegacy: (accountId: string, roleName: string) =>
          `以前の設定で、アカウント ${accountId} のロール ${roleName} を直接指しています。profile を選ぶと置き換わります。`,
        providersRefreshed: (updated: string) =>
          `手動設定に合わせて Provider を ${updated} 件更新しました。`,
        providersOrphaned: (orphaned: string) =>
          `Provider ${orphaned} 件の出どころの sso-session が手動設定にありません。設定は消していないので、書き戻すか Provider を削除してください。`,
        fetchProfile: "取得に使う profile",
        fetchProfileHelp:
          "手動設定の [profile …] の名前。許可セットではないロールも、その profile が書いている連鎖をたどって使えます。S3 を読むときは必須です。以前の版でアカウントとロールを設定した Provider は、空のままならそれを使います。",
        roleNameHelp:
          "IAM Identity Center の許可セット名（S3 の読み取り権限が必要です）。",
        signedInAs: "サインイン中",
        sessionRemaining: "セッションの残り",
        lastFetch: "最後の Fetch",
        lastFetchNever: "まだ Fetch していません。",
        lastFetchOk: (when: string) => `${when} に成功しました。`,
        lastFetchFailed: (when: string, code: string) =>
          `${when} に失敗しました (${code})。`,
        lastFetchLastSuccess: (when: string) =>
          `最後に成功したのは ${when} です。`,
        lastFetchLocal: "この記録はこのブラウザのものです（同期しません）。",
        loopback: "ローカルサービス URL",
        loopbackHelp: "例: http://127.0.0.1:8765/config",
        optionsTitle: "Session Workspace の設定",
        optionsIntro:
          "Provider、手動設定、診断ログをここで管理します。ポップアップには接続状態と操作だけを表示します。",
        sectionProvider: "Provider",
        sectionIdentityCenter: "IAM Identity Center",
        sectionManual: "手動設定",
        manualFieldLabel: "INI",
        sectionScript: "スクリプト",
        sectionAssistant: "AI と設定する",
        sectionEffective: "実際に使われる設定",
        sectionTags: "タグ",
        tagsIntro:
          "タグごとの設定です。規則は上から順に読まれ、profileが持つタグに当たる規則のうち一覧の上のものが、色と並び順の重み（sws_priority）を決めます。profile自身の color と sws_priority は、どの規則よりも優先されます。",
        tagRulesTitle: "規則",
        tagRulesEmpty:
          "規則はまだありません。下の一覧からタグを選ぶか、タグ名を入れて追加します。",
        tagRuleListed: "一覧への出し方",
        tagListingNames: {
          always: "いつも一覧に出す",
          search: "検索したときだけ出す",
        },
        tagRuleListedSearchHint:
          "検索するか、ポップアップでこのタグを選ぶまで、このタグを持つprofileは一覧に出ません。",
        tagRuleColor: "色",
        tagRuleNoColor: "色を付けない",
        tagRulePriority: "並び順の重み（sws_priority）",
        tagRulePriorityHelp: "空欄なら重みを付けません。",
        tagRulePriorityInvalid: (limit: number) =>
          `整数で入力します（-${limit} から ${limit} まで）。`,
        tagRuleMoveUp: "上へ",
        tagRuleMoveUpFor: (tag: string) => `${tag} の規則を上へ移す`,
        tagRuleMoveDown: "下へ",
        tagRuleMoveDownFor: (tag: string) => `${tag} の規則を下へ移す`,
        tagRuleDelete: "削除",
        tagRuleDeleteFor: (tag: string) => `${tag} の規則を削除`,
        tagAddLabel: "タグ名",
        tagAddHelp:
          "小文字の英数字と . _ - で、32 文字まで。追加した規則は「いつも一覧に出す」から始まります。",
        tagAddButton: "規則を追加",
        tagAddInvalid: "タグ名は小文字の英数字と . _ - で、32 文字までです。",
        tagAddDuplicate: (tag: string) => `${tag} の規則はすでにあります。`,
        tagAddFull: (limit: number) => `規則は ${limit} 件までです。`,
        tagsInConfigTitle: "構成に現れているタグ",
        tagsInConfigHelp:
          "実際に使われる設定のprofileが持つタグと、そのタグを持つprofileの数です。規則のないタグにも規則を書けます。",
        tagsInConfigEmpty:
          "構成にタグはまだありません。profileの sws_tags に書くと、ここに現れます。",
        tagCount: (count: number) => `${count} 件のプロファイル`,
        tagHasRule: "規則あり",
        tagAddRuleFor: (tag: string) => `${tag} に規則を追加`,
        optionsMenu: "設定の項目",
        optionsProposalMark: "提案があります",
        sectionAppearance: "一般",
        appearanceTitle: "表示設定",
        appearanceIntro: "この設定ページとポップアップの見え方です。",
        sectionSession: "セッション",
        sessionIntro:
          "ロールを切り替えたとき、セッションをどう作り、どう保つかの設定です。",
        sectionConsole: "AWS Console",
        stateReportTitle: "状態の共有",
        stateReportIntro:
          "不具合を報告するときに、この内容をそのまま貼ってください。profile 名・アカウント番号・ロール名がそのまま入っています。認証情報とトークンは入りません。",
        stateReportCopy: "コピー",
        stateReportRefresh: "取り直す",
        stateReportSave: "ファイルに保存",
        stateReportSaved: (name: string) =>
          `ダウンロードに ${name} を保存しました。`,
        stateReportSavedNameCopied: (name: string) =>
          `ダウンロードに ${name} を保存しました。名前はクリップボードに入れています。`,
        stateReportCopied: "コピーしました。",
        stateReportCopyFailed:
          "クリップボードに書けませんでした。下の枠から手でコピーしてください。",
        stateReportFailed: "状態を読めませんでした。",
        themeLabel: "配色",
        themeNames: {
          system: "ブラウザに合わせる",
          light: "ライト",
          dark: "ダーク",
        },
        localeLabel: "表示言語",
        localeNames: {
          system: "ブラウザに合わせる",
          en: "English",
          ja: "日本語",
        },
        lifecycleAutomationLabel: "セッションの自動処理",
        lifecycleAutomationHelp:
          "切り替えたロールのセッションを自動で引き継ぎ、期限が近づいたら自動で更新します。オフにすると、更新も引き継ぎも操作したときだけ行います。",
        detailsSummary: "詳しく",
        consoleEnhancementsLabel: "AWS Console に加える変更",
        consoleEnhancementsHelp:
          "この拡張機能が AWS Console のページ自体に加える変更です。どれも個別に無効にできます。",
        consoleEnhancementNames: {
          headerTint: "ヘッダーを Profile の色で着色する",
          quietSignOut: "サインアウトで今見ているタブを奪わない",
          renewalNotice: "裏で有効期限を更新したら、そのことを知らせる",
          japaneseMenuFit:
            "日本語表示でアカウントメニューが見切れるのを緩和する（AWS 側の問題の回避）",
          tabGrouping: "Console のタブを Chrome のタブグループにまとめる",
          sessionChooserNames: "AWS のセッション選択ページに Profile 名を出す",
          signedOutDialogGuard:
            "期限切れの画面を閉じても、別のセッションへ移らないようにする",
          resumePrompt: "期限切れのページに再開ボタンを出す",
        },
        consoleEnhancementHelp: {
          headerTint:
            "切り替え先の Profile に色が設定されている場合、Console のヘッダーをその色で着色します。",
          quietSignOut:
            "AWS はサインアウトのたびにセッション選択ページへ遷移します。有効にすると裏のタブで処理し、読んでいたページはそのまま残します。",
          renewalNotice:
            "更新そのものは目に見えません。画面上は何も変わらず、そのタブは既に新しいセッションの上にいます。",
          japaneseMenuFit:
            "日本語表示のとき AWS のアカウントメニューは自分の幅からはみ出し、端のボタンがスクロールしないと押せません。有効にすると、その要素が内容の幅まで広がることを許します。",
          tabGrouping:
            "セッションを複数開くと、タブの並びだけではどれがどのアカウントか分かりません。アカウント単位でタブをまとめます。名前は aws_account_name、無ければ AWS のアカウントエイリアス。どちらも無いアカウントはまとめません。既定で無効です。",
          sessionChooserNames:
            "AWS のセッション選択ページは、セッションをアカウント番号（4 桁区切り）とロールで並べます。読み手が覚えているのは Profile の名前なので、それを各カードの先頭に足します。AWS が置いたものは何も変えません。",
          signedOutDialogGuard:
            "セッションが期限切れになると AWS は画面を出し、その外側を押す・Esc を押すと、生きている別のセッションへ黙って移ります。有効にすると、それらの操作を無効にします。「もう一度サインインする」を押したときは同じページを読み直し、どのセッションに入るかは AWS のセッション選択に任せます。",
          resumePrompt:
            "期限切れになったページの上に「再開」ボタンを出します。オフにしても期限切れは記録されるので、拡張機能のポップアップから再開できます。",
        },
        consoleEnhancementDetail: {
          renewalNotice:
            "見えないからこそ知らせます。黙っていると「AWS Console は期限切れにならないもの」と覚えてしまい、この拡張機能が無いブラウザで初めて違うと気づくことになります。",
          japaneseMenuFit:
            "既定で無効なのは、直す対象が AWS 自身のマークアップだからです。ここの他の設定はどれもこの拡張機能が置いたものだけを触ります。見切れは拡張機能を入れていない状態で実測しました。寸法は与えず制限を緩めるだけなので、AWS が直せば、この設定は効かなくなるのではなく関係なくなります。",
          tabGrouping:
            "既定で無効なのは、触る先がページではなくブラウザだからです。タブの並びは読み手自身の持ち物で、他のすべてのタブと共有されています。頼まれてもいないのにそれを並べ替えるのは、ここの他のどれよりも大きな越権です。名前は必ずアカウント単位で決まります —— そうするとグループの数がアカウントの数を超えられなくなり、乱立が起こりようがないためです。同じアカウントの Profile が違う名前を書いていたら、どちらも選ばずまとめません。読み手が作ったグループに入れてあるタブは動かしません。自分が名付けたグループに居るタブは、セッションが別のアカウントへ移ったら入れ直します —— 半端に古いままだと、タブ帯がそのタブについて嘘を言い始めるためです。",
        } as Record<string, string | undefined>,
        sameAccountSwitchingLabel:
          "同じアカウント内なら、開いているセッションから直接切り替える",
        sameAccountSwitchingHelp:
          "宣言された source_profile が開いていないとき、同じアカウントのセッションが一つだけ開いていれば、そこから切り替えます。ReadOnly から Admin へ、といった同一アカウント内の移動がそのまま通ります。",
        sameAccountSwitchingDetail:
          "~/.aws/config は role_arn へ source_profile から辿ると書き、既定ではそのとおりに投げます。この設定で権限は増えません —— 送る要求は Console のロール切り替えページと同じもので、引き受けられるかどうかは AWS の信頼ポリシーが同じように判断します。変わるのは、あなた自身のどのセッションから投げるかだけです。",
        sameAccountEntryLegend: "同じアカウントの別ロールを選んだとき",
        sameAccountEntryHelp:
          "いま見ているタブのセッションと同じアカウントのロールを選んだときの動きです。別アカウントを選んだときは、いつもどおり新しいセッションが増えます。",
        sameAccountEntryNames: {
          ask: "毎回確認する",
          add: "セッションを追加する（従来どおり）",
          replace: "セッションを入れ替える",
        },
        sameAccountEntryHelps: {
          ask: "追加と入れ替えのどちらにするかを、その場で選びます。既定です。",
          add: "Prism 本来の動きです。ロールごとに別のスロットが与えられるので、ホスト名が変わり、セッションが一つ増えます。",
          replace:
            "いま見ているセッションを閉じてから切り替え、開いていたページを新しいセッションのホストへ移します。パスはそのまま、セッション数も増えません。",
        },
        sameAccountEntryDetail: {
          ask: "入れ替えはセッションを一つ閉じるので、知らないうちにそうなるべきではありません。かといって黙って無効にしておくと、この機能に誰も気づきません。",
          replace:
            "切り替えは base から行うので、ロール同士に信頼設定は要りません。アカウントが数十・数百ある環境では、base からの許可だけで制御できることに意味があります。",
        } as Record<string, string | undefined>,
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
        storageLastRun: (when: string) =>
          `最後にスクリプトを実行した日時: ${when}`,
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
      }
    : {
        select: "Provider to act on",
        selectHelp: "The provider that Connect, Fetch and Disconnect apply to.",
        kindNames: {
          s3: "IAM Identity Center",
          loopback: "Native local service",
          project: "AWS projects (Builder ID)",
        },
        projectProviderName: "AWS projects",
        sourceKindNames: {
          "identity-center": "Identity Center API (accounts and roles)",
          s3: "S3 object",
          loopback: "Local service",
          project: "Project list",
        },
        sourceKindHelp: {
          "identity-center":
            "Reads the accounts and roles assigned in the IAM Identity Center this connection authorizes through. It has no settings of its own.",
          s3: "Reads one configuration object from S3. The address it reads is set below.",
        },
        authStateNames: {
          connected: "Connected",
          unreachable: "Cannot reach AWS",
          expired: "Expired",
          "not-connected": "Not connected",
        },
        providersIntro:
          "The configured configuration providers. Every enabled provider contributes exactly one source to the script. The manual configuration has its own entry in the menu.",
        providersEmpty: "No providers configured yet.",
        providersUnreadable:
          "The provider list could not be read. Nothing has been deleted.",
        providersNone: "No provider is configured.",
        providerAdd: "Add provider",
        providerRemove: "Remove",
        providerRemoveTitle: "Remove provider",
        providerRemoveConfirm: (name: string) =>
          `Remove the provider "${name}"? Its authorization and its fetched data are removed with it.`,
        rowDetails: "Details",
        rowEnable: "Turn on",
        rowRunning: "In progress",
        rowSignIn: "Sign in",
        listStatusScope: "Provider list:",
        refreshAll: "Refresh all",
        refreshAllHelp:
          "Fetches from every enabled provider and runs the script again. Each provider reports its own outcome in its row.",
        refreshRunning: "Refreshing…",
        refreshSkipped: "Skipped: disabled.",
        refreshNone: "No enabled provider to refresh. Enable one first.",
        refreshSummary: (result: {
          ok: number;
          failed: number;
          skipped: number;
        }): string => {
          const attempted = result.ok + result.failed;
          const parts = [
            `Refreshed ${result.ok} of ${attempted} enabled provider${attempted === 1 ? "" : "s"}.`,
          ];
          if (result.failed > 0)
            parts.push(
              `${result.failed} failed — each failure is reported in its own row.`,
            );
          if (result.skipped > 0)
            parts.push(
              `${result.skipped} disabled provider${result.skipped === 1 ? " was" : "s were"} skipped.`,
            );
          return parts.join(" ");
        },
        detailsEdit: "Edit settings",
        detailsClose: "Close",
        discardTitle: "Discard changes",
        discardMessage:
          "This edit has unsaved changes. Discard them and go back to the details?",
        discardKeep: "Keep editing",
        discardConfirm: "Discard changes",
        providerTooLarge:
          "The provider list would exceed the size that can be synced. Shorten the names, S3 keys or start URLs, or remove a provider.",
        columnName: "Name",
        columnKind: "Kind",
        columnTarget: "Target",
        portal: "Portal",
        columnAuth: "Auth",
        columnSources: "Data sources",
        providerSources: "Data sources",
        providerSourcesHelp:
          "What this connection reads. Each source you enable contributes one entry to the script, so a connection with both contributes two.",
        providerSourcesRequired:
          "Choose at least one data source. A connection that reads nothing fetches nothing.",
        providerSourcesNone: "None",
        editorAddTitle: "Add a provider",
        detailsTitle: "Provider details",
        detailsSettingsTitle: "Settings",
        providerName: "Name",
        providerNameHelp:
          "The name shown in the list. Renaming a provider never costs it its authorization or its fetched data.",
        providerKind: "Kind",
        providerKindHelp:
          "S3 authorizes through IAM Identity Center. A native local service is an HTTP endpoint on 127.0.0.1.",
        projectKindHelp:
          'Reads the AWS projects (Builder ID) this browser is signed in to. It holds no token. A browser has at most one, always named "AWS projects". Saving it fetches once right away.',
        providerEnabled: "Enabled",
        providerEnabledHelp:
          "A disabled provider keeps its definition but is never fetched from and never reaches the script.",
        cancel: "Cancel",
        stateDisabled: "Disabled",
        stateSignedOut: "Not signed in",
        stateNotFetched: "Not fetched yet",
        uri: "S3 URI (s3://bucket/key)",
        uriHelp:
          "The exact configuration object, as s3://<bucket>/<key> or https://<bucket>.s3.<region>.amazonaws.com/<key>. Saving requests permission for the bucket's regional host only.",
        s3Region: "Bucket region",
        s3RegionHelp:
          "The region the bucket is in. It starts as the sso-session's sso_region. When the S3 location is given as https://<bucket>.s3.<region>.amazonaws.com/<key>, the region in that URL is used.",
        bucketRegionElsewhere: (region: string) =>
          `The bucket is in ${region}. Correct the region and save again.`,
        bucketRegionUnverified:
          "The bucket's region could not be confirmed. Check the bucket name and region, then save again.",
        startUrl: "IAM Identity Center start URL",
        startUrlHelp: "For example https://example.awsapps.com/start",
        oidcRegion: "OIDC region",
        oidcRegionHelp:
          "Region of the IAM Identity Center instance, for example ap-northeast-1.",
        accountId: "AWS account ID (12 digits)",
        accountIdHelp: "The account that owns the role reading the object.",
        roleName: "Role name",
        identityCenterSession: "sso-session",
        identityCenterSessionSummary: (startUrl: string, region: string) =>
          `Connects to ${startUrl} (${region}).`,
        identityCenterSessionSummaryNamed: (
          sessionName: string,
          startUrl: string,
          region: string,
        ) =>
          `[sso-session ${sessionName}] of the manual configuration. Connects to ${startUrl} (${region}). Change it there.`,
        identityCenterSessionHelp:
          "Chosen from the [sso-session …] sections of the manual configuration. Ones already added do not appear.",
        identityCenterMethod: "Connection method",
        identityCenterMethodHelp:
          "The portal session borrows the AWS access portal session your browser already has; the extension holds no token. OIDC also borrows the browser's IAM Identity Center sign-in. It keeps only the client registration and a one-hour access token, and no refresh token. When the token has lapsed, your next action opens the approval window again, which closes by itself while that sign-in lasts. When the portal's API stops working, you can switch to OIDC temporarily.",
        identityCenterMethodPortal: "Portal session (default)",
        identityCenterMethodOidc: "OIDC",
        identityCenterPortalNeedsAppAws:
          "This start URL has the awsapps.com form, so only OIDC is available. To use the portal session, set the manually configured sso_start_url to the app.aws form (https://ssoins-….portal.<region>.app.aws). You can confirm that URL in sso_start_url in ~/.aws/config or in the IAM Identity Center console settings.",
        identityCenterPortalUnavailable:
          "The portal session works with a start URL of the app.aws form (https://ssoins-….portal.<region>.app.aws).",
        portalAwaitingSignIn:
          "Opened the AWS access portal in a separate window. Once you sign in, the window closes by itself and the operation continues.",
        portalSessionRemaining: "Portal session remaining",
        portalBroken:
          "The AWS access portal API returned a response other than expected. It may have stopped working after a change on the AWS side. You can switch to the OIDC method temporarily.",
        portalSwitchToOidc: "Switch to OIDC temporarily",
        portalSwitchedToOidc:
          'Switched to the OIDC method. Sign in with Connect. To return to the portal session, choose "Connection method" again in the detail editing.',
        identityCenterNoSession:
          "There is no sso-session left to add. Write one into the manual configuration and activate it first.",
        fetchAssignmentLegacy: (accountId: string, roleName: string) =>
          `An older setting names account ${accountId}, role ${roleName} directly. Picking a profile replaces it.`,
        providersRefreshed: (updated: string) =>
          `Updated ${updated} provider(s) from the manual configuration.`,
        providersOrphaned: (orphaned: string) =>
          `${orphaned} provider(s) name an sso-session the manual configuration no longer has. Nothing was deleted — put the session back, or remove the provider.`,
        fetchProfile: "Profile to read as",
        fetchProfileHelp:
          "The name of a [profile …] in the manual configuration. A role that is not a permission set is reachable through the chain that profile already describes. Required when reading S3. A provider whose account and role were set by an earlier version keeps using them while this is empty.",
        roleNameHelp:
          "IAM Identity Center permission set name; it needs read access to the object.",
        signedInAs: "Signed in as",
        sessionRemaining: "Session remaining",
        lastFetch: "Last Fetch",
        lastFetchNever: "Never fetched.",
        lastFetchOk: (when: string) => `Succeeded ${when}.`,
        lastFetchFailed: (when: string, code: string) =>
          `Failed ${when} (${code}).`,
        lastFetchLastSuccess: (when: string) => `Last succeeded ${when}.`,
        lastFetchLocal: "Recorded on this browser only; it is not synced.",
        loopback: "Local service URL",
        loopbackHelp: "For example http://127.0.0.1:8765/config",
        optionsTitle: "Session Workspace settings",
        optionsIntro:
          "Manage the configuration provider, the manual configuration, and the diagnostics log here. The popup shows connection state and actions only.",
        sectionProvider: "Providers",
        sectionIdentityCenter: "IAM Identity Center",
        sectionManual: "Manual configuration",
        manualFieldLabel: "INI",
        sectionScript: "Script",
        sectionAssistant: "Set up with AI",
        sectionEffective: "Effective configuration",
        sectionTags: "Tags",
        tagsIntro:
          "Settings for tags. Rules are read from the top down: among the rules that match a profile's tags, the one higher in the list sets its colour and sort weight. A profile's own color and sws_priority win over every rule.",
        tagRulesTitle: "Rules",
        tagRulesEmpty:
          "No rules yet. Pick a tag from the list below, or type a tag name to add one.",
        tagRuleListed: "Listing",
        tagListingNames: {
          always: "Always list",
          search: "List only when searching",
        },
        tagRuleListedSearchHint:
          "Profiles with this tag stay off the popup list until you search, or pick the tag in the popup.",
        tagRuleColor: "Color",
        tagRuleNoColor: "No color",
        tagRulePriority: "Sort weight (sws_priority)",
        tagRulePriorityHelp: "Leave empty for no weight.",
        tagRulePriorityInvalid: (limit: number) =>
          `Enter a whole number from -${limit} to ${limit}.`,
        tagRuleMoveUp: "Up",
        tagRuleMoveUpFor: (tag: string) => `Move the ${tag} rule up`,
        tagRuleMoveDown: "Down",
        tagRuleMoveDownFor: (tag: string) => `Move the ${tag} rule down`,
        tagRuleDelete: "Delete",
        tagRuleDeleteFor: (tag: string) => `Delete the ${tag} rule`,
        tagAddLabel: "Tag name",
        tagAddHelp:
          "Lowercase letters, digits, '.', '_' and '-', up to 32 characters. A new rule starts as Always list.",
        tagAddButton: "Add rule",
        tagAddInvalid:
          "A tag name is lowercase letters, digits, '.', '_' and '-', up to 32 characters.",
        tagAddDuplicate: (tag: string) => `There is already a rule for ${tag}.`,
        tagAddFull: (limit: number) => `There can be at most ${limit} rules.`,
        tagsInConfigTitle: "Tags in the configuration",
        tagsInConfigHelp:
          "The tags carried by the profiles in the effective configuration, with how many profiles carry each. A tag without a rule can still get one.",
        tagsInConfigEmpty:
          "No tags in the configuration yet. Write them in a profile's sws_tags and they appear here.",
        tagCount: (count: number) => `${count} profiles`,
        tagHasRule: "Has a rule",
        tagAddRuleFor: (tag: string) => `Add a rule for ${tag}`,
        optionsMenu: "Settings sections",
        optionsProposalMark: "Proposal pending",
        sectionAppearance: "General",
        appearanceTitle: "Display",
        appearanceIntro: "How this settings page and the popup look.",
        sectionSession: "Sessions",
        sessionIntro:
          "How a session is made, and how it is kept, when you switch roles.",
        sectionConsole: "AWS Console",
        stateReportTitle: "Share this extension's state",
        stateReportIntro:
          "Paste this when reporting a fault. It carries your profile names, account numbers and role names as they are. It carries no credentials and no tokens.",
        stateReportCopy: "Copy",
        stateReportRefresh: "Read again",
        stateReportSave: "Save to a file",
        stateReportSaved: (name: string) =>
          `Saved to your downloads as ${name}.`,
        stateReportSavedNameCopied: (name: string) =>
          `Saved to your downloads as ${name}. The name is on your clipboard.`,
        stateReportCopied: "Copied.",
        stateReportCopyFailed:
          "The clipboard could not be written. Copy it by hand from the box below.",
        stateReportFailed: "The state could not be read.",
        themeLabel: "Appearance",
        themeNames: {
          system: "Follow the browser",
          light: "Light",
          dark: "Dark",
        },
        localeLabel: "Language",
        localeNames: {
          system: "Match the browser",
          en: "English",
          ja: "日本語",
        },
        lifecycleAutomationLabel: "Session automation",
        lifecycleAutomationHelp:
          "Carry a switched role's session forward on its own, and renew it before it expires. With this off, renewing and carrying a session forward happen only when you ask for them.",
        detailsSummary: "Details",
        consoleEnhancementsLabel: "Changes made to the AWS Console",
        consoleEnhancementsHelp:
          "What this extension changes about the AWS Console's own pages. Each can be turned off on its own.",
        consoleEnhancementNames: {
          headerTint: "Tint the header with the profile's colour",
          quietSignOut: "Sign out without taking the tab you are reading",
          renewalNotice: "Say so when a session was renewed in the background",
          japaneseMenuFit:
            "Let the account menu fit its contents in Japanese (works around AWS)",
          tabGrouping: "Gather Console tabs into Chrome's tab groups",
          sessionChooserNames:
            "Put the profile's name on AWS's session chooser",
          signedOutDialogGuard:
            "Don't move the tab to another session when the expired-session dialog is dismissed",
          resumePrompt: "Show a resume button on lapsed pages",
        },
        consoleEnhancementHelp: {
          headerTint:
            "Where the profile has a colour, tints the Console header with it.",
          quietSignOut:
            "AWS ends every sign-out on its session chooser. With this on, that happens in a background tab and the page you were reading stays where it is.",
          renewalNotice:
            "The renewal itself is invisible: nothing on the page changes and the tab is already on the new session.",
          japaneseMenuFit:
            "With the Console in Japanese, AWS's account menu overflows its own width and the buttons at its edge cannot be reached without scrolling it. Turning this on lets that element grow to the width of its contents.",
          tabGrouping:
            "With several sessions open, the tab strip does not say which tab is which account. This gathers them per account, named by `aws_account_name` or, failing that, by AWS's own account alias. An account with neither is not grouped. Off by default.",
          sessionChooserNames:
            "AWS's chooser lists sessions by account number, in groups of four, and by role. The name you keep them by is the profile's, so it is added at the top of each card. Nothing AWS put there is changed.",
          signedOutDialogGuard:
            "When a session expires, AWS shows a dialog, and dismissing it by clicking outside it or pressing Escape moves the tab to another live session without asking. With this on, those dismissals do nothing. The dialog's sign-in button reloads the page instead, so AWS's own session chooser decides.",
          resumePrompt:
            "Puts a resume button on a page whose session has expired. With this off the expiry is still recorded, so the extension's popup can still resume the session.",
        },
        consoleEnhancementDetail: {
          renewalNotice:
            "Being invisible is the reason to say something: in silence you would learn that AWS Consoles do not expire, and find out otherwise on the first browser without this extension.",
          japaneseMenuFit:
            "It is off by default because what it fixes is AWS's own markup — everything else on this list touches only what this extension put on the page. The overflow was measured with no extension installed. It gives no size, only relaxes a limit, so the day AWS fixes the layout this stops mattering rather than starting to fight it.",
          tabGrouping:
            "It is off by default because what it reaches into is the browser rather than a page. The tab strip is the reader's own furniture, arranged by them and shared with every other tab they have open, and rearranging it for somebody who did not ask is a larger liberty than anything else here takes. The name is always decided per account, which is what keeps the number of groups from ever exceeding the number of accounts open. Where two profiles of one account disagree about the name, neither is chosen and the account is not grouped. A tab in a group the reader made is left where it is. A tab in a group this feature named is re-filed when its session moves to another account — left half-filed, the tab strip starts saying something untrue about that tab. A tab dragged to another window is put back, because Chrome removed it from its group on the way.",
        } as Record<string, string | undefined>,
        sameAccountSwitchingLabel:
          "Switch from an open session in the same account",
        sameAccountSwitchingHelp:
          "When the declared source_profile is not open and exactly one open session is already in the target's account, the switch is posted from that one instead — so ReadOnly to Admin inside one account works as it reads.",
        sameAccountSwitchingDetail:
          "~/.aws/config says a role_arn is reached from its source_profile, and by default that is where the switch is posted from. This grants nothing: the request is the one the Console's own switch-role page would make, and the same trust policy decides it. Only which of your own sessions posts it changes.",
        sameAccountEntryLegend:
          "Picking a role of the account already on screen",
        sameAccountEntryHelp:
          "What happens when the role you pick belongs to the same account as the tab in front of you. Picking another account always adds a session, as before.",
        sameAccountEntryNames: {
          ask: "Ask each time",
          add: "Add a session (as before)",
          replace: "Replace the session",
        },
        sameAccountEntryHelps: {
          ask: "Choose between adding and replacing at the moment it matters. The default.",
          add: "What prism does on its own. Every role is given a slot of its own, so the hostname changes and you hold one more session.",
          replace:
            "Closes the session you are looking at, switches, and carries the open page to the new session's host. The path is kept and the session count does not grow.",
        },
        sameAccountEntryDetail: {
          ask: "Replacing closes a session, which should not happen unannounced — and left off, nobody would ever find it.",
          replace:
            "The switch is still made from the base, so no role has to trust another — which is what makes this manageable where there are hundreds of accounts.",
        } as Record<string, string | undefined>,
        renewBeforeMinutesLabel: "Minutes before expiry to renew",
        renewBeforeMinutesHelp:
          "AWS decides how long a session lasts. This decides how far before its end to renew it.",
        renewalNoticeSecondsLabel: "Seconds to show it",
        renewalNoticeSecondsHelp: "Zero leaves it until it is dismissed.",
        autoRefreshLabel: "Automatic Fetch interval",
        autoRefreshHelp:
          "How stale the configuration may get, for every provider.",
        autoRefreshDetail:
          "The fetch itself happens when the extension is about to be used — an AWS Console tab opening, the popup opening, the options page opening — and only for a provider that is overdue. Nothing is fetched while nobody is using it.",
        autoRefreshNames: {
          "0": "Off",
          "15": "15 minutes",
          "60": "1 hour",
          "360": "6 hours",
          "1440": "24 hours",
        },
        effectiveIntro:
          "The profiles actually in use: every enabled provider and the manual configuration, run through the script. A profile that is not listed here is used nowhere.",
        effectiveRefresh: "Refresh",
        effectiveEmpty:
          "No configuration is active yet. Fetch from a provider, or activate the manual configuration.",
        effectiveRevision: (revision: string) =>
          `Configuration revision ${revision}`,
        effectiveSummary: (usable: string, total: string) =>
          `${usable} switchable of ${total} profiles`,
        effectiveNotSwitchable:
          "No usable switchable profile: nothing can be switched to with this configuration.",
        effectiveFilter: "Filter profiles",
        effectiveColumnsSummary: "Columns shown",
        effectiveFilterHelp:
          "Matches the profile name, account, role, origin, and tags. Separate words with spaces to require all of them.",
        effectiveFilterEmpty: "No profile matches the filter.",
        effectiveNoProfiles:
          "The script left no profiles at all. Check what was fetched, or the filtering the script does.",
        columnProfile: "Profile",
        columnDisplay: "Display name",
        columnAccountRole: "Account / role",
        columnAccountName: "Account name",
        columnColor: "color",
        columnTags: "Tags",
        columnOrigin: "Origin",
        columnRenew: "Auto-renew",
        columnUses: "Uses",
        columnUsesHelp: "Number of switches made from the popup on this device",
        columnUsable: "Usable",
        effectiveOriginManual: "Manual configuration",
        effectiveOriginDerived: "Produced by the script",
        effectiveOriginMultiple: (names: string) =>
          `Several providers: ${names}`,
        effectiveOriginUnknown: (id: string) => `Unknown provider (${id})`,
        effectiveRenewOn: "On",
        effectiveRenewOff: "Off",
        effectiveUsable: "Usable",
        effectiveUnusable: "Not usable",
        effectiveBase: "Base profile (not a switch target)",
        effectiveSortBy: (column: string) => `Sort by ${column}`,
        effectiveResizeColumn: (column: string) => `Resize column ${column}`,
        effectiveResetWidths: "Reset column widths",
        effectiveShowAll: (shown: string, total: string) =>
          `Showing ${shown}. Show all ${total}`,
        effectiveNoColor: "No color set",
        effectiveColorOwn: "own",
        effectiveFromTag: (tag: string) => `from tag ${tag}`,
        effectivePriority: (value: string, tag: string | null) =>
          tag === null
            ? `sws_priority: ${value}`
            : `sws_priority: ${value}, from tag ${tag}`,
        effectiveNoAccountName: "No account name",
        effectiveNoDisplayName: "No display name",
        effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
        effectiveDiagnosticsTitle: "Diagnostics not tied to a profile",
        effectiveFailed: "The effective configuration could not be read.",
        scriptSavedWithProvider:
          "JavaScript that turns what is fetched — and what you typed yourself — into switch-role profiles, and shapes the popup. Its pipeline does the conversion: every source goes through it, so colouring, filtering and display names are all decided there. The optional controls and visibleProfiles choose the popup's controls and the profiles it lists. It belongs to the provider definition and is shared by every provider, never held per provider. A default is installed for you.",
        manualHelp:
          "Paste an INI and activate it. An AESR-format INI can be pasted as it is. This is not one of the providers: it stands beside them and is always available. Whatever you paste here goes through the script together with every enabled provider and takes part in the effective configuration.",
        manualPlaceholder:
          "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
        manualActivate: "Activate configuration",
        manualDiagnosticLine: (line: string) => `Line ${line}:`,
        manualValidating: "Validating configuration…",
        manualActivated: "Configuration activated.",
        manualRejected: "Configuration was rejected.",
        manualNoUsableProfile:
          "There is no profile to activate. An [sso-session] section alone cannot be activated; add a [profile …] section that uses it.",
        manualFailed: "Configuration activation failed.",
        fieldInvalid: (label: string) => `${label} is invalid.`,
        originsRevoked:
          "Signed in, but this connection is not allowed to reach AWS. Press Connect to allow it again.",
        notConnectedYet:
          "Not connected yet. Pressing Connect asks for permission to reach AWS and for sign-in.",
        diagnosticsTitle: "Diagnostics",
        diagnosticsClear: "Clear diagnostics",
        diagnosticsRefresh: "Refresh diagnostics",
        diagnosticsEmpty: "No diagnostic events.",
        rejectionTitle: "Rejected configuration details",
        rejectionEmpty: "No rejected configuration.",
        severityLabel: (severity: string) => severity.toLowerCase(),
        sectionStorage: "Configuration sync",
        storageIntro:
          "Choose whether configuration stays in this browser only or follows you to your other machines through Chrome sync. The choice itself belongs to this browser profile and is never synced.",
        storageSynced:
          "Synced: provider definitions, display settings, the manual configuration (INI), and the script.",
        storageNotSynced:
          "Never synced: the authorization runtime (the access token, the OIDC client secret, AWS temporary credentials), diagnostics, the session registry, pending transitions, automatic renewal state, the approval window position, the settings section last opened on this page, and the configuration fetched from S3 (it is re-fetched from its definition).",
        storageMode: "Storage location",
        storageModeNames: {
          local: "This browser only",
          sync: "Chrome sync",
        },
        storageModeHelp:
          "With Chrome sync, the settings above follow every machine signed into the same Chrome profile.",
        storageApply: "Change storage location",
        storageSwitchedToSync:
          "Switched to Chrome sync. The current configuration was uploaded.",
        storageSwitchedToLocal:
          "Switched to this browser only. The synced values were copied down and nothing is written to sync any more. The synced copy was left in place so your other machines keep working.",
        storageSwitchFailed: "Changing the storage location failed.",
        storageBudgetTitle: "Sync usage",
        storageBudgetItem: "Item",
        storageBudgetSize: "Compressed size",
        storageBudgetState: "State",
        storageBudgetTotal: (used: string, budget: string, quota: string) =>
          `Total ${used} of ${budget} used (Chrome sync limit ${quota})`,
        storageItemNames: {
          "configuration.manualIni": "Manual configuration (INI)",
          "configuration.script": "Script",
          "configuration.provider.settings": "Provider definitions",
          "settings.ui": "Display settings",
        },
        storageStateNames: {
          synced: "Synced",
          "local-mode": "This browser only",
          pending: "Not written to sync yet (not a space problem)",
          "too-large": "Too large to sync; kept locally",
          "quota-exceeded": "No sync space left; kept locally",
          absent: "Not set",
        },
        storageQuotaRefused: (used: string, budget: string, filled: string) =>
          `Kept locally because the synced area is full (total ${used} of ${budget}). It is filled by ${filled}.`,
        storageQuotaNothingStored:
          "no item of this extension (something else is using the synced area)",
        storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
        storageHeldLocally: (detail: string) =>
          `Some items could not be synced and are stored on this browser only: ${detail}`,
        storageRemoteChanged:
          "Configuration changed on another machine; this page was refreshed.",
        storageLocalTitle: "Kept on this machine only",
        storageLocalSource: "Fetched source payload",
        storageLocalCache: "Configuration from the script (cache)",
        storageLastRun: (when: string) => `Script last run: ${when}`,
        storageNeverRun: "The script has not run yet.",
        storageCacheStale: (code: string, when: string) =>
          `The script has been failing since ${when} (${code}). The configuration in use is the last one that worked.`,
        scriptSize: (used: string, limit: string, percent: number) =>
          `${used} / ${limit} (${percent}%)`,
        scriptSave: "Save",
        scriptUnsaved: "Unsaved changes. Nothing here runs until you save it.",
        scriptSaveNeedsTrial:
          'Run "Try without saving" first. A script is installed once it has been shown to work on your real sources.',
        scriptRestoreDefault: "Restore the default",
        scriptRestoreDefaultHelp:
          "Discards your edits and puts back the script the extension ships with.",
        scriptRestoreConfirm:
          "Discard the script in the editor and restore the default?",
        scriptIsDefault: "This is still the default script.",
        scriptTypesTitle: "Type reference",
        scriptTypesHelp:
          "The sources your script is handed and the profiles it returns. This is the file the extension ships, verbatim, so a copy of it beside your script gives your editor the same types.",
        scriptTypesFile: (path: string) => `Shipped as ${path}`,
        assistantEntry: "Write with AI",
        assistantTarget: (name: string) => `Request about: ${name}`,
        aiMessageHelp:
          'Pressing "Ask an AI agent" copies one request for the agent to paste, and this page answers the agent. The agent reads the current settings and asks you what you want, with concrete examples; answer it there. The agent can check and preview proposed manual configurations and scripts on your real input, show what it proposes, and fetch the providers again. Only while "Let the AI adopt" is on can it also adopt its own proposals; otherwise a proposal is never saved or activated until you adopt it yourself. "Copy message" builds a message with the types, the current script and the shape of the input attached, for an AI such as Claude Code or claude.ai.',
        aiMessageIncludeValues: "Include the actual input values",
        aiMessageValuesOff:
          "Only the kinds and counts of the sources, and the shape and counts of the manual and effective configuration, are included. Key names are included only for well-known keys (AWS configuration keys and this extension's own keys); other keys are counted without their names. Profile names, values, the details of a preview failure and the text of diagnostics are not. The preview results and context the agent receives follow the same rule. The current script goes in as written. The copied message and what the agent receives go to whatever external service you paste them into.",
        aiMessageValuesOn:
          "Actual values such as account IDs, role names, start URLs and profile names, and the text of the manual configuration, go into the message and into the results the agent receives. The copied message and those results go to whatever external service you paste them into.",
        aiMessageCopy: "Copy message",
        aiMessageCopied: "Message copied.",
        aiMessageCopyFailed: "Could not copy the message.",
        aiAgentButton: "Ask an AI agent",
        aiAgentStop: "Stop",
        aiAgentWaiting:
          "Waiting: the request was copied. Paste it into an AI agent. (Connection failures in the console before the AI starts the bridge (serve) are normal.)",
        aiAgentConnected: (kind: string) => `Connected. Last request: ${kind}.`,
        aiAgentIdle:
          "Lost the connection to the bridge (serve). Ask the AI to check that serve is running and to start it again if it stopped.",
        aiAgentKinds: {
          context: "reading the context",
          inspect: "an input inspection",
          preview: "a preview run",
          refresh: "a provider refresh",
          apply: "an adoption",
        },
        aiAgentStopped: "Stopped.",
        aiAgentExpired: (minutes: number) =>
          `Ended after ${minutes} minutes without activity. Press "Resume listening" to continue.`,
        aiAgentReplaced: "Replaced by a new request.",
        aiAgentResume: "Resume listening",
        aiAgentResumed: "Listening again.",
        aiAgentReloaded:
          'The page was reloaded, so it is not listening now. Press "Resume listening" to continue with the same request; there is no new request to paste.',
        aiAgentRefused:
          "The program answering on the port refused this page, or could not prove that it is the bridge for this request. It may be the bridge from an old request, or another program. Give the AI the new request, or check that the request the AI is using is the latest.",
        aiAgentCopyFailed:
          "The request could not be copied, so no agent is waiting.",
        aiAgentPendingTitle: "A proposal from the AI (not adopted yet)",
        aiAgentPendingNote:
          "Adopting activates the manual configuration, saves the settings and the providers, and saves the script, through the same checks as saving them yourself. Adopting a provider may ask for permission to reach its source. Adopting all does the manual configuration first, then the settings, the providers and the script.",
        aiProposalItems: {
          manualIni: "Manual configuration",
          settings: "Settings",
          providers: "Providers",
          script: "Script",
        },
        aiProposalDiff: (item: string) =>
          `${item}: differences from the editor (+ added, - removed)`,
        aiPlanDiff: (item: string) =>
          `${item}: differences from the current values (+ added, ~ changed, - removed)`,
        aiSettingsNone: "No setting would change.",
        aiProvidersNone: "No provider is added, removed or changed.",
        aiProvidersEffect:
          "The effective configuration does not change until the providers are fetched again after adoption. Adopting does not fetch.",
        aiPlanFailed: (code: string) => `Did not pass the checks: ${code}`,
        aiPlanUnavailable:
          "The difference from the current values could not be worked out.",
        aiProposalSame: "Same as the editor.",
        aiEffectiveTitle: "How the effective configuration changes",
        aiEffectiveCounts: (
          before: { profileCount: number; usableCount: number },
          after: { profileCount: number; usableCount: number },
        ) =>
          `Profiles ${before.profileCount} → ${after.profileCount} (usable ${before.usableCount} → ${after.usableCount})`,
        aiEffectiveNone: "No profile is added, removed or changed.",
        aiEffectiveUnavailable: "The change could not be worked out.",
        aiAdoptItem: {
          manualIni: "Adopt the manual configuration",
          settings: "Adopt the settings",
          providers: "Adopt the providers",
          script: "Adopt the script",
        },
        aiAdoptAll: "Adopt both",
        aiAdopting: "Adopting…",
        aiAdopted: (item: string) => `${item} adopted.`,
        aiAdoptFailed: (item: string, reason: string) =>
          `${item} was not adopted: ${reason}`,
        aiAdoptSkipped: (item: string) =>
          `${item} was not adopted, because the manual configuration could not be.`,
        aiAgentDiscard: "Discard",
        aiSignInRequest: (name: string) =>
          `The AI is waiting for you to sign in to "${name}" to fetch it again.`,
        aiSignInButton: "Sign in",
        aiDelegateLabel: "Let the AI adopt",
        aiDelegateNote:
          "While this is on, the AI can adopt proposals without asking me. A provider that needs a permission I have not granted is left pending. Adding a provider, deleting one and changing where a provider reads from (its kind, sources, S3 location, IAM Identity Center deployment or endpoint) are never adopted by the AI; they stay pending until I adopt them. It turns off when the connection ends or drops, and is not saved.",
        aiAgentActed: (message: string) => `Done by the AI: ${message}`,
        aiAdoptHeld: (item: string) =>
          `${item} needs access you have not granted yet, so it was left pending. Press "Adopt the providers" to continue.`,
        aiAdoptNeedsConfirmation: (item: string) =>
          `${item}: adding, deleting or changing where a provider reads from needs your own adoption, so it was left pending. Press "Adopt the providers" to continue.`,
        aiAgentRefreshed: (succeeded: number, total: number) =>
          `The AI fetched the providers again (${succeeded} of ${total} succeeded).`,
        previewRun: "Try without saving",
        previewResultsTitle: "Trial run",
        previewNoProfiles:
          "This run produced no profiles. Check the script's filtering, or what the sources actually hold.",
        previewRunning: "Running the preview…",
        previewNotSaved:
          "This is a preview. The script was not installed, and the active configuration, the cache and the fetch state were all left untouched.",
        previewSucceeded: "Preview run. Nothing was saved.",
        previewFailed: "The preview failed. Nothing was saved.",
        previewReason: (code: string, reason: string) => `${code} — ${reason}`,
        previewDetail: (detail: string) => `Reported by the sandbox: ${detail}`,
        previewNoDetail: "The sandbox reported nothing beyond the code.",
        previewSources: (names: string) => `Sources used: ${names}`,
        scriptFailureNames: {
          EXPLICIT_ACTION_REQUIRED: "An explicit user action is required.",
          SCRIPT_SYNTAX_INVALID:
            "The script could not be compiled into a function (syntax error).",
          SCRIPT_IMPORT_UNSUPPORTED:
            "import, eval and Function are not available to a script.",
          SCRIPT_INPUT_OVERSIZED: "The input exceeds the size limit.",
          SCRIPT_OUTPUT_INVALID: "The returned result is not a valid shape.",
          SCRIPT_OUTPUT_OVERSIZED: "The returned result is too large.",
          SCRIPT_NONDETERMINISTIC:
            "The same input produced two different results; a script has to be reproducible.",
          SCRIPT_TIMEOUT:
            "The run exceeded the two-second budget and was stopped. Look for an endless loop or heavy work.",
          SCRIPT_SANDBOX_UNAVAILABLE:
            "The sandbox could not be prepared, so the run never started.",
          SCRIPT_HOST_UNAVAILABLE:
            "No page could be prepared to run the script, so the run never started.",
          SCRIPT_MESSAGE_INVALID:
            "The exchange with the sandbox was not valid.",
          SCRIPT_CONTRACT_MISMATCH:
            "The first argument is the collection of sources; read sources[i].text.",
          SCRIPT_SAMPLE_FAILED: "The run against the sample input failed.",
          SCRIPT_RESULT_INVALID:
            "The script threw, or its result could not be read as a configuration.",
          CONFIGURATION_CHANGED:
            "The active configuration changed during the run.",
          CONFIRMATION_REQUIRED: "Confirmation is required.",
          SCRIPT_SOURCE_MISSING:
            "This machine holds no fetched payload yet. Fetch from a provider first.",
        } as Record<string, string>,
        save: "Save provider",
        connect: "Connect",
        reconnect: "Reconnect",
        fetch: "Fetch / refresh",
        disconnect: "Disconnect",
        retryStatus: "Retry",
        script: "Script",
        preview: "Preview sanitized sample",
        confirm: "Confirm and save",
        loading: "Working…",
        success: "Completed.",
        empty: "No changes.",
        cancelled: "Cancelled.",
        failure: "The operation failed.",
        portalFailures: {
          PORTAL_SIGN_IN_TIMEOUT:
            "Could not confirm the AWS access portal sign-in. Sign in, then press again.",
          PORTAL_WINDOW_REFUSED: "Could not open the AWS access portal window.",
          PORTAL_API_BROKEN:
            "The AWS access portal API returned a response other than expected (possibly a change on the AWS side). You can switch to the OIDC method temporarily on the settings page.",
        },
      };

export type ProviderCopy = ReturnType<typeof providerCopy>;

export type ProviderUiRequest =
  | ProviderIntegrationRequest
  | {
      protocolVersion: 1;
      requestId: string;
      type:
        | "CONNECT_CONFIGURATION_PROVIDER"
        | "FETCH_CONFIGURATION_PROVIDER"
        | "DISCONNECT_CONFIGURATION_PROVIDER"
        | "CANCEL_CONFIGURATION_PROVIDER";
      payload: { providerId: string };
    };

export type ProviderMessageFailureCode =
  | "PROVIDER_MESSAGE_NOT_DELIVERED"
  | "PROVIDER_RESPONSE_INVALID";

export class ProviderMessageError extends Error {
  constructor(readonly code: ProviderMessageFailureCode) {
    super(code);
    this.name = "ProviderMessageError";
  }
}

export const providerMessageFailureCode = (
  error: unknown,
): ProviderMessageFailureCode | null =>
  error instanceof ProviderMessageError ? error.code : null;

export const sendProviderMessage = (
  message: ProviderUiRequest,
): Promise<ProviderIntegrationResponse | null> =>
  new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(message, (raw: unknown) => {
      const delivery = chrome.runtime.lastError;
      const response = validateProviderIntegrationResponse(
        raw,
        message.requestId,
      );
      if (delivery)
        reject(new ProviderMessageError("PROVIDER_MESSAGE_NOT_DELIVERED"));
      else if (!response)
        reject(new ProviderMessageError("PROVIDER_RESPONSE_INVALID"));
      else resolve(response);
    });
  });

export const RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS = 8;
export const RETRYABLE_PROVIDER_MESSAGE_INTERVAL_MS = 200;

export const sendProviderMessageWithRetry = async (
  message: ProviderUiRequest,
  deps: {
    attempts?: number;
    intervalMs?: number;
    send?: typeof sendProviderMessage;
    wait?: (ms: number) => Promise<void>;
  } = {},
): Promise<ProviderIntegrationResponse | null> => {
  const attempts = deps.attempts ?? RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS;
  const intervalMs = deps.intervalMs ?? RETRYABLE_PROVIDER_MESSAGE_INTERVAL_MS;
  const send = deps.send ?? sendProviderMessage;
  const wait =
    deps.wait ??
    ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await send(message);
    } catch (error) {
      const code = providerMessageFailureCode(error);
      if (code !== "PROVIDER_MESSAGE_NOT_DELIVERED" || attempt >= attempts)
        throw error;
      await wait(intervalMs * attempt);
    }
  }
};

export const clockTime = (epochMs: number): string => {
  const at = new Date(epochMs);
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
};

export const remainingSpan = (
  deadlineMs: number,
  locale: ProviderUiLocale,
  nowMs: number = Date.now(),
): string => {
  const minutes = Math.max(0, Math.floor((deadlineMs - nowMs) / 60_000));
  const hours = Math.floor(minutes / 60);
  if (locale === "ja")
    return hours === 0 ? `${minutes}分` : `${hours}時間${minutes % 60}分`;
  return hours === 0 ? `${minutes}m` : `${hours}h ${minutes % 60}m`;
};

export const portalSessionRemaining = (
  deadlineMs: number,
  locale: ProviderUiLocale,
  nowMs: number = Date.now(),
): string => {
  const days = Math.floor(Math.max(0, deadlineMs - nowMs) / 86_400_000);
  if (days < 1) return remainingSpan(deadlineMs, locale, nowMs);
  if (locale === "ja") return `${days}日`;
  return days === 1 ? "1 day" : `${days} days`;
};

export const compactRemaining = (
  deadlineMs: number,
  nowMs: number = Date.now(),
): string => {
  const minutes = Math.max(0, Math.floor((deadlineMs - nowMs) / 60_000));
  const hours = Math.min(99, Math.floor(minutes / 60));
  return `${hours}:${String(minutes % 60).padStart(2, "0")}`;
};

const DEADLINE_IN_SIGHT_MS = 720 * 60 * 60 * 1_000;

export const sessionDeadlineInSight = (
  deadlineMs: number,
  nowMs: number = Date.now(),
): boolean => deadlineMs - nowMs <= DEADLINE_IN_SIGHT_MS;

export const eventTime = (epochMs: number): string => {
  const at = new Date(epochMs);
  return `${clockTime(epochMs)}:${String(at.getSeconds()).padStart(2, "0")}`;
};

const diagnosticCountPart = (event: ProviderDiagnosticEvent): string => {
  if (event.count === undefined) {
    return "";
  }
  if (event.firstAt === undefined) {
    return `×${event.count}`;
  }
  return `×${event.count} ${eventTime(event.firstAt)}–${eventTime(event.at)}`;
};

export const formatProviderDiagnostic = (
  event: ProviderDiagnosticEvent,
): string =>
  [
    eventTime(event.at),
    event.level,
    event.code,
    diagnosticCountPart(event),
    event.detail ?? "",
  ]
    .filter((part) => part.length > 0)
    .join(" · ");

export const boundedText = (value: string, limit: number): string =>
  value.length <= limit ? value : value.slice(0, Math.max(0, limit - 1)) + "…";

export const formatConfigurationDiagnostic = (
  locale: ProviderUiLocale,
  item: Diagnostic,
): string => {
  const copy = providerCopy(locale);
  const context = [item.profile, item.key]
    .filter((value): value is string => Boolean(value))
    .map((value) => boundedText(value, 80))
    .join("/");
  return [
    copy.severityLabel(item.severity),
    boundedText(item.code, 48),
    context,
    boundedText(item.message, 240),
  ]
    .filter((part) => part.length > 0)
    .join(": ");
};

export interface ProviderStatusText {
  text: string;
  alert: boolean;
}

export const codedText = (message: string, code: string | null): string =>
  `${message} (${code && code.length > 0 ? code : "UNSPECIFIED_FAILURE"})`;

export const failureText = (copy: ProviderCopy, code: string | null): string =>
  code !== null && Object.hasOwn(copy.portalFailures, code)
    ? codedText(
        copy.portalFailures[code as keyof ProviderCopy["portalFailures"]],
        code,
      )
    : codedText(copy.failure, code);

export const describeProviderTerminal = (
  copy: ProviderCopy,
  response: ProviderIntegrationResponse,
): ProviderStatusText => {
  if (!response.ok)
    return {
      text: failureText(
        copy,
        response.status?.failureCode ?? response.code ?? "UNSPECIFIED_FAILURE",
      ),
      alert: true,
    };
  const phase = response.status?.phase;
  return {
    text:
      phase === "empty"
        ? copy.empty
        : phase === "cancelled"
          ? copy.cancelled
          : copy.success,
    alert: false,
  };
};

export const describeProviderPhase = (
  copy: ProviderCopy,
  status: ProviderIntegrationResponse["status"] | null | undefined,
): (ProviderStatusText & { terminal: boolean }) | null => {
  if (!status) return null;
  if (status.phase === "loading")
    return { text: copy.loading, alert: false, terminal: false };
  if (status.phase === "success")
    return { text: copy.success, alert: false, terminal: true };
  if (status.phase === "empty")
    return { text: copy.empty, alert: false, terminal: true };
  if (status.phase === "cancelled")
    return { text: copy.cancelled, alert: false, terminal: true };
  if (status.phase === "failure")
    return {
      text: `${failureText(copy, status.failureCode)}`,
      alert: true,
      terminal: true,
    };
  if (status.phase === "idle")
    return {
      text: failureText(copy, "AUTH_PROTOCOL_REJECTED"),
      alert: true,
      terminal: true,
    };
  return null;
};

export type IdentityCenterField =
  | "startUrl"
  | "oidcRegion"
  | "accountId"
  | "roleName"
  | "fetchProfile";

export type IdentityCenterFormValues = Record<IdentityCenterField, string> & {
  readsS3: boolean;
};

export type IdentityCenterFormResult =
  | {
      ok: true;
      deployment: AwsCredentialDeployment;
      fetchIdentity: ProviderFetchIdentity | null;
    }
  | { ok: false; field: IdentityCenterField };

export const identityCenterDeploymentFromValues = (
  values: IdentityCenterFormValues,
): IdentityCenterFormResult => {
  const startUrl = values.startUrl.trim();
  const oidcRegion = values.oidcRegion.trim();
  const accountId = values.accountId.trim();
  const roleName = values.roleName.trim();
  const fetchProfile = values.fetchProfile.trim();
  if (!validateIdentityCenterStartUrl(startUrl))
    return { ok: false, field: "startUrl" };
  if (!validateIdentityCenterRegion(oidcRegion))
    return { ok: false, field: "oidcRegion" };
  let identity: ProviderFetchIdentity | null = null;
  if (fetchProfile.length > 0) {
    identity = { kind: "profile", profileName: fetchProfile };
  } else if (accountId.length > 0 || roleName.length > 0 || values.readsS3) {
    if (!validateIdentityCenterAccountId(accountId))
      return { ok: false, field: "accountId" };
    if (!validateIdentityCenterRoleName(roleName))
      return { ok: false, field: "roleName" };
    identity = { kind: "assignment", accountId, roleName };
  }
  return {
    ok: true,
    deployment: { kind: "identity-center", startUrl, oidcRegion },
    fetchIdentity: identity,
  };
};

export const parseS3Uri = (
  value: string,
): { bucket: string; key: string } | null => {
  if (!value.startsWith("s3://")) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (
    parsed.protocol !== "s3:" ||
    !parsed.hostname ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname === "/" ||
    !isDnsCompatibleS3Bucket(parsed.hostname)
  )
    return null;
  let key: string;
  try {
    key = decodeURIComponent(parsed.pathname.slice(1));
  } catch {
    return null;
  }
  return isExactS3Key(key) ? { bucket: parsed.hostname, key } : null;
};

export const parseS3Location = (
  value: string,
): { bucket: string; key: string; region: string | null } | null => {
  if (value.startsWith("s3://")) {
    const parsed = parseS3Uri(value);
    return parsed ? { ...parsed, region: null } : null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    url.search ||
    url.hash ||
    url.pathname === "/"
  )
    return null;
  const match = /^(.+)\.s3\.([^.]+)\.amazonaws\.com$/.exec(url.hostname);
  if (!match) return null;
  const [, bucket, region] = match;
  if (!isDnsCompatibleS3Bucket(bucket) || !isCommercialAwsRegion(region))
    return null;
  let key: string;
  try {
    key = decodeURIComponent(url.pathname.slice(1));
  } catch {
    return null;
  }
  return isExactS3Key(key) ? { bucket, key, region } : null;
};

export type S3BucketRegionCheck =
  | { kind: "here" }
  | { kind: "elsewhere"; region: string }
  | { kind: "unverified" };

export const checkS3BucketRegion = async (target: {
  bucket: string;
  key: string;
  region: string;
}): Promise<S3BucketRegionCheck> => {
  try {
    const response = await fetch(
      exactS3ObjectUrl({ ...target, expectedVersionId: null }),
      {
        method: "GET",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: networkDeadline(),
      },
    );
    const header = response.headers.get("x-amz-bucket-region")?.trim() ?? null;
    if (
      response.status === 301 &&
      header !== null &&
      header !== target.region &&
      isCommercialAwsRegion(header)
    )
      return { kind: "elsewhere", region: header };
    if (
      (response.status === 200 || response.status === 403) &&
      (header === null || header === target.region)
    )
      return { kind: "here" };
    return { kind: "unverified" };
  } catch {
    return { kind: "unverified" };
  }
};

export type S3LocationGrant =
  | { kind: "granted" }
  | { kind: "denied" }
  | { kind: "elsewhere"; region: string }
  | { kind: "unverified" };

export const grantS3Location = async (
  target: { bucket: string; key: string; region: string },
  giveBack: (origin: string) => Promise<unknown>,
): Promise<S3LocationGrant> => {
  let granted: boolean;
  try {
    granted = await requestExactS3ObjectHostPermissions([target]);
  } catch {
    return { kind: "denied" };
  }
  if (!granted) return { kind: "denied" };
  const check = await checkS3BucketRegion(target);
  if (check.kind === "here") return { kind: "granted" };
  await Promise.resolve()
    .then(() => giveBack(exactS3PermissionOrigin(target)))
    .catch(() => undefined);
  return check.kind === "elsewhere"
    ? { kind: "elsewhere", region: check.region }
    : { kind: "unverified" };
};

export const requestExactS3ObjectHostPermissions = async (
  targets: ReadonlyArray<{ bucket: string; region: string }>,
): Promise<boolean> =>
  chrome.permissions.request({
    origins: [
      ...new Set(targets.map((target) => exactS3PermissionOrigin(target))),
    ],
  });

export const hasExactS3ObjectHostPermissions = async (
  targets: ReadonlyArray<{ bucket: string; region: string }>,
): Promise<boolean> =>
  chrome.permissions.contains({
    origins: [
      ...new Set(targets.map((target) => exactS3PermissionOrigin(target))),
    ],
  });

export const s3UriOfEntry = (
  entry: Extract<ProviderEntry, { kind: "s3" }> | null | undefined,
): string => (entry ? `s3://${entry.bucket}/${entry.key}` : "");

export const providerKindLabel = (
  copy: ProviderCopy,
  kind: ProviderEntryKind,
): string => copy.kindNames[kind];

export const providerEntryDisplayName = (
  copy: ProviderCopy,
  entry: ProviderEntry,
): string => (entry.kind === "project" ? copy.projectProviderName : entry.name);

export const providerSourceKindLabel = (
  copy: ProviderCopy,
  sourceKind: ProviderSourceKind,
): string => copy.sourceKindNames[sourceKind];

export const providerSourceKindHelp = (
  copy: ProviderCopy,
  sourceKind: SelectableProviderSourceKind,
): string => copy.sourceKindHelp[sourceKind];

export const providerSourcesLabel = (
  copy: ProviderCopy,
  entry: ProviderEntry,
): string => {
  const kinds = providerEntrySourceKinds(entry);
  return kinds.length === 0
    ? copy.providerSourcesNone
    : kinds.map((kind) => providerSourceKindLabel(copy, kind)).join(" / ");
};

export type ProviderRowState =
  | ProviderAuthState
  | "disabled"
  | "unreachable"
  | "signed-out"
  | "not-fetched";

export const providerRowState = (
  enabled: boolean,
  authState: ProviderAuthState,
  originsGranted?: boolean,
): ProviderRowState =>
  !enabled
    ? "disabled"
    : authState === "connected" && originsGranted === false
      ? "unreachable"
      : authState;

export const projectProviderRowState = (
  enabled: boolean,
  refresh:
    | Pick<
        ProviderRefreshSummary,
        "lastOutcome" | "lastSuccessAt" | "lastFailureCode"
      >
    | null
    | undefined,
): ProviderRowState =>
  !enabled
    ? "disabled"
    : isProjectSignedOut(refresh)
      ? "signed-out"
      : typeof refresh?.lastSuccessAt === "number"
        ? "connected"
        : "not-fetched";

export const providerRowStateLabel = (
  copy: ProviderCopy,
  state: ProviderRowState,
): string =>
  state === "disabled"
    ? copy.stateDisabled
    : state === "signed-out"
      ? copy.stateSignedOut
      : state === "not-fetched"
        ? copy.stateNotFetched
        : copy.authStateNames[state];

export const providerRowStateMark = (state: ProviderRowState): string =>
  state === "connected"
    ? "●"
    : state === "expired" || state === "unreachable" || state === "signed-out"
      ? "▲"
      : state === "disabled"
        ? "⊘"
        : "○";

export const autoRefreshIntervalLabel = (
  copy: ProviderCopy,
  minutes: AutoRefreshIntervalMinutes,
): string => copy.autoRefreshNames[`${minutes}`];

export const describeSignedIn = (
  user: SignedInUser | null | undefined,
  locale: ProviderUiLocale,
): string | null => {
  if (!user) return null;
  if (user.name !== null && user.email !== null)
    return locale === "ja"
      ? `${user.name}（${user.email}）`
      : `${user.name} (${user.email})`;
  return user.name ?? user.email;
};

export const describeProviderLastFetch = (
  copy: ProviderCopy,
  summary: ProviderRefreshSummary | null | undefined,
  locale: ProviderUiLocale,
): { text: string; alert: boolean } => {
  const when = (at: number): string => new Date(at).toLocaleString(locale);
  if (
    !summary ||
    summary.lastAttemptAt === null ||
    summary.lastOutcome === null
  )
    return { text: copy.lastFetchNever, alert: false };
  if (summary.lastOutcome === "ok")
    return {
      text: copy.lastFetchOk(when(summary.lastAttemptAt)),
      alert: false,
    };
  const failed = copy.lastFetchFailed(
    when(summary.lastAttemptAt),
    summary.lastFailureCode ?? "PROVIDER_FAILED",
  );
  return {
    text:
      summary.lastSuccessAt === null
        ? failed
        : `${failed} ${copy.lastFetchLastSuccess(when(summary.lastSuccessAt))}`,
    alert: true,
  };
};

export interface ProviderEntryInput {
  id: string | null;
  name: string;
  kind: ProviderEntryKind;
  enabled: boolean;
  sources: SelectableProviderSourceKind[];
  s3: { bucket: string; key: string; region: string } | null;
  deployment: AwsCredentialDeployment | null;
  fetchIdentity?: ProviderFetchIdentity | null;
  endpoint: string;
  derivedFrom?: string | null;
}

export const buildProviderEntry = (
  input: ProviderEntryInput,
  existingIds: readonly string[],
): ProviderEntry | null => {
  if (input.kind === "project")
    return {
      id: input.id ?? generateProviderEntryId("project", existingIds),
      name: PROJECT_PROVIDER_NAME,
      kind: "project",
      enabled: input.enabled,
    };
  const name = input.name.trim().slice(0, MAX_PROVIDER_NAME_LENGTH);
  if (name.length === 0) return null;
  const id = input.id ?? generateProviderEntryId(input.kind, existingIds);
  if (input.kind === "s3") {
    const sources = canonicalProviderSourceKinds(input.sources);
    if (!input.deployment || sources.length === 0) return null;
    if (sources.includes("s3") && !input.s3) return null;
    return {
      id,
      name,
      kind: "s3",
      enabled: input.enabled,
      sources,
      region: input.s3?.region ?? "",
      bucket: input.s3?.bucket ?? "",
      key: input.s3?.key ?? "",
      awsDeployment: input.deployment,
      fetchIdentity: input.fetchIdentity ?? null,
      derivedFrom: input.derivedFrom ?? null,
    };
  }
  return {
    id,
    name,
    kind: "loopback",
    enabled: input.enabled,
    endpoint: input.endpoint.trim(),
  };
};

export const formatStorageBytes = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${(bytes / 1024).toFixed(1)} KB`
      : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export const storageItemLabel = (
  copy: ProviderCopy,
  key: SyncableStorageKey,
): string => copy.storageItemNames[key];

export const storageStateLabel = (
  copy: ProviderCopy,
  state: SyncItemState,
): string => copy.storageStateNames[state];

export const heldLocallyDetail = (
  copy: ProviderCopy,
  items: readonly SyncBudgetItem[],
): string =>
  items
    .filter(
      (item) =>
        item.state === "too-large" ||
        item.state === "quota-exceeded" ||
        item.state === "pending",
    )
    .map(
      (item) =>
        `${storageItemLabel(copy, item.key)} (${formatStorageBytes(
          item.compressedBytes,
        )}, ${storageStateLabel(copy, item.state)})`,
    )
    .join(", ");
