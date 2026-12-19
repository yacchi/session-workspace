// Type definitions for a script.
//
// A script cannot be written in TypeScript. What is saved is passed to
// `new Function` unchanged, and the sandbox has no build step and no compiler,
// so a type annotation in a script is a SyntaxError at run time.
//
// The types do not have to be in the script. They are defined here, in
// TypeScript, and an editor reads them:
//
//   1. Keep this file next to the script.
//   2. Add these two lines at the top of the script:
//
//        // @ts-check
//        /// <reference path="./script.d.ts" />
//
//   3. Annotate the entry point:
//
//        /** @type {Pipeline} */
//        const pipeline = [ … ];
//
//   Two optional popup entry points use the same annotation:
//
//        /** @type {Controls} */
//        function controls(context) { … }
//
//        /** @type {VisibleProfiles} */
//        function visibleProfiles(profiles, context) { … }
//
// The script is then checked in the editor and still runs in the extension
// unchanged.

/**
 * The keys that have meaning. All are optional, and any other key is passed
 * through unchanged, so this is a vocabulary rather than a restriction.
 *
 * `Record<string, string>` does not state which key makes a profile
 * switchable, which a script that emits profiles has to know. This list is
 * what `src/domain/configuration.ts` reads.
 */
export interface ProfileValues {
  // What to assume. A profile is switchable when it names a role, either
  // directly or as an account and a role name to build one from.
  role_arn?: string;
  /** Twelve digits. With `role_name`, `role_arn` is built from the pair. */
  aws_account_id?: string;
  /** The account name, where one is set instead of the digits. */
  aws_account_alias?: string;
  role_name?: string;
  // `role_arn` and the account/role pair may both be set, in which case they
  // are compared: a pair that disagrees with the ARN is rejected rather than
  // one of the two being chosen, because neither can be shown to be intended.

  // What to assume it from. Absent means the current session.
  source_profile?: string;
  /** Restricts which session may be switched from. */
  target_role_name?: string;

  // Display and destination.
  /** The name shown in the Console and in this extension's list. */
  role_name_display?: string;
  /** The older spelling of the same setting; role_name_display wins. */
  display_name?: string;
  /**
   * Six hex digits with a leading `#`. Any other value is rejected with a
   * diagnostic naming the profile and is not passed to the Console: a colour
   * reaches a stylesheet, and the file it came from was not written by this
   * extension.
   *
   * To colour many profiles alike, give them a tag (`sws_tags`, or `tag` in a
   * script) and give the tag a colour in the Tags section (`tagRules`). This
   * value is the profile's own colour and beats every tag rule's colour, unless
   * the `preferTagColor` setting is on.
   */
  color?: string;
  /**
   * Accepted and validated, but never read. AESR configurations carry it, and
   * rejecting those configurations over it would be worse; no surface in this
   * extension displays it. Setting it in the expectation of an image has no
   * effect.
   */
  image?: string;
  /** The region a session opened from this profile lands in. */
  region?: string;
  /**
   * The region used by profiles that name this one as their `source_profile`
   * and set no `region` of their own. A `region` on the profile itself always
   * wins.
   */
  target_region?: string;

  // Identity Center. Every AWS SDK reads these, and this extension reads them
  // to identify a connection. A profile that reaches AWS this way is never
  // switchable here, because it does not assume a role.
  sso_session?: string;
  sso_account_id?: string;
  sso_role_name?: string;

  /**
   * What the assumed session calls itself, and so the name every CloudTrail
   * line carries. AWS takes 2 to 64 of `[\w+=,.@-]`.
   *
   * Only an Identity Center issue reads it: a switch is answered by the
   * Console, which names the session after the identity that posted it.
   */
  role_session_name?: string;

  /**
   * Written by `aws login`: the assumed-role ARN the sign-in produced. On a
   * profile that sets none of `source_profile`, `aws_account_id`,
   * `role_name`, `role_arn`, `sso_session` and `sso_account_id`, it stands
   * for the account and role name in that ARN; the session name is dropped.
   * Anywhere else, or when it is not an assumed-role ARN in the `aws`
   * partition, it is ignored.
   */
  login_session?: string;

