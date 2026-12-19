// スクリプトが扱う型の定義である。
//
// スクリプト自体は TypeScript として記述できない。保存した内容はそのまま
// `new Function` に渡され、ビルド手順もコンパイラもサンドボックスに存在しない
// ため、型注釈を記述すると実行時に SyntaxError となる。
//
// ただし、型がスクリプト中に存在する必要はない。型はこのファイルに TypeScript
// として定義されており、エディタはこれを参照する。
//
//   1. このファイルをスクリプトと同じ場所に置く。
//   2. スクリプトの先頭に次の 2 行を記述する。
//
//        // @ts-check
//        /// <reference path="./script.ja.d.ts" />
//
//   3. 入口の関数に次の注釈を 1 行付与する。
//
//        /** @type {Pipeline} */
//        const pipeline = [ … ];
//
//   ポップアップの任意の入口を 2 つ、同じ方法で注釈できる。
//
//        /** @type {Controls} */
//        function controls(context) { … }
//
//        /** @type {VisibleProfiles} */
//        function visibleProfiles(profiles, context) { … }
//
// 以上により、エディタ上で検査される型を得ながら、拡張機能は同じスクリプトを
// 一切変更せずに実行できる。

/**
 * 意味を持つキーの一覧である。すべて任意であり、ここに列挙されていないキーは
 * そのまま素通りする。したがってこれは制限ではなく語彙である。
 *
 * これを列挙する理由は、`Record<string, string>` では、どのキーがその Profile
 * を切替可能にするのかを示せないためである。Profile を出力するスクリプトは
 * それを知っている必要がある。この一覧は `src/domain/configuration.ts` が実際
 * に読み取るものと一致する。
 */
export interface ProfileValues {
  // 何を Assume するか。ロールを指していれば、その Profile は切替可能となる。
  // ロールそのものを記述してもよく、アカウントとロール名から組み立ててもよい。
  role_arn?: string;
  /** 12 桁の数字。`role_name` と対にすると `role_arn` が組み立てられる。 */
  aws_account_id?: string;
  /** 数字の代わりにアカウント名が設定されている場合の、その名前。 */
  aws_account_alias?: string;
  role_name?: string;
  // `role_arn` とアカウント／ロールの対は併記でき、その場合は照合される。ARN と
  // 食い違う対は、いずれか一方が採用されるのではなく拒否される。どちらが意図
  // された値であるかを、この定義から判別できないためである。

  // 何から Assume するか。省略した場合は、実行時に入っているセッションとなる。
  source_profile?: string;
  /** どのセッションから切り替えられるかを限定する。 */
  target_role_name?: string;

  // 表示と着地先。
  /** Console およびこの拡張機能の一覧に表示される名前。 */
  role_name_display?: string;
  /** 同一の項目の古い綴り。role_name_display のほうが優先される。 */
  display_name?: string;
  /**
   * 先頭に `#` を付した 16 進 6 桁。これ以外の値は Console に渡されず、該当の
   * Profile を名指しした診断とともに拒否される。色はスタイルシートに到達する
   * 値であり、その出どころのファイルはこの拡張機能が生成したものではない。
   *
   * 多数の Profile を同じ色にするには、タグを付け（`sws_tags`、
   * またはスクリプトの `tag`）、そのタグに「タグ」
   * の節で色を付ける（`tagRules`）。この値は Profile 自身の色であり、
   * どのタグの規則の色よりも優先される。ただし設定 `preferTagColor`
   * を有効にしたときは規則の色が優先される。
   */
  color?: string;
  /**
   * 受理と検証は行うが、どこからも読み取られない。AESR の設定がこのキーを持って
   * おり、これを理由に設定全体を拒否するほうが不利益が大きいため受理している
   * のみであり、この拡張機能のいずれの画面にも反映されない。画像の表示を期待
   * して設定した場合、到達先のないキーを記述したことになる。
   */
  image?: string;
  /** この Profile から開いたセッションの着地先リージョン。 */
  region?: string;
  /**
   * この Profile を `source_profile` に指定し、自身では `region` を持たない
   * Profile が使用するリージョン。当該 Profile 自身の `region` が存在する場合
   * は、常にそちらが優先される。
   */
  target_region?: string;

  // IDENTITY CENTER。いずれの AWS SDK も読み取るキーであり、この拡張機能も接続
  // を判別するために読み取る。ただし、この経路で AWS に到達する Profile は、
  // ここでは切替可能とならない。ロールを Assume する動作ではないためである。
  sso_session?: string;
  sso_account_id?: string;
  sso_role_name?: string;

