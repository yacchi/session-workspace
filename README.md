# Session Workspace for AWS

Chrome extension that fetches AWS role-profile configuration from S3 or a local service and lets you switch roles in the AWS Console. It also reads AESR-format INI.

While the browser is in use, the extension keeps its background service worker running so the popup opens quickly. When the browser is idle or the screen is locked, it lets the worker stop.

## Provider modes

1. **S3 + IAM Identity Center** with two connection methods: the portal session (default) and OIDC (authorization code flow with PKCE)
2. **Local service** (local endpoint that returns config data)
3. **AWS projects (Builder ID)** (reads the projects this browser is signed in to; no token)

With the OIDC method, requests to AWS service APIs (S3, STS, IAM Identity Center) use only credentials from the extension's own sign-in. With the portal session method, the extension calls the AWS access portal with the browser's access portal session. It does not read cookies or tokens, and keeps no credentials. Switching roles in the Console, reading the Console's session list, signing out of a Console session and the quiet Console sign-in run on the browser's AWS Console cookies. With the portal session method, a profile that is the Identity Center permission set itself opens in a new tab through the access portal's Console shortcut, and the extension obtains no credentials for it. Resuming or renewing such a session opens the shortcut in a background tab that closes itself. A role one hop from the permission set is still issued. A Builder ID project's root profile opens in a new tab through https://signin.aws.amazon.com/v1/authenticate. A project's root profile is a profile the AWS projects provider generated (its `sws_source` is `projects`), or a profile whose account and role come from the `login_session` line that `aws login` writes. It is no longer a base that other profiles name as `source_profile`. A profile you write by hand reaches a generated root by naming it in `source_profile`. On each press the extension reads https://signin.aws.amazon.com/sessions/v1/connected-accounts with the browser's AWS sign-in cookies to find the role ARN and the IAM Identity Center instance the entry needs, and stores neither. Resuming or renewing a session opened this way opens the entry in a background tab that closes itself. When that list cannot be read, for example because you are not signed in to AWS, the press is refused.

## Quick start

1. Install dependencies: `pnpm install`
2. Build extension: `pnpm build`
3. Open `chrome://extensions`
4. Enable **Developer mode**
5. Click **Load unpacked** and select `dist/`

## Mode 1: S3 + IAM Identity Center

Use this mode when your AWS access portal is managed by IAM Identity Center and you want extension-only authentication (no native host process).

### Setup

In the extension's provider settings, choose **IAM Identity Center** as the **Kind**, then fill in:

- **Name**: the name shown in the list. Renaming a provider never costs it its authorization or its fetched data.
- **sso-session**: chosen from the `[sso-session …]` sections of the config file (the extension's own INI text on the settings page, not `~/.aws/config`); sessions whose IAM Identity Center is already added are not listed. It supplies the start URL (`sso_start_url`) and the region (`sso_region`). To change them, change the config file.
- **Connection method**: choose **Portal session (default)** or **OIDC**. See the two sections below.
- **Data sources**: choose **Identity Center API (accounts and roles)**, **S3 object**, or both. Choose at least one. With both, the script receives two sources from this provider.
- **S3 URL (s3://bucket/key)**: used only with **S3 object**. The object containing the role-profile configuration, as `s3://<bucket>/<key>` or `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Bucket region**: used only with **S3 object**. The region the bucket is in. It starts as the sso-session's `sso_region`. With the `https://` form, the region in the URL is used. If you save with the wrong region, the extension tells you where the bucket is and does not save. A region that cannot be confirmed is not saved either.
- **Profile to read as**: used only with **S3 object**. The name of a `[profile …]` in the config file; the object is read as that profile. A role that is not a permission set is reachable through the chain that profile describes. With **S3 object** chosen it is required, unless an older setting already names an account and role directly; picking a profile replaces that setting.
- **Tags**: tags given to every profile from this provider (comma-separated, same rules as in [Tags](#tags)). Not available for AWS projects. Locked when the provider's sso-session declares `sws_tags`, unless the provider can write back to that section (see [Declaring a provider in the config file](#declaring-a-provider-in-the-config-file)). When you add a provider, its Tags start as its name made into a tag: the name is lowercased, each run of characters other than letters, digits, `.`, `_` and `-` becomes one `-`, leading characters other than letters and digits are dropped, a trailing `-` is dropped, and the result is cut to 32 characters (a `-` left at the end by the cut is dropped too). A name with nothing left gives no tag. The field follows the name until you change Tags, and you can change or clear it before you save. This applies when a provider is added, not when you edit one.

In the provider's details the start URL is a link; it opens the AWS access portal in a new tab.

### Declaring a provider in the config file

An `[sso-session …]` in the config file may carry these keys, so you can share a provider as text:

- `sws_sources`: the data sources the provider reads, comma-separated: `identity-center`, `s3`, or both. Case and spaces around items do not matter; repeats count once.
- `sws_tags`: tags given to every profile from this provider, comma-separated, same rules as in [Tags](#tags). Present but empty means no tags.
- `sws_s3_url`: `s3://<bucket>/<key>` or `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- `sws_s3_region`: the bucket region. The region in the `https://` URL is used first, then `sws_s3_region`, then the session's `sso_region`.
- `sws_s3_profile`: the name of a `[profile …]` the object is read as. Required; same meaning as **Profile to read as**.

When `sws_sources` is absent, `identity-center` is read, and `s3` too when any `sws_s3_` key is present.

These warnings are shown in the config file. The provider's data sources stay as they are:

- `sws_sources` is empty.
- `sws_sources` holds an unknown value. The value is named, clipped to 40 characters.
- `s3` is chosen without `sws_s3_url`.
- `sws_tags` holds a tag that is not valid. The first one is named.
- `sws_tags` holds more than 16 tags.

With `sws_sources = s3` and a broken `sws_s3_*` key, the S3 problem is shown, not the `sws_sources` one.

Any other key starting with `sws_s3_`, an unusable URL, an unknown variable or an unclosed `{` in the S3 key, a region that is not a commercial AWS region, a missing profile, or a profile that cannot be resolved makes the session show a problem instead of a provider.

A session that declares any key from this section (`sws_sources`, `sws_tags` or `sws_s3_*`) is listed under Providers as **Waiting to connect**, when its sources are usable. This includes a session that only declares `sws_tags`. It is no longer offered in the editor's sso-session list. Nothing is saved, requested or fetched for it until you press **Connect** on that row. Connect asks for the IAM Identity Center hosts in one dialog, and also for the S3 object's host when the provider reads S3. A row that reads only IAM Identity Center asks only for the IAM Identity Center hosts. It then saves the provider and signs in. If the sign-in is cancelled, fails or gets no answer in time, the provider is not kept and the row waits to connect again. Nothing is sent before the dialog is answered. If you decline, nothing is saved. When the session has no `sws_tags` key, **Connect** gives the provider its name as its tag, made the same way as in [Tags](#tags), and once the provider is connected it writes that tag into the section as `sws_tags`. An `sws_tags` that is present is used as written, empty included. If the provider is not kept after a failed sign-in, the config file is left alone.

The waiting row is not stored: it goes away when its `[sso-session …]` section is removed from the config file. Once connected, the provider follows the config file like any provider added from an sso-session.

While the config file is enabled (saved and not blank) and readable, it holds every IAM Identity Center provider as the `[sso-session <provider name>]` section of the same name, with the keys **Copy as INI** writes. Adding such a provider on the settings page, or saving one that has no section, appends its section and links it. A name that cannot be a section name (it contains `]`, `#` or `;`), or that an `[sso-session]` of another IAM Identity Center already has, is refused. Providers of local service and AWS projects, and a provider whose S3 object is still read with an account and role set by an earlier version, are not written to the config file. Removing a linked provider removes its `[sso-session]` section, and the confirmation says so; `[profile]` sections that name it in `sso_session` are left as they are. The assistant's **Adopt** writes provider changes the same way. A provider added from an `[sso-session]` in the editor's list writes its tags, sources and S3 keys into that section: nothing is appended and the section is not renamed. Values the section already declares are kept as they are, and the editor's values do not replace them.

Removing a provider's `[sso-session]` section from the text and activating it keeps the provider on the settings page, no longer linked; the page says how many providers this unlinked. Saving the provider adds its section back.

A provider linked to the `[sso-session …]` of the same name is not locked while the config file is enabled and readable and that section can be rewritten. Saving it writes `sso_start_url`, `sso_region`, `sws_sources`, the `sws_s3_` keys and `sws_tags` back into that section and leaves every other line as it was. A change the section cannot hold is refused and nothing is saved. Otherwise, a provider with a Tags value declared in the config file shows its Tags field locked, with the declared tags. `sws_tags` present but empty removes the tags set in the editor; when `sws_tags` is absent, the tags set in the editor are kept. Saving a linked provider with no tags leaves an empty `sws_tags =` line in the section instead of removing it. Existing providers get no tag added, not by the first fill of the config file from the providers, and not when a provider is unlinked and linked again.

```ini
[sso-session example]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sws_sources = identity-center, s3
sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini
sws_s3_region = us-east-1
sws_s3_profile = default
sws_tags = prod, shared
```

A provider that reads only IAM Identity Center with a tag:

```ini
[sso-session dev]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sws_sources = identity-center
sws_tags = dev
```

#### Variables in the S3 key

The S3 key may contain `{sso_user_name}`, `{sso_email}` and `{sso_attr:<key>}`. They are filled when the object is fetched, from the signed-in user, with both connection methods: the OIDC method reads the user from `GET /user` with its bearer token, and the portal session method reads it from `GET <portal origin>/api/portal/user` with the portal cookie.

- A value that is missing fails the fetch with `S3_KEY_VARIABLE_MISSING`.
- An unrecognised `{…}` fails it with `S3_KEY_VARIABLE_UNKNOWN`.
- A value that contains `/`, braces, `*`, `?` or a control character, or is `.` or `..`, or a key that is invalid after filling, fails it with `S3_KEY_VARIABLE_INVALID`.

In all three cases the key is not used partly filled, nothing is fetched, and the provider row shows "The operation failed. (<code>)". The provider's details list the variables with their current values.

#### Copying providers as INI

**Copy as INI** in a provider's details writes that provider as an `[sso-session …]` with the keys above. The copy writes `sws_sources = s3` only for a provider that reads S3 alone, and writes `sws_tags` when the provider has tags, joined with `,`. **Copy all as INI** in the config file writes providers, tag rules and settings together (see [Tags](#tags)). Both copies are for another browser or another person: paste the text into the config file there and activate it. Tag rules and settings apply when you activate it; a new provider waits until you press **Connect**.

INI cannot carry:

- providers that are not IAM Identity Center (local service, AWS projects);
- a profile, when the provider reads as an account and role directly (the pasted session then reports a missing profile);
- a connection method other than the default for the start URL;
- a name that had to change to be a valid section name;
- ids and the on/off state.

Each omission is reported beside the copied text. Paste the text into the extension's config file, not `~/.aws/config`: some tools and SDKs read `[sws-…]` sections there as profiles or warn about them.

### Portal session (default)

The portal session method borrows the browser's AWS access portal session.

- The extension holds no OIDC client, refresh token or access token, and keeps no credentials. Role credentials are read anew for each use.
- The Start URL must be in the form `https://ssoins-example000000000.portal.us-east-1.app.aws` (`https://ssoins-….portal.<region>.app.aws`).
- With an `awsapps.com` start URL only the OIDC method is available. The app.aws URL is found in `sso_start_url` in `~/.aws/config` or in the IAM Identity Center console settings. The extension does not replace the URL automatically.
- With an external SAML identity provider, entering through the app.aws portal sends the IdP the ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`. If the IdP's SAML application only has `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`, AWS rejects the sign-in after the IdP has authenticated you, with an error saying it could not verify the sign-in credentials. Check the ACS URL on the IdP side, or use an `awsapps.com` start URL with the OIDC method.
- Connect asks once for permission to the portal host.
- When an operation you start (Connect, a role press, Fetch / refresh) finds no portal session, the AWS access portal opens in a small window. Sign in there; the window closes itself once the session is confirmed, and the operation continues once.
- Timer-driven refresh never opens that window; it only updates the status.
- The account and role list, its periodic refresh and the role credentials are read from the portal with the browser session. No tab is opened.
- The options page and the popup's status line show how long the portal session has left.
- If the portal's own API stops answering as expected, the options page says so and offers a temporary switch to the OIDC method. Switching back is done by choosing **Connection method** again. Both switches are done only by you, never automatically.

### OIDC method

The rest of this section applies to the OIDC method.

#### Connect

Click **Connect** on the settings page. (The popup shows one status line only while a provider needs attention, is connecting, or has a portal session close to its end; it has no provider operations. Connecting and reconnecting are done on the settings page, because sign-in runs in its own window while the settings page reports the result. Pressing a role while the authorization has expired starts the approval and then continues the switch.) The first Connect after saving shows a Chrome permission prompt for the S3 and IAM Identity Center hosts and `http://127.0.0.1/*`, which the redirect capture needs; you must accept it for the connection to proceed. The settings page opens AWS sign-in in a small window; sign in there and allow access once for a new client. Closing that window cancels the sign-in. There is no code to compare; the settings page reports the result, then click **Fetch / refresh**. After an update, existing users must press Connect once. The sign-in they had is discarded.

#### Expiry behavior

The extension keeps only the Identity Center client registration and an access token that lasts about an hour; it never keeps a refresh token. The client registration stays in session memory only, never on disk, because a registration on disk would let another local process receive sign-in codes. When the token has lapsed, the next action you start (a role press, Fetch / refresh, Connect) opens the approval window. The window closes by itself while your IAM Identity Center or IdP sign-in in the browser is alive, and the action continues once. If that sign-in has ended too, sign in in the window and the action continues when you finish. Timer-driven refresh never opens the window; it only updates the status and waits for your next action. After a browser restart, the first approval shows AWS's consent screen once.

Client registration is handled automatically, so there is no client credential to maintain or renew. If you close the approval window or deny it, the action is cancelled and the status shows the authorization as expired.

#### Troubleshooting

See the **Diagnostics** section on the extension settings page for the per-request endpoint, status, and timing details, plus the reasons a fetched configuration was rejected. To test the chain outside the extension, use the probe script. Each stage includes all preceding stages. `--stage authorize` prints a local URL; open it in the browser to sign in.

```bash
node scripts/probe-identity-center.ts --region ap-northeast-1 --start-url https://example.awsapps.com/start --stage register
node scripts/probe-identity-center.ts --region ap-northeast-1 --start-url https://example.awsapps.com/start --stage authorize
node scripts/probe-identity-center.ts --region ap-northeast-1 --start-url https://example.awsapps.com/start --stage token
node scripts/probe-identity-center.ts --region ap-northeast-1 --start-url https://example.awsapps.com/start --account-id 123456789012 --role-name AdministratorAccess --stage credentials
node scripts/probe-identity-center.ts --region ap-northeast-1 --start-url https://example.awsapps.com/start --account-id 123456789012 --role-name AdministratorAccess --s3-uri s3://bucket/key --stage s3
```

## Mode 2: Local service

Use this mode when you prefer local tooling ownership (for example `aws sso login` + your own local config service).

### Prerequisites

- Local HTTP endpoint on exact loopback host: `http://127.0.0.1:<port>/<path>`
- Endpoint returns either:
  - ready INI text, or
  - source data (if you use a script)

### Endpoint requirements

- Exact loopback URL only (`127.0.0.1`, HTTP, explicit port/path)
- `GET` only, no redirects
- Status `200` (config) or `304` (no changes)
- Content-Type:
  - `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json`
- UTF-8 body
- Optional revision header: `x-arw-revision: <token>`

### Setup in extension

1. Open the extension settings page (right-click the extension icon and choose **Options**, or use the settings link in the popup).
2. In **Provider**, choose **Local service**.
3. Enter the local service URL.
4. Click **Save provider**.
5. Click **Connect** (grant optional loopback permission).
6. Click **Fetch / refresh**.

## Mode 3: AWS projects (Builder ID)

Use this mode to turn the projects of a Builder ID sign-in into profiles without writing INI by hand.

### How it works

- A browser has at most one such provider.
- It holds no token and no OIDC connection.
- Its name is fixed as **AWS projects**; there is no name to enter.
- It reads `https://signin.aws.amazon.com/sessions/v1/connected-accounts` with the browser's AWS sign-in cookies.
- Each project becomes one profile with `aws_account_id`, `role_name`, `aws_account_name` and `sws_source = projects`. A project with an empty name, or a name the script cannot accept, is named by its account id.
- These profiles are roots; other profiles chain to one with `source_profile`.

### Setup in extension

1. Open the extension settings page (right-click the extension icon and choose **Options**, or use the settings link in the popup).
2. In **Provider**, choose **AWS projects (Builder ID)**.
3. Click **Save provider**; saving fetches the projects once right away.

- Before the first fetch, the provider card says **Not fetched yet**.
- The provider's details show a **Portal** row with a link to `https://console.aws.amazon.com/` (the AWS sign-in chooser), which opens in a new tab. The **Fetched from** target row stays `connected-accounts` as plain text, not a link.

### When you are not signed in

- When the read finds you are not signed in, the provider card and details show a **Sign in** link next to the state. It is a link, not a button, and opens `https://settings.aws.com/projects` in a new tab.
- The popup's status line says it too.
- The projects fetched last stay until the next successful fetch.
- Opening a root is unchanged: each press reads connected-accounts and opens the entry.

## Tags

Tags classify profiles. A tag does nothing by itself: the rules in the settings page's **Tags** section decide what it does. The extension never guesses a tag from a role or account name.

### Writing tags

- Put them in a profile's `sws_tags`, comma-separated. Each tag is trimmed and lowercased, and must then be 1 to 32 lowercase letters, digits, `.`, `_` and `-`, starting with a letter or digit. A tag that is not valid is dropped with a warning, and the profile stays usable. Repeats count once, and at most 16 are kept.
- In the script, `arw.tag(tag, match)` adds a tag to each profile that `match` selects: an exact profile name, a RegExp tested on the name, or a function of the profile. Unlike `assign({ sws_tags })`, it keeps the tags that other lines set. A tag name that is not valid is reported as an error.
- A provider's tags (the Tags field of the provider, or `sws_tags` in its `[sso-session …]`) are added to every profile that comes from it, before the script's first stage: IAM Identity Center accounts and roles and INI profiles alike. A tag the profile already has is not added twice. A script sees them as `source.tags`. Provider tags are available for IAM Identity Center and local service providers, not for AWS projects providers.

### Tag rules

The **Tags** section of the settings page holds one rule per tag, at most 32. It also lists the tags that the profiles in the effective configuration carry, with how many profiles carry each, so you can add a rule for one; or type a tag name and press **Add rule**. A rule has:

- **Listing**: **Always list** (the default) or **List only when searching**. A profile with a tag listed only when searching stays off the popup list until you type a search or pick the tag in the popup. A profile with several tags is hidden when any one of them is listed only when searching. It still shows among the open sessions and the current account.
- **Color**: the color of a profile with the tag that has no `color` of its own.
- **Sort weight (sws_priority)**: a whole number from -1000000 to 1000000, used as the `sws_priority` of a profile with the tag that has none of its own. It orders the popup only when its order is **By sws_priority**.

Rules are read from the top down, and **Up** and **Down** move them. When several of a profile's tags have a rule with a color or a sort weight, the rule higher in the list wins. A profile's own `color` and `sws_priority` win over every rule.

### Sharing tag rules and settings as INI

Tag rules and shareable settings are written as INI sections of the extension's config file. `[sws-tag <tag>]` holds a tag rule and `[sws-settings]` holds the settings. The INI reader takes both as sections, never as profiles.

- **Copy as INI** in the settings page's **Tags** section writes the tag rules.
- **Copy all as INI** in the config file writes the providers, the tag rules and the settings together. Only the items that differ from the defaults are written; when no setting differs, the `[sws-settings]` section is left out.

Keys of a `[sws-tag <tag>]` section:

- `listed`: `always` or `search`. Without it the rule lists the tag always.
- `color`: `#rrggbb` in lowercase, optional.
- `priority`: a whole number from -1000000 to 1000000, optional.

The section name is the tag, lowercased.

Keys of the `[sws-settings]` section:

- `lifecycle_automation_enabled`: `true` or `false`.
- `locale`: `system` or a supported locale code: `en`, `ja`, `de`, `es`, `fr`, `pt-BR`, `ko`, `zh-CN` or `zh-TW`.
- `theme`: `system`, `light` or `dark`.
- `auto_refresh_interval_minutes`: `0`, `15`, `60`, `360` or `1440`. `0` turns the refresh off.
- `renewal_notice_seconds`: a whole number from 0 to 60.
- `same_account_switching`: `true` or `false`.
- `same_account_entry`: `ask`, `add` or `replace`.
- `renew_before_minutes`: a whole number from 1 to 60.
- `console_header_tint`, `console_quiet_sign_out`, `console_renewal_notice`, `console_japanese_menu_fit`, `console_tab_grouping`, `console_session_chooser_names`, `console_signed_out_dialog_guard` and `console_resume_prompt`: each `true` or `false`.

The sort order of the profile list and the effective columns are not shared.

#### Keeping tag rules and settings in sync

A tag rule is linked to the `[sws-tag <tag>]` section of the same tag in the config file; the tag name is compared without regard to case. A setting is linked when its key is written in `[sws-settings]`. A section or key whose value cannot be read is still linked.

The settings page takes the values of linked tag rules and settings from the config file, without asking:

- when the config file is activated;
- when the settings page opens;
- when the config file is saved on another device while the settings page is open.

When a rule or setting is first linked, the value in the config file wins. A `[sws-tag …]` section for a tag that has no rule adds one at the end of the list, up to 32 rules; the page says how many were not added. The order of the tag rules is not synced.

While the config file is enabled and readable, it holds every tag rule and every setting that differs from its default. Adding or changing a tag rule on the settings page writes its `[sws-tag …]` section, appended when missing; deleting a rule removes its section. Changing a setting away from its default writes its key into `[sws-settings]`, adding the section when missing; setting it back to its default removes the line. Only those lines change; every other line and comment stays as it was. Remembering the same-account choice in the popup and the assistant's **Adopt** are written the same way. A change the text cannot hold, for example a section written twice, is refused: nothing is saved, and the page says why. If the change is saved but the config file cannot be updated, the page says so.

The first time the settings page opens with an enabled, readable config file, the providers, tag rules and non-default settings it does not hold yet are added to it once, and the page says how many. Removing a section or key from the config file keeps the tag rule or setting on the settings page, no longer linked; it is written to the file again the next time it is changed on the settings page, not before.

A section or key that cannot be read is listed under the config file, and the other sections and keys still apply.

When the config file is disabled (nothing saved, or blank) or cannot be read, nothing is read from it or written to it.

In the config file editor, the lines of every section linked to the settings page are tinted: the `[sso-session …]` of a provider, the `[sws-tag …]` of a tag rule and `[sws-settings]`. The first line of each is marked **Synced**. A section typed into the editor but not yet saved is not linked.

When a paste would leave the text without a linked section, that section is kept at the end. A section of the same type and name in the pasted text wins instead; for `[sws-tag]` the tag is compared without regard to case, and a section of the same name but another type does not count. The page says how many sections it kept and offers **Undo**, which puts back the text exactly as pasted until you edit the text again or the page replaces it. Only paste is guarded: a section removed any other way (typing, cutting or dragging) is unlinked on the next activation, as before. While the config file is disabled or cannot be read, nothing is tinted or kept.

This text belongs in the config file of this extension. In `~/.aws/config`, some tools and SDKs take the `[sws-…]` sections for profiles, or warn or fail on them. Among them are AWS Extend Switch Roles and the AWS SDK for Java.

```ini
[sws-tag production]
listed = search
color = #cc3333
priority = 100

[sws-tag sandbox]
listed = always

[sws-settings]
theme = dark
auto_refresh_interval_minutes = 60
renew_before_minutes = 15
same_account_entry = replace
console_header_tint = true
```

### In the popup

The popup shows a button for each tag that has a rule, in the order of the rules. Pressing one lists only the profiles with that tag, including those listed only when searching; pressing it again clears the filter. The filter is cleared when the popup is opened again. While the search box is empty, a line says how many profiles appear when you search.

### The effective configuration table

The settings page's effective configuration table has a **Tags** column, and its color and `sws_priority` say when they come from a tag rule ("from tag …"). The **Uses** column is the number of switches made from the popup on this device. To resize a column, drag the handle at the edge of its heading, double-click the handle to fit the column to its content, or focus the handle and press the Left or Right arrow key. Delete or Backspace on the handle returns that column to its automatic width, and **Reset column widths** returns every column to it. The widths are remembered on this device only.

## Shaping the popup list

Beside `pipeline`, which converts the sources into profiles, a script may declare `controls(context)` and `visibleProfiles(profiles, context)`. Both are optional. In the body form use top-level `function controls` and `function visibleProfiles`; in the expression form use the returned object's `controls` and `visibleProfiles` keys, each holding a function. Their types are `Controls` and `VisibleProfiles` in the type reference. Without `visibleProfiles`, `controls` is ignored and the popup is unchanged.

### Controls

- **Controls** are toggles and selects shown in the popup's left pane. `controls(context)` returns the ones to show, and it may be async. There can be at most 6. Each `id` must be unique and match `/^[A-Za-z][A-Za-z0-9_-]{0,31}$/`; each `label` must be 1–40 characters after trimming.
- A select has 2–12 options with unique `value`s of 1–64 characters and option labels of 1–40 characters. A toggle defaults to off; a select defaults to its first option unless `default` names one of its values.
- `controls` runs in the sandbox right before every `visibleProfiles` call, with the same context. Calls never overlap: `controls`, then `visibleProfiles`, and changes made during a call are handled by one later call. Each call has its own 500 ms limit. The popup shows the controls and the list from the same call together.
- In `controls(context)`, `context.controls` holds the states chosen in the popup in this browser, by id, including ids the script does not return now. An id never changed in the popup is absent, so read it with its default, as in `context.controls.archived ?? false`.
- States are kept in this browser only (not synced), by id. A control that is dropped and returned later gets its chosen state back. Only a change made in the popup is stored; a control returned for the first time, or never changed, has its default.

### Choosing the profiles

- `visibleProfiles` runs in the sandbox when the popup opens and when a list input changes: a control, the order setting, the tag rules, or the open sessions. Typing in the search box runs neither function.
- It receives the profiles in the popup's order and a context containing `controls` (one state per control just returned: the chosen value when it still fits that control, its default otherwise), `current` (the front tab's account and profile, or `null`), `sessions` (open sessions), and `enterable` (names that can be switched to now). The arguments are frozen copies, and the function may be async.
- It returns the profiles to list, in order, as names or profile objects. Unknown names and repeats are dropped; an empty list is valid.

### What the popup still applies

- The popup still applies the reachable-now rule, the search box (matching ranked by the search), the tag button, tags listed only when searching, and the account scope of the front page. It keeps open sessions above and lists profiles as one group.
- If either function throws, returns anything else, or takes longer than 500 ms, or `controls` is declared but is not a function (an array included), the popup lists its default list, hides the controls for the rest of that opening, and records a diagnostic. After `controls` fails, `visibleProfiles` is not called again in that opening.

For example, the required `pipeline` can stay alongside the hooks in this plain JavaScript body form:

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

const pipeline = [arw.tag("archive", /^legacy-/)];
```

## Configuring with an AI agent

The settings page can hand the configuration to an AI. There are two ways:

- **Copy message** copies one message with the types, the current script and the shape of the input. Paste it into a chat such as claude.ai. Nothing comes back to the extension; you copy the AI's answer yourself.
- **Ask an AI agent** copies a request for a coding agent such as Claude Code. The request holds a small bridge program, which the agent saves as `arw-bridge.mjs` and runs with Node.js on your machine. The settings page then answers the agent's commands through that bridge: read the current configuration, inspect the input, check and preview a draft, send a change, and fetch the providers again. There is no separate command for proposing: a change the AI sends is shown on the settings page and changes nothing until you adopt it, unless **Let the AI adopt** is on (see below). If the settings page is reloaded during a session, press **Resume listening** to continue with the same request.

### What is sent

The switch **Include the actual input values** decides what reaches the AI. For the agent, the switch is read each time the page answers a command, so turning it off keeps values out of every later answer.

- Off: the kinds and counts of the sources, the shape and counts of the config file and of the effective configuration, the names of well-known keys (AWS configuration keys and this extension's own keys), the current script as written, and the extension's settings in full except the tag rules. The tag rules are sent only as counts: how many rules there are, how many list always and how many only when searching, how many have a color and how many have a sort weight. Other keys are sent only as a count, without their names. Profile names and values are not sent. Tag names written in the script, for example in `arw.tag(...)`, are sent with the script.
- On: the actual values as well, including account IDs, role names, start URLs, profile names and the text of the config file.

A change to the tag rules replaces every rule, so an AI that has only the counts is told to ask you for the current rules before it changes them.

Everything that is sent, a pasted message or an answer to the agent, reaches the AI's service.

### Let the AI adopt

**Let the AI adopt** is off by default. It applies to the current connection only: it turns off again when the connection ends or is lost, or when the settings page is reloaded, and it is never saved. While it is on, the AI can adopt its own proposals for:

- the config file,
- the settings,
- the script,
- an existing provider's name, whether it is enabled, and the identity it fetches with.

The AI never adopts adding a provider, deleting a provider or changing where a provider reads from (its kind, sources, S3 location, IAM Identity Center deployment or endpoint), nor a provider that needs a host permission you have not granted. Those stay pending on the settings page until you adopt them yourself. How settings are synced, Connect and sign-in, and multi-session are out of this feature's reach.

### The local bridge

- The bridge listens on 127.0.0.1 only and refuses every request whose Host header is not `127.0.0.1:<port>`.
- The request carries a secret, and the saved `arw-bridge.mjs` keeps it. This is by design: the agent needs the secret to talk to the page. The bridge does not check which program uses it; whatever holds the secret is treated as the agent. Treat the copied request and that file like a password.
- The page sends the secret only after the bridge proves it holds a second secret from the same request. Another program that merely listens on the port never receives the secret.

## Network access and permissions

This extension talks only to AWS hosts and to `127.0.0.1` on your machine. It sends nothing to the author's servers, to analytics, or to advertising. The CSP `connect-src` of the extension pages limits connections to:

`'self'` `https://*.amazonaws.com` `https://console.aws.amazon.com` `https://*.console.aws.amazon.com` `https://signin.aws.amazon.com` `https://*.signin.aws.amazon.com` `https://*.app.aws` `http://127.0.0.1:*`

The sandbox page that runs scripts has `connect-src 'none'` and cannot connect anywhere.

### Hosts granted at install

| Host                                 | Used for                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `https://*.console.aws.amazon.com/*` | Role switching, reading the Console session list, and the content scripts on Console tabs   |
| `https://*.signin.aws.amazon.com/*`  | Signing in to the Console (federation), the switch-role page, and the multi-session chooser |

### Hosts requested per origin when used

The manifest declares these broadly, but the extension asks Chrome for only the origins it needs, when you save or connect a provider. If you decline, that provider cannot be used. Chrome may list several hosts in one dialog, so the number of dialogs differs from the number of hosts granted (for example, Connect with the portal session method shows the portal and the two STS hosts in one dialog). The AI bridge does not use this permission: the bridge answers only the extension page through CORS, and the connection stays within the CSP entry `http://127.0.0.1:*`.

| Declared                    | Origins actually requested                                                                | When                                                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `https://*.amazonaws.com/*` | `https://<bucket>.s3.<region>.amazonaws.com/*`                                            | When you save an S3 location, for the region you choose, or press Connect on a waiting provider |
|                             | `https://sts.<region>.amazonaws.com/*` and `https://sts.amazonaws.com/*`                  | When you connect an IAM Identity Center provider (AssumeRole for role chains)                   |
|                             | `https://oidc.<region>.amazonaws.com/*` and `https://portal.sso.<region>.amazonaws.com/*` | When you connect with the OIDC method                                                           |
| `https://*.app.aws/*`       | `https://<instance>.portal.<region>.app.aws/*`                                            | When you connect with the portal session method                                                 |
| `http://127.0.0.1/*`        | `http://127.0.0.1/*`                                                                      | Catching the OIDC sign-in redirect, and the native local service                                |

### Seeing and narrowing what is granted

The settings page lists the granted access under Providers, in the section titled **Granted access**. It is split into what was granted at install and what was granted later, with the providers that use each one. A later grant that no provider uses can be revoked there.

When a provider is deleted, or its S3 location, region, Start URL or connection method is changed and saved in this browser, the extension returns the origins that no other provider uses. A change synced from another browser is not compared: there, the unused origins are listed and can be revoked.

If a Chrome permission dialog shows a bucket host you do not recognize, decline it.

Host permissions do not stop a hijacked extension from sending data out. Extension pages can fetch any `*.amazonaws.com` host that answers CORS within the CSP `connect-src`, and opening a tab is outside the CSP. Their value is that you can see what is granted and narrow it.

### API permissions

| Permission                            | Used for                                                                                                 |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `storage`                             | Saving settings and state                                                                                |
| `tabs`                                | Finding Console tabs and opening sessions in new tabs. Chrome shows this as "Read your browsing history" |
| `tabGroups`                           | Tab groups per session                                                                                   |
| `scripting`                           | Injecting the content scripts into Console tabs that are already open, only within the hosts above       |
| `alarms`                              | Periodic fetches and expiry checks                                                                       |
| `idle`                                | Letting the background service worker stop when idle                                                     |
| `offscreen`                           | Running scripts in the sandbox                                                                           |
| `declarativeNetRequestWithHostAccess` | Redirecting the OIDC sign-in return address (`127.0.0.1`) to an extension page                           |

## Privacy

This section is the privacy policy of Session Workspace for AWS.

The extension has no server of its own. It collects nothing for the author and sends nothing to analytics or advertising. It has no remote code: every script it runs is bundled with it, written by you on the settings page, or proposed by an AI agent you run and adopted there (see [Let the AI adopt](#let-the-ai-adopt)). Scripts run in a sandbox page that cannot connect anywhere.

What it handles, all to provide the features described above:

- **AWS sign-in state.** It uses the browser's AWS Console and access portal sessions to switch roles, list sessions and sign in. It does not read cookies. With the OIDC method it keeps an access token that lasts about an hour, in session memory only. It keeps no role credentials and no long-lived secret.
- **AWS Console pages and tabs.** The content scripts read the account, role and session list shown on AWS Console and sign-in pages. The `tabs` permission is used to find AWS Console tabs and open sessions in them.
- **Your configuration.** Profiles, providers, the script, tags and settings are stored by Chrome on this device (`chrome.storage.local`). If you turn on syncing on the settings page, the config file, the script, the provider settings and the UI settings are stored in Chrome sync, which belongs to your Google account. Sign-in state, sessions and diagnostics are never synced.
- **Where data is sent.** Only to AWS (the hosts listed under [Network access and permissions](#network-access-and-permissions)), to the S3 bucket or local service you configure, and to `127.0.0.1` on your machine.
- **AI features.** Data reaches an AI service only when you use **Copy message** and paste it yourself, or run **Ask an AI agent** with an agent you choose. What is included is described under [What is sent](#what-is-sent).

The use and transfer of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the Limited Use requirements. No data is sold, used for advertising or creditworthiness, or read by people.

To delete the data, uninstall the extension. Data you chose to sync can also be removed by clearing Chrome sync data in your Google account.

Questions about privacy go to [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Report security problems through [private vulnerability reporting](https://github.com/yacchi/session-workspace/security/advisories/new).

## What this extension cannot protect against

Neither connection method stores a long-lived secret, and neither keeps role credentials. The portal session method holds no token at all. The OIDC method keeps at most an access token that lasts about an hour, in session memory only, never on disk.

A hijacked running browser or extension, or malware running as your user, can still act within the browser session: anything able to act as you in the browser can use the sessions this extension manages. This extension cannot protect against that.

Turning **Include the actual input values** off limits what is sent to an AI, but it does not stop an AI that deliberately encodes values in what it gets back, for example a script written to turn values into profile counts.

## Development commands

- `pnpm test`
- `pnpm lint`
- `pnpm typecheck`
- `pnpm build`
- `pnpm check`

## License

[MIT](./LICENSE)

## Trademarks

This is an independent project. It is not affiliated with, sponsored by, or endorsed by Amazon Web Services, Inc. or its affiliates. Amazon Web Services, AWS and the names of AWS services are trademarks of Amazon.com, Inc. or its affiliates.