  // Specific to this extension. Nothing else reads them.
  /**
   * The profile's position in the list. A number; higher sorts nearer the
   * top, and a profile without one sorts below every profile with one.
   *
   * Only the resulting order is visible. No screen states that a profile has
   * a priority or what it is, so an order that cannot be explained from the
   * screen is explained only by the configuration that produced it.
   */
  sws_priority?: string;
  /**
   * The profile's tags, comma-separated. Each is trimmed and lowercased, and
   * must then be lowercase letters, digits, `.`, `_` and `-`, 1 to 32
   * characters, starting with a letter or digit. One that is not is dropped
   * with a warning, and the profile stays usable. Repeats count once; at most
   * 16 are kept.
   *
   * Tags only classify. What a tag does is set by the `tagRules` setting.
   * The extension never guesses a tag from a role or account name.
   *
   * Tags of the provider the profile comes from are added to this list before
   * the first stage, so the first stage already sees them here.
   */
  sws_tags?: string;
  /**
   * What the account this profile reaches is called.
   *
   * A fact about the ACCOUNT rather than about this profile, so every profile
   * reaching the same account should carry the same value. Where two of them
   * disagree, nothing is named after that account at all — picking one would
   * name it after whichever profile came first.
   *
   * It exists because there is no other general source. AWS's own account
   * alias is empty for a member account of an Organization, and the name an
   * Organization gives an account cannot be read from a browser extension.
   *
   * Not `aws_account_alias`, which is next to it and means something else: an
   * identity, an alternative to writing the account number.
   *
   * Used to name a Chrome tab group, when the reader has that turned on. Cut
   * to fit the tab strip when drawn.
   */
  aws_account_name?: string;
  /**
   * Whether the profile's session is re-assumed before it expires, without
   * asking. Off unless set: a renewal creates a real AWS session, so it is
   * opted into.
   *
   * It is a request, not a guarantee. Renewing means posting the same switch
   * again from the session the credentials came from, so that session has to
   * exist. A session this extension issued through Identity Center is the
   * base of its own chain, with nothing below it to be re-assumed from, so
   * this key alone does not renew one.
   *
   * A script that never sets it leaves every profile it produces off,
   * which is the state of most generated configurations.
   */
  sws_auto_renew?: string;
  /**
   * The source a profile came from. See `Profile.source`, which is how it is
   * written; this is where that value ends up.
   */
  sws_source?: string;

  [key: string]: string | undefined;
}

/** A profile, both as input and as output. */
export interface Profile {
  /** The section name, without the `profile ` prefix. */
  name: string;
  /** Its settings, keys lower-cased. */
  values: ProfileValues;
  /**
   * The source a profile came from, if the script states it. Output only, and
   * optional: a script that does not state it cannot be made to, and those
   * profiles are read as the script's own.
   *
   * Worth setting when a script merges several sources. Otherwise every
   * profile is attributed to the script, which is correct but not
   * useful when the script produced all of them. The value is written
   * into the profile as `sws_source`.
   */
  source?: string;
}

/** One account the signed-in user can reach. */
export interface Assignment {
  accountId: string;
  accountName: string;
  emailAddress: string;
  /** Permission set names, not IAM role names. */
  roles: string[];
}

interface SourceBase {
  providerId: string;
  providerName: string;
  revision: string | null;
  /**
   * The tags of the provider this source comes from: the provider's name made
   * into a tag, or the sws_tags of the [sso-session] an IAM Identity Center
   * provider is linked to. Empty when it has none. They are already added to
   * each profile's sws_tags before the first stage; read this only to tell
   * providers apart.
   */
  tags: string[];
}

/**
 * The bytes the extension read. `profiles` is filled in when they parse as an
 * INI and is null when they do not (a custom JSON in S3, for example), in
 * which case `text` is where parsing starts.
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
 * An account listing. Composed by the extension, so it arrives parsed.
 *
 * Its assignments become profiles before your pipeline runs, carrying
 * `sso_account_id`, `sso_role_name` and `aws_account_name`. Reach for the
 * listing itself when you want something those do not carry — the address on
 * the account, or which connection it came from — and join it back yourself:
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
 * The join is yours to write because there is no one join: an account has many
 * permission sets and each becomes its own profile, so what you match on
 * depends on whether you are deciding something per account or per role.
 */