  /**
   * Assume したセッションが名乗る名前。CloudTrail の各行が持つ名前でもある。
   * AWS が受け付けるのは `[\w+=,.@-]` の 2〜64 文字。
   *
   * これを読むのは Identity Center による発行だけである。切替に応答するのは
   * Console であり、その場合のセッション名は投げた側の識別子になる。
   */
  role_session_name?: string;

  /**
   * `aws login` が書き込む、サインインで得た assumed-role の ARN。
   * `source_profile`・`aws_account_id`・`role_name`・`role_arn`・
   * `sso_session`・`sso_account_id` のいずれも持たない Profile では、
   * その ARN のアカウントとロール名を表す。セッション名は捨てる。
   * それ以外の Profile にある場合や、`aws` パーティションの
   * assumed-role ARN でない場合は無視する。
   */
  login_session?: string;

  // この拡張機能に固有のキー。これ以外のいずれの実装も読み取らない。
  /**
   * その Profile が一覧上で占める位置。数値であり、大きいほど上位に並ぶ。値を
   * 持たない Profile は、値を持つすべての Profile より下に並ぶ。
   *
   * 観測できるのは結果としての並び順のみである。いずれの画面にも、Profile に
   * 優先度が存在することも、その値も表示されない。したがって、順序を説明でき
   * ない一覧を説明できるのは、それを生成した設定のみとなる。
   */
  sws_priority?: string;
  /**
   * その Profile のタグを、カンマ区切りで列挙したもの。各要素は前後の空白を
   * 除いて小文字にしたうえで、英小文字・数字・`.`・`_`・`-` からなる 1 から
   * 32 文字で、先頭が英小文字か数字でなければならない。合わない要素はその
   * 要素だけが警告とともに捨てられ、Profile は使えるままである。重複は一つに
   * まとめられ、16 個まで保持される。
   *
   * タグは分類するだけであり、タグが何をするかは設定 `tagRules` が決める。
   * 拡張機能がロール名やアカウント名からタグを推測することはない。
   *
   * その Profile の元になった Provider のタグは、最初の段階の前にこの一覧へ
   * 加えられる。したがって最初の段階から、この中に見える。
   */
  sws_tags?: string;
  /**
   * この Profile が到達するアカウントの名前。
   *
   * **Profile ではなくアカウントについての事実**なので、同じアカウントへ
   * 到達する Profile はすべて同じ値を持つべきです。二つが食い違っている
   * ときは、そのアカウントには何も名前を付けません —— どちらかを選ぶのは、
   * 先に来た Profile の名前を付けることになるからです。
   *
   * これがあるのは、他に一般の出どころが無いためです。AWS のアカウント
   * エイリアスは Organization のメンバーアカウントでは空で、Organization が
   * 付けたアカウント名はブラウザ拡張機能からは読めません。
   *
   * 隣にある `aws_account_alias` とは別物です。あちらは身元 ——
   * アカウント番号の代わりに書くものです。
   *
   * 読み手が有効にしているとき、Chrome のタブグループの名前になります。
   * 描くときはタブの帯に収まるよう切られます。
   */
  aws_account_name?: string;
  /**
   * その Profile のセッションを、期限到来前に、利用者への確認なしに Assume し
   * 直すかどうか。明示しない限り無効である。更新は実際の AWS セッションを生成
   * するため、明示的に選択する対象としている。
   *
   * これは要求であり、保証ではない。更新とは、当該の資格情報の取得元セッション
   * から同一の切替を再度実行することであり、その元セッションが存在している必要
   * がある。この拡張機能が Identity Center を通じて発行したセッションは連鎖の
   * 起点であり、その下位に Assume し直す対象が存在しないため、このキーのみで
   * 更新されることはない。
   *
   * これを一度も記述しないスクリプトが生成する Profile は、すべて無効の
   * ままとなる。生成された設定の大半はこの状態にある。
   */
  sws_auto_renew?: string;
  /**
   * その Profile の取得元 Source。記述の方法は `Profile.source` を参照のこと。
   * ここはその値が最終的に格納される場所である。
   */
  sws_source?: string;

  [key: string]: string | undefined;
}

/** 入力される Profile であり、出力される Profile でもある。 */
export interface Profile {
  /** セクション名。先頭の `profile ` は含まない。 */
  name: string;
  /** その設定値。キーは小文字に正規化されている。 */
  values: ProfileValues;
  /**
   * その Profile の取得元 Source を、スクリプトが明示する場合に記述する。出力
   * 側のみの任意項目である。明示しないスクリプトに強制することはできず、その
   * 場合、当該の Profile はスクリプト自身が生成したものとして扱われる。
   *
   * 複数の Source を統合するスクリプトでは記述する価値がある。記述しない場合は
   * すべての Profile がスクリプトに帰属することとなり、スクリプトが
   * その全体の生成元である以上、その情報は正しくとも有用ではない。値は
   * `sws_source` として Profile に書き込まれる。
   */
  source?: string;
}

