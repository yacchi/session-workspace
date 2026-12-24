# Troubleshooting and FAQ

Find your problem under Troubleshooting, or your question under FAQ. Each answer gives the first thing to try and links to the page with the details.

## Troubleshooting {#troubleshooting}

### The popup or settings page does not work or keeps loading {#stays-on-loading}

The extension's background process has stopped answering. Turn the extension off and on again. Your settings are kept.

**From version 0.3.4,** the popup and the settings page show a **Restart the extension** button when this happens. Press it first, then reopen the page. If there is no button, or it does not help, follow these steps.

1. Open `chrome://extensions`.
2. Turn off **Session Workspace for AWS**, then turn it on again.
3. Reopen the popup or the settings page. From version 0.3.2 the page itself tells you this when it happens (“The extension's background process is not responding”).

Do not remove the extension. Removing it deletes your settings. You may also need to sign in to AWS again. If the page still does not load, restart Chrome. Then report it as described in [How to report a problem](https://yacchi.github.io/session-workspace/help.html#report-problem).

### A role does not open {#role-does-not-open}

One cause is that multi-session is off in the AWS Console. The popup then says "Multi-session is off in this AWS Console. Turn it on to switch roles."

1. Open the account menu at the top right of the AWS Console and turn on multi-session support. Turning it on signs no one out.
2. Click the role in the popup again.

If another message appears, it says what to check. "The session you switch from is not open" means you need to open the tab of the session the role is switched from. "AWS says the session you switch from cannot assume this role" means the `source_profile` of the profile does not have permission to assume that role. See [Getting started](https://yacchi.github.io/session-workspace/getting-started.html#multi-session).

### The session has expired {#session-expired}

When a session expires, the page shows a **Resume this role** button. The extension does not renew sessions on its own.

1. Click **Resume this role** on the expired page, or click the profile in the popup.
2. If a sign-in window for IAM Identity Center opens, approve it there. The role then resumes.

If the button does not appear, the option may be turned off. See [Changes to the AWS Console](https://yacchi.github.io/session-workspace/settings.html#console).

### A role is missing or out of date in the list {#roles-missing}

Check these in order.

1. **Tag filter.** The popup shows only the profiles of the tag you pressed. Press the tag again to clear the filter. A tag set to **List only when searching** keeps its profiles off the list until you search or pick the tag.
2. **Fetch again.** On the settings page, press **Refresh all** on **Providers**, or **Fetch / refresh** for one provider. The list is also fetched again when you open the popup or the settings page after the time set in [When Providers are fetched again](https://yacchi.github.io/session-workspace/settings.html#cache).
3. **Provider error.** If the popup says "Settings fetch failed", or the provider's **Last Fetch** says it failed, open the **Diagnostics** section of the settings page. It says why the fetch failed.

See [Customizing the list](https://yacchi.github.io/session-workspace/customize.html#tag-rules) for the tag rules.

### IAM Identity Center or S3 fetch fails {#fetch-fails}

Open the **Diagnostics** section of the settings page. It shows the requests and why a fetched configuration was rejected.

1. With **Portal session**, the start URL must be the `https://ssoins-….portal.<region>.app.aws` form. An `awsapps.com` start URL needs **OIDC**.
2. For an S3 object, **Bucket region** must be the region where the bucket is.
3. For an S3 object, the permission set patterns are tried from left to right. The first pattern that matches exactly one permission set assigned to you is used. A pattern that matches none is skipped. The fetch fails if a pattern matches several permission sets, or if no pattern matches any.

See [Providers: IAM Identity Center](https://yacchi.github.io/session-workspace/providers.html#identity-center) for the details of each setting.

### Settings do not sync, or saving stops {#settings-not-synced}

- **Saving stops and asks you to update the extension.** Another device has written the synced settings with a newer version of the extension. Update the extension on this device. Syncing then continues.
- **An item says "Not synced".** Chrome sync has a limit of 96 KB, shared by the configuration file and the script. Open **Sync usage** on the settings page to see how much is used. An item that does not fit stays in this browser only.
- **Nothing syncs.** Syncing is on only when you choose **Chrome sync** under **Configuration sync**. See [Syncing settings](https://yacchi.github.io/session-workspace/settings.html#sync).

### The session limit is reached {#session-limit}

AWS allows five sessions at a time, including the one you signed in with. The popup says "AWS has reached its limit of five sessions at a time".

1. In the AWS Console, sign out of one of the sessions.
2. Switch to the role again.

### A link shows the session chooser instead of opening {#session-chooser}

When a Console link does not say which account it is for, AWS shows its session chooser. With only one session open, AWS normally skips the chooser and opens the link in that session, even if the link was meant for another account. **This extension shows the chooser in that case too**, so that you do not work in the wrong account.

- **To use a session in the list**, choose it. The page you wanted opens.
- **To use another role**, press **Choose a role** on the page and pick one in the popup.

With no session open, you get the AWS sign-in page as usual. A link that names an account opens without asking when you have one session for that account.

To go back to AWS's own behavior, turn off **Show the session chooser for links without an account, even with only one session** on the settings page ([list of changes](https://yacchi.github.io/session-workspace/settings.html#console)).

### How to report a problem {#report-problem}

1. Open [Report a problem](https://yacchi.github.io/session-workspace/report.html) and write what happened. You do not need to sign in or have a GitHub account.
2. If the settings page opens, go to **Diagnostics**. Under **Share this extension's state**, press **Copy** and paste the text into the report page.
3. Press **Send** and note the receipt number. If you also open a public issue on [GitHub](https://github.com/yacchi/session-workspace/issues), write that number instead of attaching the report.

What you send is not published. Only the author receives it, uses it only to investigate the problem, and it is deleted automatically after 90 days. In the report text, names such as profiles, accounts, roles and users are replaced with placeholders like `profile-1`. It does not contain credentials or tokens. **In version 0.3.2 and earlier the text contains the real names.** The report page does not accept it, so send only a description of the problem, and do not paste that text into a public issue. See [Privacy](https://yacchi.github.io/session-workspace/privacy.html#problem-reports) for details.

## FAQ {#faq}

### How is this different from AESR, and can I move over? {#aesr}

Session Workspace reads your AESR configuration as it is, with the same keys, so you can paste it in. The main difference is that each role opens as its own AWS Console session through AWS multi-session sign-in. Both extensions can be installed at the same time while you try it. See [Moving from AESR](https://yacchi.github.io/session-workspace/aesr.html).

### Can I use my `~/.aws/config` as it is? {#aws-config}

Yes. Paste the file under **Config file** on the settings page, then click **Activate configuration**. Single sign-on profiles open once you connect an IAM Identity Center provider. Do not paste `~/.aws/credentials`, because the extension does not use access keys. See [Getting started](https://yacchi.github.io/session-workspace/getting-started.html).

### Can I open several roles in the same account? {#same-account-roles}

Yes. A role in the same account opens next to the one you are using, or in its place. The popup asks which, unless you chose a default on the settings page. See [Roles in the same account](https://yacchi.github.io/session-workspace/settings.html#same-account).

### Does it store credentials, and where does my data go? {#data}

It keeps no role credentials and no long-lived secret. The OIDC method keeps an access token that lasts about an hour, in session memory only. Profiles and settings are stored by Chrome on this device. If you choose **Chrome sync** under **Configuration sync**, the configuration file and the script are also stored in Chrome sync, which belongs to your Google account. Data is sent only to AWS, to the S3 bucket or local service you configure, and to `127.0.0.1` on your machine. Data reaches an AI service only when you press **Copy message** and paste it yourself, or run **Ask an AI agent** with an agent you choose. See [Privacy](https://yacchi.github.io/session-workspace/privacy.html).

### Which permissions does it ask for, and why? {#permissions}

The permissions and the hosts they are used for are listed in the [README](https://github.com/yacchi/session-workspace#network-access-and-permissions). The extension asks Chrome for a provider's host only when you save or connect that provider.

### Does it work in Edge, Brave or Firefox? {#browsers}

The extension is published for Chrome 127 or later. This site does not say that it works in other browsers, so use Chrome.

### Does it renew sessions automatically? {#renew}

No. Automatic renewal was removed in version 0.3.0. The extension never starts a new AWS session you did not ask for. When a session expires, press **Resume this role**. See [Changes to the AWS Console](https://yacchi.github.io/session-workspace/settings.html#console).

### Can I share settings with my team? {#team}

Yes, in two ways. Your team can read one INI file from S3 through an IAM Identity Center provider, see [What to put in S3 or the local service](https://yacchi.github.io/session-workspace/providers.html#what-to-publish). An administrator can also publish an organization configuration, where some settings are fixed and cannot be changed by members. See [For administrators](https://yacchi.github.io/session-workspace/admin.html).

### Is it free, and is the source open? {#free}

It is free, and the source is open under the MIT License. The source code is on [GitHub](https://github.com/yacchi/session-workspace).

### How do I move to another PC, or back up my settings? {#backup}

Choose **Chrome sync** under **Configuration sync** on the settings page. The configuration file and the script then reach your other devices. Without sync, copy the text of **Config file** and **Script** into files you keep. See [Syncing settings](https://yacchi.github.io/session-workspace/settings.html#sync).

### Recommended setup by situation {#recommended-setup}

Find your situation in the table. The link goes to the page with the steps.

| Situation | What to use | Details |
| --- | --- | --- |
| You are moving from AESR | Paste your AESR configuration as it is | [Moving from AESR](https://yacchi.github.io/session-workspace/aesr.html) |
| You have a `~/.aws/config` | Paste it under **Config file** | [Getting started](https://yacchi.github.io/session-workspace/getting-started.html) |
| Your company uses IAM Identity Center | An IAM Identity Center provider | [Providers](https://yacchi.github.io/session-workspace/providers.html#identity-center) |
| Your team shares one configuration from S3 | An INI file in S3, read through an IAM Identity Center provider | [What to put in S3 or the local service](https://yacchi.github.io/session-workspace/providers.html#what-to-publish) |
| An administrator rolls it out to the organization | `organization.json` in S3, delivered by setup code, Chrome policy or the config file | [For administrators](https://yacchi.github.io/session-workspace/admin.html) |
| Your own tool generates the profiles | A native local service on `127.0.0.1` | [Providers](https://yacchi.github.io/session-workspace/providers.html#native-local-service) |
| You have many roles to narrow down | Tags, and the script | [Shaping the list](https://yacchi.github.io/session-workspace/customize.html) |