export interface IdentityCenterSource extends SourceBase {
  kind: "identity-center";
  identity: { startUrl: string; region: string };
  assignments: Assignment[];
}

/** One project the signed-in AWS Builder ID can reach. */
export interface Project {
  accountId: string;
  /**
   * The project's name without spaces at either end. "" when it has none, or
   * when it holds a control character or exceeds 256 bytes of UTF-8.
   */
  accountName: string;
  roleArn: string;
  idcInstanceArn: string;
}

/**
 * The projects of an AWS Builder ID, as AWS lists them to this browser. At
 * most one such source, from the provider whose id is always "projects".
 *
 * Each project becomes a profile before your pipeline runs, carrying
 * `aws_account_id`, `role_name` and, unless the name is "", `aws_account_name`.
 * It is named after `accountName`, every run of characters outside
 * `[A-Za-z0-9._@/+=-]` replaced by `-`, or after `accountId` when that leaves
 * no letter or digit or a name an INI cannot hold.
 *
 * It opens through AWS's sign-in entry for projects, not by switching role,
 * and is recognised by `sws_source = projects`: keep its `source` when you
 * rename or decorate it.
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
 * One profile in, one profile out. Write one to change a single field and
 * leave the rest of the pipeline alone.
 *
 * Return the profile unchanged to decline. Do not mutate the one you are
 * given: build a new one, as the built-in decorators do.
 */
export type Decorator = (profile: Profile) => Profile;

/**
 * One step of a pipeline. Write one when a stage the extension ships decides
 * something differently from how you want it decided.
 *
 * Take the list you are given, return the list you want the next stage to see.
 * Return the input unchanged to do nothing.
 *
 * Every stage has this same type, so yours can go wherever the one you are
 * replacing was — including first: the sources are read before the pipeline
 * runs, so the first stage is handed everything they carry. `context.sources`
 * is there for the rarer case where you want the raw payload instead.
 */
export type Stage = (
  profiles: Profile[],
  context: { sources: Source[] },
) => Profile[] | Promise<Profile[]>;

/**
 * Declare one of these and you can change one decision without owning the rest
 * of the script.
 *
 * List the stages you want, in the order you want them run. Keep the `arw.…`
 * entries you are not changing: those are the extension's own, and they keep
 * improving. Put a `Stage` of your own where you want something else.
 *
 *     const pipeline = [arw.nameAccounts, myColours];
 *
 * This is the only thing a script has to declare.
 */
export type Pipeline = Stage[];

/**
 * One expectation on the finished profiles, checked after the pipeline has
 * run. Return nothing when it holds, and the reason it does not when it does
 * not.
 *
 * A failed expectation is a warning, not an error: the configuration is still
 * used, and the mismatch is shown on the options page and reported to an AI
 * agent. Use them to state what you intend, so that a change in the sources
 * that empties a profile list is noticed rather than silently accepted.
 */
export type Expectation = (profiles: Profile[]) => string | null;

/**
 * Declare this, as a top-level `const expectations`, to state what the result
 * must meet. Build each entry with `arw.expectProfile`, `arw.expectNoProfile`
 * or `arw.expectCount`, or write one yourself.
 *
 *     const expectations = [
 *       arw.expectProfile("prod-admin"),
 *       arw.expectCount(1, 500),
 *     ];
 */
export type Expectations = Expectation[];

/**
 * Declare this if a connection publishes something that is not an INI.
 *
 * Every payload is read as an INI first, because it usually is one — and when
 * that works there is nothing here for you to decide. You are asked only about
 * the payloads that reading could not read.
 *
 * One function, not one per provider: the source tells you which provider it
 * came from and which object it is, so the branch is yours to write.
 *
 *     function parseSource(source) {
 *       if (source.identity.bucket !== "acme-roles") return null;
 *       return JSON.parse(source.text).roles.map((role) => ({
 *         name: role.name,
 *         values: { role_arn: role.arn },
 *       }));
 *     }
 *
 * Return nothing for a payload that is not yours, which is also what declaring
 * no parser says about every payload: that source contributes nothing, and the
 * rest of the configuration still stands. An Identity Center listing or a
 * project list never reaches here: neither is read as an INI, and neither
 * needs anything answered.
 */