/** サインインした利用者が到達できるアカウント 1 件分。 */
export interface Assignment {
  accountId: string;
  accountName: string;
  emailAddress: string;
  /** Permission set の名前であり、IAM ロール名ではない。 */
  roles: string[];
}

interface SourceBase {
  providerId: string;
  providerName: string;
  revision: string | null;
  /**
   * この source の元になった Provider のタグ。Provider の名前をタグにしたもの、
   * または IAM Identity Center の Provider が結びついた `[sso-session]` の
   * `sws_tags` であり、タグがなければ空である。
   * 各 Profile の `sws_tags` には、最初の段階の前にすでに加えられている。
   * Provider を見分けたいときにだけ読むこと。
   */
  tags: string[];
}

/**
 * 拡張機能が読み取ったバイト列。INI として解釈できた場合は `profiles` が格納
 * され、解釈できなかった場合（S3 に配置した独自形式の JSON など）は null と
 * なる。その場合は `text` が解析の起点となる。
 */
interface TextSource extends SourceBase {
  text: string;
  profiles: Profile[] | null;
}

export interface ManualSource extends TextSource {
  kind: "manual";
}

export interface S3Source extends TextSource {
  kind: "s3";
  identity: { region: string; bucket: string; key: string };
}

export interface LoopbackSource extends TextSource {
  kind: "loopback";
  identity: { endpoint: string };
}

/**
 * アカウントの一覧。拡張機能が構成するため、解釈済みの状態で渡される。
 *
 * **割り当ては pipeline が走る前に profile になっています**（`sso_account_id`
 * / `sso_role_name` / `aws_account_name` を持ちます）。一覧そのものを見るのは、
 * **profile に載っていないもの**が欲しいとき —— アカウントのメールアドレスや、
 * どの接続から来たか。**結合は自分で書きます**:
 *
 *     (profiles, context) => {
 *       const byAccount = new Map();
 *       for (const source of context.sources)
 *         for (const a of source.assignments ?? [])
 *           byAccount.set(a.accountId, a);
 *       return profiles.map((profile) => {
 *         const found = byAccount.get(profile.values.sso_account_id);
 *         if (!found) return profile;
 *         return { ...profile, values: { ...profile.values } };
 *       });
 *     }
 *
 * **結合が組み込みでないのは、唯一の結び方が無いからです。** 1 つのアカウントは
 * 複数の許可セットを持ち、それぞれが別の profile になります。何をキーにするか
 * は、**アカウント単位で決めたいのか、ロール単位で決めたいのか**で変わります。
 */
export interface IdentityCenterSource extends SourceBase {
  kind: "identity-center";
  identity: { startUrl: string; region: string };
  assignments: Assignment[];
}

/**
 * サインインした AWS Builder ID が到達できるプロジェクト 1 件分。
 */
export interface Project {
  accountId: string;
  /**
   * プロジェクトの名前。前後の空白は落としてあります。名前が無いとき、
   * 制御文字を含むとき、UTF-8 で 256 バイトを超えるときは "" です。
   */
  accountName: string;
  roleArn: string;
  idcInstanceArn: string;
}

/**
 * AWS Builder ID のプロジェクトの一覧。AWS がこのブラウザに返すもの。
 * **多くても 1 つ**で、id が常に "projects" の Provider から来ます。
 *
 * **各プロジェクトは pipeline が走る前に profile になっています**
 * （`aws_account_id` / `role_name`、名前が "" でなければ
 * `aws_account_name`）。名前は `accountName` の `[A-Za-z0-9._@/+=-]`
 * 以外の連なりを `-` にしたもの。英数字が残らない、または INI に
 * 書けない名前になるときは `accountId` です。
 *
 * **ロールの切替ではなく、AWS のプロジェクト用のサインインの入口で
 * 開きます。** 見分けるのは `sws_source = projects` なので、名前を
 * 変えたり飾ったりするときも **`source` は保ってください**。
 */
export interface ProjectSource extends SourceBase {
  kind: "project";
  projects: Project[];
}

export type Source =
  | ManualSource
  | IdentityCenterSource
  | S3Source
  | LoopbackSource
  | ProjectSource;

