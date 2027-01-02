# Changes

## 0.7.0 (2027-01-02)

- **You can now write a condition that attaches a tag, under Tags on the settings page.** For example, `` Account(`*prod*`) `` tags the roles in accounts whose name contains prod. No script is needed. See [Writing a condition](https://yacchi.github.io/session-workspace/customize.html#tag-conditions).
- Organization settings can distribute tags with the same conditions. Members do not have to adopt a script.
- The `admin`, `poweruser` and `readonly` tags now come from conditions on their rules under Tags, not from the default script. The update adds the condition to your existing rules once and keeps their colors and order. If you have edited the script, nothing changes. If you had deleted these rules, the tags are no longer attached; add the rules again if you want them.
- **You can now make your organization's settings with a form on this site.** You can start from your own current settings, and preview the result without saving anything. Your settings go to the page only after you review them in the extension and press Hand over, and the page neither sends nor saves them. See [Make organization settings](https://yacchi.github.io/session-workspace/organization.html).

## 0.6.1 (2026-12-30)

- **A setup link now opens Organization settings on the settings page, where you approve, review and apply.** It used to open a separate page. At first you see only where it connects and a short explanation. The permission sets and the bucket are under Details. Links you already handed out keep working.
- Adding a portal no longer removes unsaved text from the configuration file editor.

## 0.6.0 (2026-12-29)

- **Opening a setup link is now enough to start setting up your organization's settings.** An administrator makes one link and shares it. Members check where it connects, approve it, then review and apply the settings. Nothing is saved until they approve. Setup codes you already handed out keep working. You can check a link before sending it, without saving or applying anything. The settings can also stay in a bucket you already have. See [Make a setup link](https://yacchi.github.io/session-workspace/setup-link.html).
- **You can now add an open IAM Identity Center portal just by pressing Add.** There is no name to type and no detailed form. You can change the name later.
- When the permission set for reading your organization's settings is assigned to you in the portal, the popup now offers those settings.
- If your organization's settings name the portal, the provider you added takes that name. A name you chose yourself does not change.
- **When multi-session is off, the popup now says so, and Turn on enables it.** Sessions you are signed in to stay as they are.
- Fixed the band on the AWS session chooser flickering, sometimes too fast to use, when two copies of this extension were installed.

## 0.5.0 (2026-12-25)

- **The request copied by Ask an AI agent is now a few lines instead of about 500,** so you can see what you hand over. The steps and the bridge program are downloaded from this site, and the program is checked before it runs. See [Configuring with an AI agent](https://yacchi.github.io/session-workspace/ai.html).
- **Fixed “Most used” in the popup, which counted almost none of the profiles you used.** The count was lost when the popup closed right after a switch. Earlier switches were not recorded, so counting starts with your first switch after the update.
- **Opening a switch-role link (`https://signin.aws.amazon.com/switchrole?account=…&roleName=…`) now makes the popup list only the roles of that account.** The role you choose opens in the same tab. If the role in the link is not in your configuration, you can choose another role of the same account. When you are not signed in to AWS, AWS drops the account from the link, so the list is not narrowed.
- Fixed the popup refusing every role on a tab that shows a link to an account that is not in your configuration.
- **The popup now shows when a new version is ready, with an Update button.** The browser does not apply an update while the extension is in use, so you could stay on an older version without knowing. You can also press **Check for updates** below the version number on the settings page. Updating closes the settings page, so save your changes first.

## 0.4.1 (2026-12-25)

- **Fixed: several permission sets could be listed for reading S3, but only one S3 URL.** Each permission set can now have its own URL. People with their own permission set can read their own file, and others their group's, from one shared configuration. See [Providers](https://yacchi.github.io/session-workspace/providers.html#s3-url-per-permission-set). Update every browser to 0.4.1 before using several URLs.

## 0.4.0 (2026-12-25)

- **A Console link that names no account now shows the AWS session chooser even when only one session is open.** AWS opens such a link in that session without asking, even if it was meant for another account. To go back to that behavior, turn off **Show the session chooser for links without an account, even with only one session** on the settings page. See [Help](https://yacchi.github.io/session-workspace/help.html#session-chooser).
- A sign-in link with an account number (`https://<account>.signin.aws.amazon.com/console`) no longer opens in a session of another account.
- **Choose a role** and Profile names now also appear on AWS's new session page, “AWS sign-ins”.

## 0.3.4 (2026-12-23)

- **Fixed the extension not working in other tabs while an AWS Console tab had been in the background for a long time.** It kept waiting for an answer from a tab the browser had put to sleep.
- **After you press a role, the left side of the popup says “Opening …” until the role opens.**
- The notice shown when the background process does not respond now has a **Restart the extension** button. Your settings are kept. See [Troubleshooting](https://yacchi.github.io/session-workspace/help.html#stays-on-loading).

## 0.3.3 (2026-12-23)

- **Fixed a press right after opening the popup switching to a different role from the one you aimed at.** Open sessions join the top of the list a moment later and push the rows down. A row that has just moved now ignores the mouse for half a second. If a press does nothing, press again.
- **Fixed switching onward from a role that two profiles lead to.** When a session opened from one profile was closed and the same role was opened from the other, the session could keep the first profile's name, and switching on from there stopped working.
- **“Share this extension's state” under Diagnostics now replaces names with placeholders.** Profiles, accounts, roles, users and other names appear as `profile-1` and so on, and the same name always gets the same placeholder. Choose “Include real names” when you need the originals.
- Diagnostics links to a [report page](https://yacchi.github.io/session-workspace/report.html) that tells the author about a problem without posting it in public. The extension never sends the report by itself.
- The notice shown when the background process does not respond, and Diagnostics, now link to [Troubleshooting](https://yacchi.github.io/session-workspace/help.html).

## 0.3.2 (2026-12-22)

- **The popup shows your saved role list right away.** It used to wait for AWS to return the list of sessions, so a slow answer delayed every role. Open sessions are now filled in as the answers arrive.
- When the extension's background process does not respond, the popup and the options page no longer stay on loading. They show how to recover (turn the extension off and on again), your saved settings stay visible, and the diagnostic report can still be saved.
- The extension no longer keeps its background process running while it is not needed. The `idle` permission is no longer requested.

## 0.3.1 (2026-12-21)

- **The effective configuration table can be narrowed with the same tag buttons as the popup.** Only profiles carrying every pressed tag remain, and the buttons work together with the search field.
- The right side of the options page now reaches the bottom of the window; the version moved under the menu. The controls above the effective configuration table share one row, and the column chooser folds away.
- Short one- or two-sentence explanations no longer wrap early when the page has room for them.
- In the provider list, the label column has the same width on every card.

## 0.3.0 (2026-12-21)

- **Organization settings.** An administrator can distribute providers, tag rules and settings with a document in a bucket of the organization's AWS account (`session-workspace-<account>-<region>-an`). Each item is either "fixed" (users cannot change it) or "recommended" (a starting value). Where to read it is given by Chrome's managed policy, a setup code, or an `[sso-session]` in the config file. Users review the content once before it is first applied. See the [administrators' page](https://yacchi.github.io/session-workspace/admin.html).
- **The identity that reads S3 can be written as an account and a permission set.** Write `sws_s3_account_id` and `sws_s3_role_name` in the `[sso-session]`. The permission set may be a pattern such as `User*, GroupDev`: the patterns are tried from the left against your assigned permission sets, and the first one that matches exactly one is used. The same few lines can go to everyone on a team.
- `sws_s3_profile` is retired. If the config file has it, it is rewritten to the account and permission set of the profile it pointed to. When that is not possible (for example a chain with `role_arn`), a warning shows the new keys.
- In the provider editor, when connected, the account and permission set can be chosen from lists.
- The behavior added in 0.2.1 that treated the reading profile as `default` when the fetched config had none is removed. Profiles with `sso_session` in the fetched config are the starting points of chains.
- **Automatic renewal is removed.** An expired session is reopened with the **Resume this role** button on the expired page, or from the popup, so the extension never issues a new AWS session you did not ask for. `sws_auto_renew` and `renew_before_minutes` are ignored if present.
- **Only the config file and the script sync.** Providers and display settings are rebuilt from the config file on each device. Sort order, table columns and AWS projects can now be written there too (`profile_order`, `effective_columns`, `aws_projects`). What 0.2.x left in sync is taken in once on first start. When synced data was written by a newer version of the extension, saving stops and the extension asks to be updated.
- **An open IAM Identity Center portal is detected and offered as a new provider.** With a start URL of the form `ssoins-….portal.<region>.app.aws`, `sso_region` can be omitted.
- The provider list is fetched again when the popup or options page opens and the list is older than the cache age (60 minutes by default; configurable).
- **The options page is reorganized.** The menu follows the order in which a configuration is built, tags are one table (profile counts, drag to reorder), and explanations are short lines next to each field with links to this guide.
- Fixed hand-written profiles sometimes disappearing from the list after a provider was saved.
- The options page shows the version and links to its GitHub release. You can check that the Chrome Web Store version was built from this repository's code with the steps in [Verify the version you installed](https://yacchi.github.io/session-workspace/verify.html).

## 0.2.1 (2026-12-18)

- When several providers are connected, a `source_profile` name is now looked up only among the profiles of the provider it came from. Before, a name used by two providers — `default`, most often — could start a role chain from the other organization's profile, and AWS refused the switch.
- A provider's `default` that is not written in its own configuration now means the profile the provider reads its configuration with, matched by Identity Center, account and permission set rather than by name.
- Account names guessed from profile names are worked out for each provider separately, so one provider's names no longer appear on another's profiles.

## 0.2.0 (2026-12-18)

- **Tags colour the list.** The default script tags each profile `admin`, `poweruser` or `readonly` from its role name, and the Tags section of the settings gives these tags a colour. The rules are added once and are yours to change. A colour can be typed as a code (`#c0392b`). One setting decides whether a tag's colour wins over a `color` the profile itself says, for configurations pasted from AESR.
- **Every profile carries its provider's name as a tag.**
- **Choose several tags in the popup.** The list shows the profiles that have all of them, and the choice stays when the popup is opened again. It is kept on this device only, so a work computer and a personal one can each start from their own tags.
- **Help beside each setting.** A "?" next to a setting opens a short explanation with an animation of what it does.
- **Providers in the config file.** A provider can be declared in an `[sso-session]` section, and tag rules and settings are kept in the configuration as INI, so one file describes the whole setup.
- **S3 keys with variables.** An S3 URL can contain the signed-in user's name or e-mail (`{sso_user_name}`, `{sso_email}`, `{sso_attr:localpart}`); the provider details show the key with them filled in.
- A failed fetch is now reported instead of keeping the old profiles silently, and S3 objects stored as `binary/octet-stream` are read.
- Screen text was rewritten in plain wording, using the names AWS uses.

## 0.1.0 (2026-12-14)

The first release.