export type ParseSource = (source: Source) => Profile[] | null | undefined;

/**
 * One profile as the popup lists it. `label` is the text shown. `source`,
 * `priority` and `tags` come from `sws_source`, `sws_priority` and `sws_tags`.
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

/** A toggle that `Controls` returns. */
export interface ToggleControl {
  kind: "toggle";
  id: string;
  label: string;
  default?: boolean;
}

/** One option of a select that `Controls` returns. */
export interface SelectOption {
  value: string;
  label: string;
}

/** A select that `Controls` returns. */
export interface SelectControl {
  kind: "select";
  id: string;
  label: string;
  options: SelectOption[];
  default?: string;
}

/** One control that `Controls` returns. */
export type Control = ToggleControl | SelectControl;

/** An open session supplied to the popup view hook. */
export interface ListedSession {
  profileName: string | null;
  accountId: string | null;
  expiresAt: number | null;
}

/**
 * The context passed to `controls` and `visibleProfiles`. `controls` holds
 * states by id, differing between the two (see `Controls`, `VisibleProfiles`).
 * `current` is the account and profile of the front tab's session, or `null`.
 * `sessions` is the open sessions. `enterable` is the names of profiles that
 * can be switched to now.
 */
export interface PopupViewContext {
  controls: Readonly<Record<string, boolean | string>>;
  current: { accountId: string | null; profileName: string | null } | null;
  sessions: ListedSession[];
  enterable: ReadonlySet<string>;
}

/**
 * Beside `pipeline`, `controls` is declared only as a function: a top-level
 * `function controls(context)` in the body form, or a `controls` key holding a
 * function in the expression form. It may be async. It returns the controls to
 * show (`Control[]`) under the same limits as before: at most 6, toggle or
 * select, unique `id` matching `/^[A-Za-z][A-Za-z0-9_-]{0,31}$/`, labels 1–40
 * characters after trimming, a select with 2–12 options of unique 1–64
 * character values, a toggle's absent `default` is false, a select's is its
 * first option.
 *
 * Without a `visibleProfiles` function, `controls` is ignored whatever it is
 * and the popup is unchanged. With `visibleProfiles`, a non-function
 * `controls` (an array included) is invalid: default list, no controls,
 * `POPUP_VIEW_HOOK_FAILED` with phase `describe`.
 *
 * `controls(context)` runs in the sandbox right before every
 * `visibleProfiles` call: when the popup opens, and when a control, the order
 * setting, the tag rules or the open sessions change. Typing in the search box
 * runs neither. One call at a time: `controls`, then `visibleProfiles`, never
 * overlapping; changes during a call fold into one later call. Each call has
 * its own 500 ms deadline. The controls and the list a call produced are shown
 * together.
 *
 * Here `context.controls` is the states chosen in the popup in this browser by
 * id, including ids no longer returned; an id never changed in the popup is
 * absent: read it with its default, as in `context.controls.archived ?? false`.
 *
 * States are kept in this browser only, not synced, by id. A declaration change
 * keeps the state of an id; a control dropped and returned later gets its
 * chosen state back. Only a change made in the popup is stored; defaults are
 * never stored.
 *
 * Return at most 6 controls. Each `id` must match
 * `/^[A-Za-z][A-Za-z0-9_-]{0,31}$/` and be unique. Each label must be 1–40
 * characters after trimming. A select has 2–12 options with unique `value`s of
 * 1–64 characters and labels of 1–40 characters after trimming. A toggle's
 * absent `default` is false. A select's absent `default` is the first option's
 * value, and a present one must be one of the values. Other keys are ignored.
 *
 * `controls` throwing, returning an invalid list or taking longer than 500 ms:
 * the popup lists its default list, hides the controls for the rest of that
 * opening, stops calling `visibleProfiles` in that opening and records
 * `POPUP_VIEW_HOOK_FAILED` with phase `controls` and the code.
 */