/**
 * profile を一つ受け取り、一つ返す。**フィールドを一つ変えたいときに
 * 書きます。** パイプラインの他は触らずに済みます。
 *
 * 何もしないなら受け取った profile をそのまま返してください。**渡されたものを
 * 書き換えないこと** —— 組み込みの装飾がそうしているように、新しく作ります。
 */
export type Decorator = (profile: Profile) => Profile;

/**
 * パイプラインの一段。**拡張機能が持っている段の判断を変えたいときに
 * 書きます。**
 *
 * 渡された一覧を受け取り、次の段に見せたい一覧を返します。何もしないなら
 * 受け取ったものをそのまま返してください。
 *
 * どの段もこの同じ型なので、**置き換えたい段があった場所にそのまま置けます。**
 * パイプラインの最初の段が受け取る一覧は空です —— その段が
 * `context.sources` を読む役だからで、それを書くときは source から profile を
 * 組み立て、profile 引数は無視してください。
 */
export type Stage = (
  profiles: Profile[],
  context: { sources: Source[] },
) => Profile[] | Promise<Profile[]>;

/**
 * これを宣言すると、**脚本の残りを引き受けずに、判断を一つだけ変えられます。**
 *
 * 走らせたい段を、走らせたい順に並べてください。変えない `arw.…` は残しておく
 * こと —— そこは拡張機能のもので、改良が届き続けます。変えたいところに自分の
 * `Stage` を置きます。
 *
 *     const pipeline = [arw.nameAccounts, myColours];
 *
 * **脚本が必ず宣言するのはこれだけです。**
 */
export type Pipeline = Stage[];

/**
 * パイプラインが終わったあとの Profile の一つについての期待値です。満たすなら
 * 何も返さず、満たさないなら満たさなかった理由を返します。
 *
 * 満たさなかった期待値は**警告**であり、エラーではありません。設定はそのまま
 * 使われ、食い違いは設定ページに表示され、AI エージェントにも報告されます。
 * 意図を書いておくためのものです。変化した Source で Profile が空になったとき
 * に、黙って受け入れるのではなく気づけるようにします。
 */
export type Expectation = (profiles: Profile[]) => string | null;

/**
 * 結果が満たすべき条件を書くときに、トップレベルの `const expectations` として
 * 宣言します。各要素は `arw.expectProfile`・`arw.expectNoProfile`・
 * `arw.expectCount` で作るか、自分で書きます。
 *
 *     const expectations = [
 *       arw.expectProfile("prod-admin"),
 *       arw.expectCount(1, 500),
 *     ];
 */
export type Expectations = Expectation[];

/**
 * **INI ではないものを公開している接続があるなら、これを宣言してください。**
 *
 * payload はまず INI として読まれます —— 大抵は INI だからで、それで読めた
 * ものについてここで決めることは何もありません。**読めなかったものについて
 * だけ**訊かれます。
 *
 * **プロバイダごとではなく 1 つ**です。source は「どのプロバイダから来たか」
 * 「どのオブジェクトか」を持っているので、**分岐はあなたが書きます**。
 *
 *     function parseSource(source) {
 *       if (source.identity.bucket !== "acme-roles") return null;
 *       return JSON.parse(source.text).roles.map((role) => ({
 *         name: role.name,
 *         values: { role_arn: role.arn },
 *       }));
 *     }
 *
 * **自分のものでない payload には何も返さないでください。** 宣言しない場合と
 * 同じ扱いになります —— その source は何も生まず、設定の残りはそのまま成立
 * します。**Identity Center とプロジェクトの一覧はここを通りません**
 * （INI として読まれないため）。どちらも何も訊きません。
 */
export type ParseSource = (source: Source) => Profile[] | null | undefined;

/**
 * ポップアップに表示する Profile 1 件。`label` は表示する文字列である。
 * `source`・`priority`・`tags` はそれぞれ `sws_source`・`sws_priority`・
 * `sws_tags` から来る。
 */
export interface ListedProfile {
  name: string;
  label: string;
  accountRef: string;
  accountName: string | null;
  roleName: string;
  tags: string[];
  source: string | null;
  priority: number | null;
  region: string | null;
}

/** `Controls` が返す toggle 要素。 */
export interface ToggleControl {
  kind: "toggle";
  id: string;
  label: string;
  default?: boolean;
}

/** `Controls` が返す select 要素に含める option 1 件。 */
export interface SelectOption {
  value: string;
  label: string;
}

/** `Controls` が返す select 要素。 */
export interface SelectControl {
  kind: "select";
  id: string;
  label: string;
  options: SelectOption[];
  default?: string;
}

/** `Controls` が返す要素 1 件。 */
export type Control = ToggleControl | SelectControl;

