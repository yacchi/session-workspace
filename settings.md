# Settings page

The settings page keeps its on-screen text short. The details are collected here. Most items can also be written in the `[sws-settings]` section of the configuration file, using the keys shown below.

## Syncing settings {#sync}

Choose where settings are stored: **This browser only** or **Chrome sync**. This choice itself is not synced.

### What syncs

Chrome sync carries only two things:

- the configuration file
- the script

Settings, tag rules, display settings, IAM Identity Center Providers and AWS projects Providers are written in the configuration file. Other devices rebuild them from the configuration file they receive.

### What stays on the device

- Local service Providers
- S3 Providers that do not name an account and permission set to read with
- Providers that could not be written to the configuration file (for example, when the name is already taken)
- Credentials (access tokens, OIDC client secrets, temporary AWS credentials)
- The diagnostic log, the session list and switches in progress
- The position of the approval window and the item last opened on the settings page
- What each Provider fetched, and the record of fetches (Fetch again to rebuild them from the Provider)

### Size

Chrome sync has a size limit. The configuration file and the script share one limit, and the page shows it as "Total used / 96 KB". Sizes are measured after compression.

When there is not enough room, the item is not synced and is kept in this browser only. Other extensions and devices also use the same Chrome sync space.

### Data from a newer version

If the synced data was written by a newer version of the extension than the one you are running, this browser does not overwrite it. Saving is refused and the page asks you to update the extension. After updating, syncing continues with the latest data.

### Copies from earlier versions

Up to 0.2.x, settings, tag rules and Providers were synced as separate items. After the update, those old copies are imported into the configuration file once and then removed from the sync area.

### Switching back

When you go back to **This browser only**, the synced settings are copied into this browser. The synced copy is left in place so other devices can still use it.

## Roles in the same account {#same-account}

This is what happens when you pick another role in the same account as the tab you are looking at. Picking a role in a different account opens one more session, as usual.

### Where the switch starts

By default, the switch starts from the `source_profile` session, as in `~/.aws/config`. Turn on **Switch from an open session in the same account** (`same_account_switching`) and, when the `source_profile` session is not open but exactly one session of the same account is, the switch starts from that one.

This does not add permissions. The request is the same one AWS's switch role page sends, and whether it succeeds is decided by the role's trust policy.

### When you pick another role

**When you pick another role in the same account** (`same_account_entry`) chooses the behavior.

| Value | Behavior |
| --- | --- |
| `ask` (default) | Asks each time whether to add or replace, because replacing closes one session. |
| `add` | The usual AWS behavior. Each role opens as its own session, so you get one more session. |
| `replace` | Closes the session you are viewing, switches, and reopens the current page in the new session. The number of sessions does not grow. |

A replace also switches from the source session, so the roles do not need to trust each other.

If you chose **Remember this choice** in the confirmation dialog, you can change it here.

Picking another role in the same account

## Changes to the AWS Console {#console}

These are the changes the extension makes to AWS Console pages. Each one can be turned off separately. In the configuration file, use these keys in `[sws-settings]`.

All eight are on by default.

| Item | Key | What it does |
| --- | --- | --- |
| Tint the header with the Profile color | `console_header_tint` | If the Profile you switched to has a color, the Console header takes that color. |
| Keep the tab you are viewing when you sign out | `console_quiet_sign_out` | AWS moves to the session chooser after sign-out. This does that move in a background tab and leaves your page as it was. |
| Keep the account menu from being cut off in Japanese | `console_japanese_menu_fit` | In Japanese, AWS's account menu does not fit its width and the buttons at the edge need scrolling. This widens the menu to its content. |
| Group Console tabs by account | `console_tab_grouping` | Puts the tabs of each account in a tab group. On by default. The group name is `aws_account_name`, or the account alias if there is none; accounts without a name are not grouped. Tabs in groups you made yourself are not moved. |
| Show Profile names on the session chooser | `console_session_chooser_names` | AWS's session chooser shows sessions as an account number and role name. This adds the Profile name at the top of each card. AWS's own text is unchanged. |
| Show the session chooser for links without an account, even with only one session | `console_ask_before_sole_session` | AWS normally enters the open session without asking when a Console link has no account and only one session is open, even if the link was meant for another account. This shows AWS's session chooser first. See [Help](https://yacchi.github.io/session-workspace/help.html#session-chooser). |
| Do not move to another session when the expired dialog is dismissed | `console_signed_out_dialog_guard` | When a session expires, AWS shows a dialog, and clicking outside it or pressing Esc moves you to another session without asking. This turns those off. When you press "Sign in again", the same page is reloaded. |
| Show a resume button on expired pages | `console_resume_prompt` | Shows a "Resume this role" button on a page whose session expired. Nothing happens until you press it. When this is off, you can still reopen the profile from the popup. |

The resume button on an expired page

## When Providers are fetched again {#cache}

The Provider list (accounts and roles) is fetched again:

- when you open the popup or the settings page and the time since the last fetch is longer than **Time before the list is fetched again**
- right after you sign in or connect
- right after a role switch is refused because the role is not assigned to you
- whenever you press **Fetch**

The time is **Minutes before the list is fetched again** (`provider_cache_max_age_minutes`). The default is 60 minutes and the minimum is 10. Choose **Manual only** to turn off the time-based refresh above.

## Appearance {#appearance}

- **Theme** (`theme`): follow the browser, light, or dark.
- **Language** (`locale`): follow the browser, or choose a language.
- **Sort order** (`profile_order`): the order of Profiles in the popup: by name, by how often you use them, or by `sws_priority`. With `sws_priority`, the weights of the [tag rules](https://yacchi.github.io/session-workspace/customize.html#tag-rules) apply.
- **Columns** (`effective_columns`): the columns shown in the table of the [effective configuration](https://yacchi.github.io/session-workspace/customize.html#effective-configuration).
- **Prefer the tag color over the Profile color** (`prefer_tag_color`): when on, a Profile matched by a tag rule with a color takes the rule's color even if it has its own `color`. Use it when every Profile has a `color`. Sort weights do not change.

## Updating the extension {#update}

The browser downloads new versions by itself, but does not apply them while the extension is in use. When one is ready, the popup shows its version and an **Update** button.

To check yourself, press **Check for updates** under the version number at the bottom of the settings page. Updating closes the settings page, so save your changes first.