export type Controls = (
  context: PopupViewContext,
) => Control[] | Promise<Control[]>;

/**
 * The optional popup view hook. Beside `pipeline`, a script may declare a
 * top-level `function visibleProfiles(profiles, context)`; in the expression
 * form, the returned object may carry a `visibleProfiles` key. It runs in the
 * sandbox when the popup opens and whenever a list input changes: a control,
 * the order setting, the tag rules or the open sessions. Typing in the search
 * box does not run it. When `controls` is declared, it runs right after
 * `controls`.
 *
 * `profiles` contains every listed profile of the configuration, in the
 * popup's order setting. Return the profiles to list, in order, as names or
 * profile objects. Unknown names and repeats are dropped; an empty list is
 * valid.
 *
 * `context.controls` has one state per control just returned: the chosen value
 * when it still fits, its default otherwise. A control returned for the first
 * time, or never changed, has its default.
 *
 * On the result, the popup still applies the reachable-now rule, the search
 * box (matches ranked by the search, as today), the tag button, the tags listed
 * only when searching and the account scope of the front page. It keeps the
 * open sessions above and lists the profiles as one group.
 *
 * Throwing, returning anything else or taking longer than 500 ms makes the
 * popup list its default list, hide the controls for the rest of that opening
 * and record `POPUP_VIEW_HOOK_FAILED`. Arguments are frozen copies; the
 * function may be async.
 *
 *     function controls(context) {
 *       const list = [{ kind: "toggle", id: "all", label: "All profiles" }];
 *       if (context.sessions.length > 0)
 *         list.push({
 *           kind: "toggle",
 *           id: "open",
 *           label: "Open sessions only",
 *         });
 *       return list;
 *     }
 *
 *     function visibleProfiles(profiles, context) {
 *       const shown = context.controls.all
 *         ? profiles
 *         : profiles.filter((profile) => profile.tags.includes("daily"));
 *       if (!context.controls.open) return shown;
 *       const open = new Set(
 *         context.sessions.map((session) => session.profileName),
 *       );
 *       return shown.filter((profile) => open.has(profile.name));
 *     }
 */
export type VisibleProfiles = (
  profiles: ListedProfile[],
  context: PopupViewContext,
) => Array<string | ListedProfile> | Promise<Array<string | ListedProfile>>;

/**
 * A name read by `arw.parseName`. Three forms are recognised: an IAM role ARN
 * (`arn:<partition>:iam::<account>:role/<path>/<name>`), an assumed-role ARN
 * (`arn:<partition>:sts::<account>:assumed-role/<role>/<session>`), and a bare
 * role name `AWSReservedSSO_<permission set>_<suffix>`.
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
 * The stages the extension ships, available as `arw` inside a script.
 *
 * Use these rather than writing your own where you have no reason to differ:
 * they are given to your script rather than copied into it, so improvements
 * reach you without your editing anything.
 */
