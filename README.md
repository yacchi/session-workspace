# Session Workspace for AWS

Chrome extension that fetches AWS role-profile configuration from S3 or a local service and lets you switch roles in the AWS Console. It works with the AWS Console's multi-session support, and does nothing useful without it. Paste an AWS shared config file (`~/.aws/config`) or an AESR configuration as is.

While the browser is in use, the extension keeps its background service worker running so the popup opens quickly. When the browser is idle or the screen is locked, it lets the worker stop.

## Install

- From the [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf).
- From source: `pnpm install`, `pnpm build`, then load `dist/` with **Load unpacked** on `chrome://extensions` (Developer mode on).

How to set it up and use it, in nine languages: [the user guide](https://yacchi.github.io/session-workspace/).

## How it uses your AWS sign-in

The configuration comes from providers: S3 with IAM Identity Center (the portal session by default, or OIDC with the authorization code flow and PKCE), a native local service on `127.0.0.1`, and the AWS projects (Builder ID) this browser is signed in to.

With the OIDC method, requests to AWS service APIs (S3, STS, IAM Identity Center) use only credentials from the extension's own sign-in. With the portal session method, the extension calls the AWS access portal with the browser's access portal session. It does not read cookies or tokens, and keeps no credentials. Switching roles in the Console, reading the Console's session list, signing out of a Console session and the quiet Console sign-in run on the browser's AWS Console cookies. With the portal session method, a profile that is the Identity Center permission set itself opens in a new tab through the access portal's Console shortcut, and the extension obtains no credentials for it. Resuming or renewing such a session opens the shortcut in a background tab that closes itself. A role one hop from the permission set is still issued. A Builder ID project's root profile opens in a new tab through https://signin.aws.amazon.com/v1/authenticate. A project's root profile is a profile the AWS projects provider generated (its `sws_source` is `projects`), or a profile whose account and role come from the `login_session` line that `aws login` writes. It is no longer a base that other profiles name as `source_profile`. A profile you write by hand reaches a generated root by naming it in `source_profile`. On each press the extension reads https://signin.aws.amazon.com/sessions/v1/connected-accounts with the browser's AWS sign-in cookies to find the role ARN and the IAM Identity Center instance the entry needs, and stores neither. Resuming or renewing a session opened this way opens the entry in a background tab that closes itself. When that list cannot be read, for example because you are not signed in to AWS, the press is refused.

Organization settings are read from `organization.json` in the bucket `session-workspace-<account>-<region>-an`. Where to read it is four values: the IAM Identity Center start URL and region, the account, and permission set names or patterns. They come from a setup code you paste on the settings page (for example `v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=111122223333&sso_role_name=ConfigReader`), from the browser policy key `organizationLocation`, or from an `[sso-session]` section of the manual configuration that has `sws_s3_account_id` and `sws_s3_role_name` and no `sws_s3_url`. Nothing is read until you approve setting them up. After you sign in, the extension reads only `organization.json`, with the credentials of the one permission set in that account that the patterns choose, and only from the bucket that account owns (the expected bucket owner is sent). If none of your permission sets in that account matches, or more than one matches, nothing is read. You review the settings once, and nothing applies until you press **Apply**. The browser policy key `organizationDocument` carries the whole document as JSON text instead, and applies without a review.

## Configuring with an AI agent

The settings page can hand the configuration to an AI. There are two ways:

- **Copy message** copies one message with the types, the current script and the shape of the input. Paste it into a chat such as claude.ai. Nothing comes back to the extension; you copy the AI's answer yourself.
- **Ask an AI agent** copies a request for a coding agent such as Claude Code. The request holds a small bridge program, which the agent saves as `arw-bridge.mjs` and runs with Node.js on your machine. The settings page then answers the agent's commands through that bridge: read the current configuration, inspect the input, check and preview a draft, send a change, and fetch the providers again. There is no separate command for proposing: a change the AI sends is shown on the settings page and changes nothing until you adopt it, unless **Let the AI adopt** is on (see below). If the settings page is reloaded during a session, press **Resume listening** to continue with the same request.

### What is sent

The switch **Include the actual input values** decides what reaches the AI. For the agent, the switch is read each time the page answers a command, so turning it off keeps values out of every later answer.

- Off: the kinds and counts of the sources, the shape and counts of the manual configuration and of the effective configuration, the names of well-known keys (AWS configuration keys and this extension's own keys), the current script as written, and the extension's settings in full except the tag rules. The tag rules are sent only as counts: how many rules there are, how many list always and how many only when searching, how many have a color and how many have a sort weight. Other keys are sent only as a count, without their names. Profile names and values are not sent. Tag names written in the script, for example in `arw.tag(...)`, are sent with the script.
- On: the actual values as well, including account IDs, role names, start URLs, profile names and the text of the manual configuration.

A change to the tag rules replaces every rule, so an AI that has only the counts is told to ask you for the current rules before it changes them.

Everything that is sent, a pasted message or an answer to the agent, reaches the AI's service.

### Let the AI adopt

**Let the AI adopt** is off by default. It applies to the current connection only: it turns off again when the connection ends or is lost, or when the settings page is reloaded, and it is never saved. While it is on, the AI can adopt its own proposals for:

- the manual configuration,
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

| Declared                    | Origins actually requested                                                                | When                                                                                                  |
| --------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `https://*.amazonaws.com/*` | `https://<bucket>.s3.<region>.amazonaws.com/*`                                            | When you save an S3 location, for the region you choose                                               |
|                             | `https://sts.<region>.amazonaws.com/*` and `https://sts.amazonaws.com/*`                  | When you connect an IAM Identity Center provider (AssumeRole for role chains)                         |
|                             | `https://oidc.<region>.amazonaws.com/*` and `https://portal.sso.<region>.amazonaws.com/*` | When you connect with the OIDC method                                                                 |
|                             | `https://session-workspace-<account>-<region>-an.s3.<region>.amazonaws.com/*`             | When you approve setting up organization settings (the bucket of the organization's settings account) |
| `https://*.app.aws/*`       | `https://<instance>.portal.<region>.app.aws/*`                                            | When you connect with the portal session method                                                       |
| `http://127.0.0.1/*`        | `http://127.0.0.1/*`                                                                      | Catching the OIDC sign-in redirect, and the native local service                                      |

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
| `tabGroups`                           | Grouping Console tabs by account, only while that setting is on (off by default)                         |
| `scripting`                           | Injecting the content scripts into Console tabs that are already open, only within the hosts above       |
| `alarms`                              | Periodic fetches and expiry checks                                                                       |
| `idle`                                | Letting the background service worker stop when idle                                                     |
| `offscreen`                           | Running scripts in the sandbox                                                                           |
| `declarativeNetRequestWithHostAccess` | Redirecting the OIDC sign-in return address (`127.0.0.1`) to an extension page                           |

## Privacy

This section is the privacy policy of Session Workspace for AWS.

The extension has no server of its own. It collects nothing for the author and sends nothing to analytics or advertising. It has no remote code: every script it runs is bundled with it, written by you on the settings page, or proposed by an AI agent you run and adopted there (see [Let the AI adopt](#let-the-ai-adopt)), or offered by your organization and run only after you adopt it in the script editor. Scripts run in a sandbox page that cannot connect anywhere.

What it handles, all to provide the features described above:

- **AWS sign-in state.** It uses the browser's AWS Console and access portal sessions to switch roles, list sessions and sign in. It does not read cookies. With the OIDC method it keeps an access token that lasts about an hour, in session memory only. It keeps no role credentials and no long-lived secret.
- **AWS Console pages and tabs.** The content scripts read the account, role and session list shown on AWS Console and sign-in pages. The `tabs` permission is used to find AWS Console tabs and open sessions in them.
- **Your configuration.** Profiles, providers, the script, tags and settings are stored by Chrome on this device (`chrome.storage.local`). If you turn on syncing on the settings page, the manual configuration, the script, the provider settings and the UI settings are stored in Chrome sync, which belongs to your Google account. Sign-in state, sessions and diagnostics are never synced.
- **Organization settings.** The organization record stays on this device (`chrome.storage.local`) and is never synced.
- **Where data is sent.** Only to AWS (the hosts listed under [Network access and permissions](#network-access-and-permissions)), to the S3 bucket or local service you configure, and to `127.0.0.1` on your machine.
- **AI features.** Data reaches an AI service only when you use **Copy message** and paste it yourself, or run **Ask an AI agent** with an agent you choose. What is included is described under [What is sent](#what-is-sent).

The use and transfer of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the Limited Use requirements. No data is sold, used for advertising or creditworthiness, or read by people.

To delete the data, uninstall the extension. Data you chose to sync can also be removed by clearing Chrome sync data in your Google account.

Questions about privacy go to [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Report security problems through [private vulnerability reporting](https://github.com/yacchi/session-workspace/security/advisories/new).

## What this extension cannot protect against

Neither connection method stores a long-lived secret, and neither keeps role credentials. The portal session method holds no token at all. The OIDC method keeps at most an access token that lasts about an hour, in session memory only, never on disk.

A hijacked running browser or extension, or malware running as your user, can still act within the browser session: anything able to act as you in the browser can use the sessions this extension manages. This extension cannot protect against that.

Turning **Include the actual input values** off limits what is sent to an AI, but it does not stop an AI that deliberately encodes values in what it gets back, for example a script written to turn values into profile counts.

## Verifying a release

Each version published to the Chrome Web Store has a tag `v<version>` in this repository (for example `v0.2.1`), and a [GitHub release](https://github.com/yacchi/session-workspace/releases) with the build made by the `release` workflow from that tag:

- `session-workspace-<version>.zip`: the built extension, zipped in a fixed order with fixed timestamps.
- `SHA256SUMS`: the hash of the zip.
- `FILES.sha256`: the hash of every file in the zip, one `<sha256>  <path>` line per file, sorted, with paths relative to the extension root.
- `FILES.normalized.sha256`: for JSON and PNG files, the hash of their content independent of how they are encoded (see below).

A release proves where a build came from: this repository, this tag, built by this workflow. It does not prove the code is safe; read it for that.

**Check the build's provenance.** With the [GitHub CLI](https://cli.github.com/), in the folder holding the downloaded zip:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

**Rebuild it yourself.** The build is reproducible: building the same commit gives the same files.

```sh
git clone https://github.com/yacchi/session-workspace.git
cd session-workspace
git checkout v<version>
pnpm install --frozen-lockfile
pnpm build
node scripts/file-hashes.mjs dist | diff - FILES.sha256
```

To give an old tag a release, run the `release` workflow by hand from `main` and enter the tag. Tags made before the release workflow existed do not contain `scripts/file-hashes.mjs`; run it from a newer checkout against that tag's `dist/`.

**Compare the installed extension.** Chrome keeps the installed files in `<profile>/Extensions/<extension id>/<version>_0/`, where `<profile>` is a folder such as `Default` inside Chrome's user data directory:

| OS      | User data directory                           |
| ------- | --------------------------------------------- |
| macOS   | `~/Library/Application Support/Google/Chrome` |
| Windows | `%LOCALAPPDATA%\Google\Chrome\User Data`      |
| Linux   | `~/.config/google-chrome`                     |

The extension id is the last part of the Chrome Web Store address, and `chrome://extensions` shows it too. Download `FILES.sha256` and `FILES.normalized.sha256` from the release into one folder, then run, with Node.js:

```sh
node scripts/verify-installed.mjs <extension-dir> FILES.sha256
```

The script hashes every file in `<extension-dir>` except `_metadata/`, which Chrome adds, and reports `MISMATCH`, `MISSING` and `EXTRA` files. It exits with 0 only when there are none. The Chrome Web Store re-encodes some files when it publishes them: JSON files are reformatted, PNG files are recompressed, and `manifest.json` gains the `key` and `update_url` entries. The script accepts these as `EQUIVALENT` when the content is the same, using `FILES.normalized.sha256` next to `FILES.sha256`, and does not accept any other change. Without that file, those files show as `MISMATCH`.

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