/** ポップアップの view hook に渡す、開いている session 1 件。 */
export interface ListedSession {
  profileName: string | null;
  accountId: string | null;
  expiresAt: number | null;
}

/**
 * `controls` と `visibleProfiles` に渡す context。両者に同じ `current`、
 * `sessions`、`enterable` を凍結した copy で渡す。`current` は前面タブの
 * session の account と profile、または `null`。`sessions` は開いている
 * session。`enterable` は今切替可能な profile の名前。`controls` の中身は
 * hook ごとに異なる（`Controls` と `VisibleProfiles` を参照）。
 */
export interface PopupViewContext {
  controls: Readonly<Record<string, boolean | string>>;
  current: { accountId: string | null; profileName: string | null } | null;
  sessions: ListedSession[];
  enterable: ReadonlySet<string>;
}

/**
 * ポップアップに任意で設ける controls を返す関数。`pipeline` の隣で、
 * トップレベルの `function controls(context)` として宣言する。式の形では、
 * 返すオブジェクトの `controls` キーに関数を持たせる。async でもよい。
 * `visibleProfiles` が無ければ `controls` は何であっても無視され、ポップアップ
 * は変わらない。`visibleProfiles` があるとき、関数でない `controls`（配列を
 * 含む）は不正であり、phase `describe` の診断になる。
 *
 * 毎回の `visibleProfiles` の直前に sandbox で実行される。ポップアップを
 * 開いたときと、control、順序設定、tag rule、開いている session が変わる
 * たびである。検索欄への入力では実行されない。`controls`、`visibleProfiles` の
 * 順に一度に一つずつ呼び、重ならない。呼び出し中の変更は後の 1 回に
 * まとめる。500 ms の期限は呼び出しごとにある。1 回の呼び出しで得た
 * controls と一覧は一緒に表示する。
 *
 * `context.controls` は、このブラウザのポップアップで選んだ状態を id ごとに
 * 持ち、今の宣言が返さない id も含む。ポップアップで一度も変えていない id は
 * 存在しないため、`context.controls.archived ?? false` のように既定値と
 * 合わせて読む。
 *
 * controls は 6 個まで。各 `id` は
 * `/^[A-Za-z][A-Za-z0-9_-]{0,31}$/` に合い、重複しない。各 label は前後を
 * trim した後で 1〜40 文字。select の option は 2〜12 個で、`value` は
 * 1〜64 文字かつ重複せず、label は前後を trim した後で 1〜40 文字。
 * toggle の `default` は省略時に false。select は省略時に最初の option の
 * `value` で、指定時は value の一つでなければならない。他のキーは無視する。
 *
 * 状態はこのブラウザだけに id ごとに保存され、同期されない。宣言が変わっても
 * id の状態は保たれ、一度外して後で戻した control は選んだ状態を取り戻す。
 * 保存するのはポップアップで変えた状態だけで、既定値は保存しない。
 *
 * throw、不正な一覧を返すこと、500 ms を超えることのいずれかで、ポップアップ
 * は既定の一覧を表示し、その opening の残りは controls を隠して
 * `visibleProfiles` を呼ばず、phase `controls` の `POPUP_VIEW_HOOK_FAILED`
 * を記録する。
 */
export type Controls = (
  context: PopupViewContext,
) => Control[] | Promise<Control[]>;

/**
 * ポップアップの任意の表示 hook。`pipeline` の隣でトップレベルの
 * `function visibleProfiles(profiles, context)` として宣言する。式の形では返す
 * オブジェクトに `visibleProfiles` キーを持たせられる。ポップアップを開いたとき
 * と、一覧入力（control、順序設定、tag rule、開いている session）が変わるたび
 * sandbox で実行される。`controls` があれば毎回その直後に呼ぶ。検索欄への入力
 * では実行されない。
 *
 * `profiles` は設定の全 listed profile をポップアップの順序設定で並べたもの。
 * 表示する profile の名前または Profile オブジェクトを、順番どおり配列で返す。
 * 不明な名前と重複は捨て、空配列も有効である。
 *
 * 結果に対してポップアップは、到達可能なものだけにする規則、検索欄（現在と同じ
 * く検索で順位付け）、tag button、検索中だけ表示する tags、前面ページの account
 * scope を引き続き適用する。開いている session は上に残し、profile は一つの
 * group にする。
 *
 * throw、別の値を返すこと、500 ms を超えることのいずれかで、ポップアップは既定
 * の一覧を表示し、その opening の残りは controls を隠し、
 * `POPUP_VIEW_HOOK_FAILED` の診断を記録する。引数は凍結した copy であり、関数は
 * async でもよい。
 *
 *     function controls(context) {
 *       const all = { kind: "toggle", id: "all", label: "All profiles" };
 *       if (context.sessions.length === 0) return [all];
 *       return [all, { kind: "toggle", id: "open", label: "Open only" }];
 *     }
 *
 *     function visibleProfiles(profiles, context) {
 *       const open = new Set(context.sessions.map((s) => s.profileName));
 *       if (context.controls.open)
 *         return profiles.filter((profile) => open.has(profile.name));
 *       if (context.controls.all) return profiles;
 *       return profiles.filter((profile) => profile.tags.includes("daily"));
 *     }
 */