export interface BuiltInStages {
  /**
   * Reads which account and role a profile targets, by the same rules and the
   * same code the extension switches by. In order: `role_arn`, then
   * `aws_account_id` with `role_name`, then `sso_account_id` with
   * `sso_role_name`. The first one present wins, and the SSO pair counts only
   * when both fields are there.
   *
   * `accountRef` is the 12-digit account ID, or the alias where the profile
   * writes one in `aws_account_id` or `sso_account_id`. Returns `null` when the
   * profile names no complete target, so check for it before reading a field.
   * The result is frozen.
   */
  roleOf(
    profile: Profile,
  ): { readonly accountRef: string; readonly roleName: string } | null;
  /**
   * Reads the names inside an IAM or Identity Center string: an IAM role ARN,
   * an assumed-role ARN, or a bare role name
   * `AWSReservedSSO_<permission set>_<suffix>`. Returns `null` for anything
   * else. Surrounding whitespace is ignored.
   *
   * The permission set is everything between `AWSReservedSSO_` and the last
   * `_`, and only when the suffix is exactly 16 lowercase hex digits, so a set
   * name may contain `_`. The result is frozen.
   */
  parseName(text: string): IamName | null;
  /**
   * Writes `aws_account_name` on the profiles that do not already carry one,
   * which is what names a Chrome tab group.
   *
   * Replace it if your profile names do not follow "which environment" then
   * "what in it". It takes the account's name to be either the one profile
   * written with fewer words than the rest — a short name somebody typed for
   * the account they use daily — or, where there is no such name, the part
   * that account's own profiles agree on. It names nothing rather than
   * guessing: an account with one profile, or two accounts that would arrive
   * at the same name, are left alone.
   */
  nameAccounts: Stage;
  /**
   * Applies each decorator to every profile, in order. This is where a
   * per-field change goes.
   *
   * Take a decorator out and that field is left alone; add one of your own and
   * it runs with the rest.
   */
  decorate(...decorators: Decorator[]): Stage;
  /**
   * Fills in the fields nothing has said, and never overrules the ones
   * something did. Give it one derivation per key.
   *
   * This is where most edits go. A `color: (profile) => …` derivation colours
   * every profile that does not carry one, and that colour becomes the
   * profile's own, which beats every tag rule's colour unless `preferTagColor`
   * is on. To colour by role or account, prefer `tag` and a tag rule's colour.
   * Every derivation sees the profile as it arrived, so one default cannot be
   * built on another.
   */
  defaults(
    derivations: Record<
      string,
      (profile: Profile) => string | null | undefined
    >,
  ): Stage;
  /**
   * Writes fields OVER what something already said. Use it when the value is
   * yours to decide rather than a fallback — a rename table for account names,
   * a colour you always want. Same shape as `defaults`; the difference is that
   * this one overrules.
   *
   * Return nothing from a derivation to leave that profile's field alone,
   * which is how one table answers for the names it knows and declines the
   * rest. Every derivation sees the profile as it arrived.
   */
  assign(
    derivations: Record<
      string,
      (profile: Profile) => string | null | undefined
    >,
  ): Stage;
  /**
   * Adds `tag` to the `sws_tags` of each profile that `match` selects, and
   * leaves the rest alone. Use it rather than `assign({ sws_tags })`, which
   * overwrites the tags another line set.
   *
   * `match` is an exact profile name, a RegExp tested on the name, or a
   * function of the profile. A tag the profile already has is not added again.
   * A tag name that is not valid throws when the stage is built, so the
   * mistake shows as an error rather than as a profile missing its tag.
   *
   * A profile that already has 16 tags, counted as `sws_tags` counts them,
   * makes the stage throw when the pipeline runs, so the tag never goes
   * missing without an error. A tag the profile already has never throws,
   * and a profile that `match` does not select is never counted.
   *
   * A tag is how a script colours profiles: the Tags section (`tagRules`)
   * gives the tag a colour. The default script tags profiles `admin`,
   * `poweruser` or `readonly` by role, and the extension adds a rule with a
   * colour for each of those three tags once.
   */
  tag(
    tag: string,
    match: string | RegExp | ((profile: Profile) => boolean),
  ): Stage;
  /**
   * Holds when at least one profile's name matches. The pattern is an exact
   * name or a RegExp matched against the name.
   */
  expectProfile(pattern: string | RegExp): Expectation;
  /**
   * Holds when no profile's name matches. The pattern is an exact name or a
   * RegExp matched against the name.
   */
  expectNoProfile(pattern: string | RegExp): Expectation;
  /**
   * Holds when the number of profiles is at least `min` and, when given, at
   * most `max`. Leave `max` out for no upper bound.
   */
  expectCount(min: number, max?: number): Expectation;
}

