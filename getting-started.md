# Getting started

## 1. Install

Add the extension from the [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf). It needs Chrome 127 or later.

To build it yourself instead, see the [source code](https://github.com/yacchi/session-workspace): `pnpm install`, `pnpm build`, then load `dist/` from `chrome://extensions` with **Developer mode** on.

## 2. Turn on multi-session {#multi-session}

The extension works only with AWS Console multi-session support. Sign in to the AWS Console, open the account menu at the top right, and turn on multi-session support. Turning it on signs no one out. The Console then keeps up to five sessions in one browser.

If multi-session is off, the popup says so and no role is switched.

## 3. Add your first profiles

The quickest start is to paste the configuration you already have:

1. Open the settings page: right-click the extension's icon and choose **Options**, or click the gear icon in the popup.
2. Open **Config file**, paste it and click **Activate configuration**.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

You can paste your AWS shared config file (`~/.aws/config`) as it is: `[profile …]` sections with `role_arn` and `source_profile`, AWS CLI single sign-on profiles with `[sso-session …]`, `sso_account_id` and `sso_role_name`, and profiles written by `aws login` are all read. Single sign-on profiles open once you connect an [IAM Identity Center provider](https://yacchi.github.io/session-workspace/providers.html#iam-identity-center). An AESR configuration works as it is too. The extension does not use access keys, so do not paste the `~/.aws/credentials` file.

To read profiles from IAM Identity Center, S3 or another source instead, add a [provider](https://yacchi.github.io/session-workspace/providers.html).

## 4. Open a role

Open the popup from the toolbar and click a profile. It opens as an AWS Console session in its own tab. Search by profile, role or account; the order can be by name, by how often you use a profile, or by `sws_priority`.

The popup

## The settings page

| Section | What it holds |
| --- | --- |
| General | Theme, language, Console options, and the hosts the extension has been granted |
| Providers | Where profiles are fetched from |
| Config file | The configuration you paste or write (`~/.aws/config` or AESR format) |
| Tags | Rules for the tags on your profiles |
| Script | The JavaScript that turns every source into profiles and shapes the popup |
| Effective configuration | Every profile actually in use, after every source and the script |
| Set up with AI | Configuring with an AI agent |
| Configuration sync | Whether settings stay on this device or go to Chrome sync |
| Organization | Settings handed out by your organization (shown only when there is one) |
| Diagnostics | Details for when a fetch or a sign-in fails, and the list of open sessions |

The effective configuration