export type VisibleProfiles = (
  profiles: ListedProfile[],
  context: PopupViewContext,
) => Array<string | ListedProfile> | Promise<Array<string | ListedProfile>>;

/**
 * `arw.parseName` が読む名前。3 つの形を認識します: IAM のロール ARN
 * (`arn:<partition>:iam::<account>:role/<path>/<name>`)、assumed-role の ARN
 * (`arn:<partition>:sts::<account>:assumed-role/<role>/<session>`)、そして
 * 裸のロール名 `AWSReservedSSO_<permission set>_<suffix>`。
 */
export type IamName =
  | {
      readonly kind: "role-arn";
      readonly partition: string;
      readonly accountId: string;
      readonly path: string;
      readonly roleName: string;
      readonly permissionSet: string | null;
    }
  | {
      readonly kind: "assumed-role-arn";
      readonly partition: string;
      readonly accountId: string;
      readonly roleName: string;
      readonly sessionName: string;
      readonly permissionSet: string | null;
    }
  | {
      readonly kind: "reserved-role-name";
      readonly roleName: string;
      readonly permissionSet: string;
    };

/**
 * 拡張機能が持っている段。変換の中では `arw` として見えます。
 *
 * **違えたい理由が無いところは、自分で書かずにこれを使ってください。**
 * 脚本へ写すのではなく渡しているので、何も編集しなくても改良が届きます。
 */