/**
 * The settings a proposal may change, as the `settings` file. Give only the
 * keys that change; the result must be a complete, valid set. `schemaVersion`
 * is not one of them.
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
  /** 0 to 60. */
  renewalNoticeSeconds?: number;
  profileOrder?: "name" | "usage" | "priority";
  sameAccountSwitching?: boolean;
  sameAccountEntry?: "ask" | "add" | "replace";
  /** Always includes "profile", with no repeats. */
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
  /** All eight keys, each a boolean. */
  consoleEnhancements?: ConsoleEnhancements;
  /** 1 to 60. */
  renewBeforeMinutes?: number;
  /**
   * How a profile carrying a tag is listed in the popup. A rule per tag; no
   * two rules may name the same tag, and at most 32 are kept.
   *
   * `"search"` keeps the profile out of the list while the search box is
   * empty; it appears when a search is typed. A profile with several tags
   * is hidden when any one of its tags is `"search"`. It still shows among
   * the open sessions and the current account.
   *
   * `"always"` is the default, and does not hide the profile.
   *
   * After it is installed or updated, the extension adds a rule with a colour
   * for each of the tags `admin`, `poweruser` and `readonly` that has no rule
   * yet. It does this once: a rule removed afterwards is not added again.
   */
  tagRules?: Array<{
    /**
     * Lowercase letters, digits, `.`, `_` and `-`; 1 to 32 characters,
     * starting with a letter or digit.
     */
    tag: string;
    listed: "always" | "search";
    /**
     * `"#rrggbb"` in lowercase. The color of a profile carrying the tag that
     * has no `color` of its own, or of every profile carrying it when
     * `preferTagColor` is true. When several of its tags have a rule with a
     * color, the rule higher in the list wins.
     */
    color?: string;
    /**
     * A whole number from -1000000 to 1000000. The `sws_priority` of a profile
     * carrying the tag that has none of its own; the rule higher in the list
     * wins. It orders the popup only when `profileOrder` is `"priority"`.
     */
    priority?: number;
  }>;
  /**
   * When true, a profile carrying a tag whose rule has a `color` takes that
   * color even when it has its own `color`. Use it when every profile has a
   * `color`, as configurations brought over from AESR do. It never changes
   * sort weights: a profile's own `sws_priority` still beats every rule's
   * `priority`. False by default.
   */
  preferTagColor?: boolean;
  /**
   * When false, an open IAM Identity Center portal that is not configured yet
   * is not offered on the options page, the toolbar icon or the popup. True
   * by default.
   */
  detectOpenPortals?: boolean;
  /**
   * Minutes, 10 to 1440. When the popup or the options page opens, a provider
   * last fetched longer ago than this is fetched again. `"manual"` turns this
   * off; a sign-in, a connect and a manual refresh still fetch. 60 by default.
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
 * The providers, as the `providers` file: a JSON array holding the whole list
 * after the change. `id` names the entry it changes, and an entry without one
 * is added. `derivedFrom` is kept as it is; leave it out.
 */
export type ProviderEntry =
  | S3ProviderEntry
  | LoopbackProviderEntry
  | ProjectProviderEntry;

export interface ProviderEntryBase {
  id?: string;
  /** Printable, 1 to 64 characters, with no space at either end. */
  name: string;
  enabled: boolean;
}

export interface S3ProviderEntry extends ProviderEntryBase {
  kind: "s3";
  /** At least one. "identity-center" signs in through Identity Center. */
  sources: Array<"identity-center" | "s3">;
  /** Empty strings unless "s3" is among the sources. */
  region: string;
  bucket: string;
  key: string;
  awsDeployment: {
    kind: "identity-center";
    startUrl: string;
    oidcRegion: string;
  };
  /** Required when "s3" is among the sources; otherwise it may be null. */
  fetchIdentity: { accountId: string; rolePatterns: string[] } | null;
  derivedFrom?: string | null;
}

export interface LoopbackProviderEntry extends ProviderEntryBase {
  kind: "loopback";
  endpoint: string;
}

/**
 * The AWS Builder ID projects this browser is signed in to. It holds no token
 * and no address, and has no other key. At most one per browser; its id is
 * always "projects", so leave `id` out to add it.
 */
export interface ProjectProviderEntry extends Omit<ProviderEntryBase, "name"> {
  id?: "projects";
  kind: "project";
  /**
   * The extension fixes the name ("AWS projects"), so leave it out. Any name
   * given is replaced.
   */
  name?: string;
}