export interface BuiltInStages {
  /**
   * profile がどのアカウントのどのロールを指すかを読みます。**拡張機能が
   * 切り替えに使うのと同じ規則・同じコードです。** 順序は `role_arn`、
   * 次に `aws_account_id` と `role_name`、次に `sso_account_id` と
   * `sso_role_name`。先に揃ったものが勝ち、SSO の組は **両方あるときだけ**
   * 数えます。
   *
   * `accountRef` は 12 桁のアカウント ID で、`aws_account_id` や
   * `sso_account_id` に別名を書いてある profile ではその別名です。完全な
   * 対象を持たない profile では `null` を返すので、フィールドを読む前に確かめて
   * ください。結果は凍結されています。
   */
  roleOf(
    profile: Profile,
  ): { readonly accountRef: string; readonly roleName: string } | null;
  /**
   * IAM や Identity Center の文字列に含まれる名前を読みます。IAM のロール
   * ARN、assumed-role の ARN、裸の `AWSReservedSSO_<permission set>_<suffix>`
   * のロール名のいずれかです。それ以外は `null` を返します。前後の空白は
   * 無視します。
   *
   * permission set は `AWSReservedSSO_` と **最後の `_`** の間すべてで、suffix
   * がちょうど 16 桁の小文字の 16 進数のときだけ取ります。そのため set 名に
   * `_` を含められます。結果は凍結されています。
   */
  parseName(text: string): IamName | null;
  /**
   * `aws_account_name` を持っていない profile にそれを書きます。Chrome の
   * タブグループの名前になる値です。
   *
   * profile 名が「どの環境の」「何」の形でないなら、**差し替えてください**。
   * この段は、**他より語数の少ない profile 名がひとつだけあればそれを**（毎日
   * 使うアカウントに手で付けた短い呼び名です）、無ければ**そのアカウント自身の
   * profile 群が一致している部分**をアカウント名とみなします。推測はしません:
   * profile が 1 本しか無いアカウントや、2 つのアカウントが同じ名前に至る場合
   * は、何も付けません。
   */
  nameAccounts: Stage;
  /**
   * 各装飾を、すべての profile に順に当てます。**フィールド単位の変更は
   * ここへ。**
   *
   * 装飾を一つ外せばそのフィールドは触られなくなり、自分のものを足せば
   * 他と一緒に走ります。
   */
  decorate(...decorators: Decorator[]): Stage;
  /**
   * **何も言っていないフィールドを埋めます。言っているものは上書きしません。**
   * 鍵ごとに導出をひとつ渡してください。
   *
   * 編集の大半はここです。`color: (profile) => …` と書けば、色を持たない
   * profile すべての色が決まります。その色は profile 自身の色になり、
   * `preferTagColor` を有効にしない限り、どのタグの規則の色よりも優先されます。
   * ロールやアカウントで色分けするなら、`tag`
   * とタグの規則の色を使ってください。
   * **どの導出も、届いたときの profile を
   * 見ます** —— 既定値を別の既定値の上に組み立てることはできません。
   */
  defaults(
    derivations: Record<
      string,
      (profile: Profile) => string | null | undefined
    >,
  ): Stage;
  /**
   * **既に何か言っているフィールドを、上から書き替えます。** 値が「代わり」
   * ではなく「こう決めた」ものであるときに使ってください —— アカウント名の
   * 対応表、常にこの色にしたい、といった場合です。形は `defaults` と同じで、
   * 違いは上書きするかどうかだけ。
   *
   * **導出が何も返さなければ、その profile のそのフィールドは触りません。**
   * 対応表が知っている名前にだけ答えて、残りは黙る、という書き方はこれです。
   * どの導出も、届いたときの profile を見ます。
   */
  assign(
    derivations: Record<
      string,
      (profile: Profile) => string | null | undefined
    >,
  ): Stage;
  /**
   * 一致した各 profile の `sws_tags` に `tag` を足します。一致しないものには
   * 触りません。他の行が設定したタグを上書きしてしまう `assign({ sws_tags })`
   * の代わりに使ってください。
   *
   * `match` は profile 名の完全一致の文字列、名前に当てはめる RegExp、または
   * profile を受け取る関数です。既に持っているタグは重ねて足しません。
   * 形に合わないタグ名は、段を作る時点で例外になります。パイプラインを走らせた
   * ときに黙ってタグが欠けるのではなく、誤りとして現れるようにするためです。
   *
   * 既に 16 個のタグを持つ profile（数え方は `sws_tags` と同じ）に足すと、
   * パイプラインを走らせたときに段が例外を投げます。タグが黙って欠ける
   * ことはありません。既に持っているタグでは投げません。`match` に選ばれ
   * ない profile は数えません。
   *
   * スクリプトで profile を色分けするにはタグを使います。色は「タグ」
   * の節（`tagRules`）でタグに付けます。既定のスクリプトはロールから
   * `admin`・`poweruser`・`readonly` のタグを付け、
   * 拡張機能はこの三つのタグに色付きの規則を一度だけ追加します。
   */
  tag(
    tag: string,
    match: string | RegExp | ((profile: Profile) => boolean),
  ): Stage;
  /**
   * いずれかの Profile の名前が合えば満たします。pattern は完全一致の文字列か、
   * 名前に当てはめる RegExp です。
   */
  expectProfile(pattern: string | RegExp): Expectation;
  /**
   * どの Profile の名前も合わなければ満たします。pattern は完全一致の文字列か、
   * 名前に当てはめる RegExp です。
   */
  expectNoProfile(pattern: string | RegExp): Expectation;
  /**
   * Profile の件数が `min` 以上で、与えたときは `max` 以下なら満たします。
   * 上限をなくすには `max` を省きます。
   */
  expectCount(min: number, max?: number): Expectation;
}

/**
 * 提案が変えてよい設定。`settings` のファイルとして渡します。変えるキーだけを
 * 書いてください。結果は完全で有効な組でなければなりません。`schemaVersion` は
 * 含めません。
 */
export interface UiSettingsPatch {
  lifecycleAutomationEnabled?: boolean;
  locale?:
    | "en"
    | "ja"
    | "zh-CN"
    | "zh-TW"
    | "ko"
    | "de"
    | "fr"
    | "es"
    | "pt-BR"
    | "system";
  theme?: "system" | "light" | "dark";
  /** 0 から 60。 */
  renewalNoticeSeconds?: number;
  profileOrder?: "name" | "usage" | "priority";
  sameAccountSwitching?: boolean;
  sameAccountEntry?: "ask" | "add" | "replace";
  /** 常に "profile" を含み、重複は不可です。 */
  effectiveColumns?: Array<
    | "profile"
    | "display"
    | "target"
    | "account"
    | "color"
    | "tags"
    | "origin"
    | "renew"
    | "uses"
    | "usable"
  >;
  /** 八つのキーすべてを、それぞれ真偽値で書きます。 */
  consoleEnhancements?: ConsoleEnhancements;
  /** 1 から 60。 */
  renewBeforeMinutes?: number;
  /**
   * タグごとの、ポップアップへの出し方。タグ一つに規則一つで、同じタグの規則は
   * 二つ置けず、32 個まで保持します。
   *
   * `"search"` は、検索欄が空のときは一覧から外し、検索すると現れます。複数の
   * タグを持つ Profile は、どれか一つでも `"search"` なら隠れます。開いている
   * セッションと、いま見ているアカウントには出ます。
   *
   * `"always"` は既定で、Profile を隠しません。
   *
   * インストールまたは更新の後、拡張機能は `admin`・`poweruser`・`readonly`
   * のうち規則のないタグに、色付きの規則を追加します。追加は一度だけで、
   * 後で消した規則をもう一度追加することはありません。
   */
  tagRules?: Array<{
    /** 小文字の英数字と `.` `_` `-`。1 から 32 文字で、英数字で始まります。 */
    tag: string;
    listed: "always" | "search";
    /**
     * 小文字の `"#rrggbb"`。このタグを持ち、自身の `color` を持たない Profile
     * の色になります。`preferTagColor` が true なら、このタグを持つすべての
     * Profile の色になります。色を持つ規則が複数当たるときは、一覧の上の規則
     * が勝ちます。
     */
    color?: string;
    /**
     * -1000000 から 1000000 の整数。このタグを持ち、自身の `sws_priority` を
     * 持たない Profile の `sws_priority` になります。一覧の上の規則が勝ちます。
     * 効くのは `profileOrder` が `"priority"` のときだけです。
     */
    priority?: number;
  }>;
  /**
   * true なら、色のある規則に当たるタグを持つ Profile は、自身の `color` が
   * あっても規則の色になります。AESR から移した設定のように、すべての
   * Profile に `color` が書いてあるときに使います。並び順の重みは変わらず、
   * Profile 自身の `sws_priority` はどの規則の `priority` よりも優先されます。
   * 既定は false です。
   */
  preferTagColor?: boolean;
  /**
   * false にすると、まだ設定していない IAM Identity Center のポータルを
   * 開いていても、設定ページ・ツールバーのアイコン・ポップアップで
   * 追加を案内しません。
   * 既定は true です。
   */
  detectOpenPortals?: boolean;
  /**
   * 分単位で 10 から 1440。ポップアップか設定ページを開いたとき、
   * 取得からこの時間を過ぎた Provider を取り直します。
   * `"manual"` にすると取り直しません。サインインや接続の直後と手動の
   * Fetch では取り直します。
   * 既定は 60 です。
   */
  providerCacheMaxAgeMinutes?: number | "manual";
}

export interface ConsoleEnhancements {
  headerTint: boolean;
  quietSignOut: boolean;
  renewalNotice: boolean;
  japaneseMenuFit: boolean;
  tabGrouping: boolean;
  sessionChooserNames: boolean;
  signedOutDialogGuard: boolean;
  resumePrompt: boolean;
}

/**
 * Provider を、`providers` のファイルとして渡します。
 * 変更後の全件の JSON 配列です。
 * `id` は変える entry を指し、無ければ追加されます。
 * `derivedFrom` はそのまま保つので、書かないでください。
 */
export type ProviderEntry =
  | S3ProviderEntry
  | LoopbackProviderEntry
  | ProjectProviderEntry;

export interface ProviderEntryBase {
  id?: string;
  /** 表示できる文字だけで、1 から 64 文字。前後に空白を置けません。 */
  name: string;
  enabled: boolean;
}

export interface S3ProviderEntry extends ProviderEntryBase {
  kind: "s3";
  /** 一つ以上。"identity-center" は Identity Center でサインインします。 */
  sources: Array<"identity-center" | "s3">;
  /** sources に "s3" が無ければ空文字列です。 */
  region: string;
  bucket: string;
  key: string;
  awsDeployment: {
    kind: "identity-center";
    startUrl: string;
    oidcRegion: string;
  };
  /** sources に "s3" があれば必須。無ければ null でかまいません。 */
  fetchIdentity: { accountId: string; rolePatterns: string[] } | null;
  derivedFrom?: string | null;
}

export interface LoopbackProviderEntry extends ProviderEntryBase {
  kind: "loopback";
  endpoint: string;
}

/**
 * このブラウザがサインインしている AWS Builder ID のプロジェクト。トークンも
 * アドレスも、他のキーも持ちません。**ブラウザに多くても 1 つ**で、id は常に
 * "projects"。追加するときは `id` を書かないでください。
 */
export interface ProjectProviderEntry extends Omit<ProviderEntryBase, "name"> {
  id?: "projects";
  kind: "project";
  /**
   * 名前は拡張機能が「AWS projects」に決めるので、書かないでください。
   * 書いても置き換えられます。
   */
  name?: string;
}
