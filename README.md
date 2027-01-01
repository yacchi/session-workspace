# Session Workspace for AWS

English | [日本語](README.ja.md) | [简体中文](README.zh-CN.md)

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/yacchi/session-workspace/badge)](https://scorecard.dev/viewer/?uri=github.com/yacchi/session-workspace)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18397/badge)](https://www.bestpractices.dev/projects/18397)

Switch AWS Console roles from the browser toolbar, and keep several accounts and roles open at the same time with AWS multi-session sign-in.

<img src="https://yacchi.github.io/session-workspace/assets/shots/en/light/popup.png" alt="The extension's popup: a search box, AWS profiles colored by tag, and a tag filter" width="420">

- Paste your AWS Extend Switch Roles (AESR) settings or `~/.aws/config` as they are.
- Open the Console for several accounts and roles side by side, in tabs of one window.
- Load profiles from IAM Identity Center, S3 or a local service, and share one configuration across a team.
- Find profiles with search, tags and colors. The interface is available in nine languages.

**[Add to Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf)** · **[User guide](https://yacchi.github.io/session-workspace/)**

### About this repository

The code is public so that you, your organization or an AI reviewer can audit it. The sections below cover what the extension connects to, what it keeps, how it is built and checked, and how to verify that the version in the Chrome Web Store was built from this code.

## What it is

A Chrome extension that fetches AWS role-profile configuration from S3 or a local service and lets you switch roles in the AWS Console. It works with the AWS Console's multi-session support, and does nothing useful without it. Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf), or [build it from source](#build-from-source).

Profiles come from providers: S3 with IAM Identity Center, a local service on `127.0.0.1`, and the AWS projects (Builder ID) this browser is signed in to. An optional organization document is read from one S3 bucket after you approve it.

## Network access and permissions

This extension talks only to AWS hosts and to `127.0.0.1` on your machine. It has no server of its own and sends nothing to the author, to analytics, or to advertising. The CSP `connect-src` of the extension pages limits connections to:

`'self'` `https://*.amazonaws.com` `https://console.aws.amazon.com` `https://*.console.aws.amazon.com` `https://signin.aws.amazon.com` `https://*.signin.aws.amazon.com` `https://*.app.aws` `http://127.0.0.1:*`

The sandbox page that runs scripts has `connect-src 'none'` and cannot connect anywhere.

### Messages from the setup page

The extension accepts messages only from the setup pages, `https://yacchi.github.io/session-workspace/setup/*`. Messages from any other page are ignored. The page that hands out setup links (`setup/` and its `index.html`) can:

- ask for the extension's version (`SETUP_LINK_HELLO`);
- open the confirmation page for a setup link in a new tab next to the page (`SETUP_LINK_OPEN`);
- open the page that checks a setup link, in the same way (`SETUP_LINK_CHECK`).

Any page under `setup/`, such as the editor for `organization.json`, can send `SITE_BRIDGE` messages from its top frame to:

- ask for the extension's version and what it supports (`hello`);
- open a page that asks you whether to hand over your settings, in a new tab next to the page (`settings.request`), and collect your answer (`settings.result`);
- open a preview of a draft `organization.json` in a new tab next to the page (`preview.open`).

Your settings go to the page only after you press Hand over, and only as the text shown there: the settings an organization can distribute, tag rules, and providers. That includes provider names, start URLs, buckets, account IDs, and permission set names. You can leave out any of the three. Your script, config file, list of roles, and sign-in state are never included. The answer can be collected once, within 5 minutes, and only by the page that asked. The preview saves nothing, connects to nothing, and does not run the draft's script; its result is not sent to the page.

None of these messages can add a provider, request a permission, save a setting, or connect. Those happen only when you press Approve on the confirmation page for a setup link.

### Hosts granted at install

| Host                                 | Used for                                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `https://*.console.aws.amazon.com/*` | Role switching, reading the Console session list, and the content scripts on Console tabs                             |
| `https://*.signin.aws.amazon.com/*`  | Signing in to the Console (federation), the switch-role page, the multi-session chooser, and turning on multi-session |

### Hosts requested per origin when used

The manifest declares these broadly, but the extension asks Chrome for only the origins it needs, when you save or connect a provider. If you decline, that provider cannot be used. Chrome may list several hosts in one dialog, so the number of dialogs differs from the number of hosts granted (for example, Connect with the portal session method shows the portal and the two STS hosts in one dialog). The AI bridge does not use this permission: the bridge answers only the extension page through CORS, and the connection stays within the CSP entry `http://127.0.0.1:*`.

| Declared                    | Origins actually requested                                                                | When                                                                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `https://*.amazonaws.com/*` | `https://<bucket>.s3.<region>.amazonaws.com/*`                                            | When you save an S3 location, for the region you choose                                                                      |
|                             | `https://sts.<region>.amazonaws.com/*` and `https://sts.amazonaws.com/*`                  | When you connect an IAM Identity Center provider (AssumeRole for role chains)                                                |
|                             | `https://oidc.<region>.amazonaws.com/*` and `https://portal.sso.<region>.amazonaws.com/*` | When you connect with the OIDC method                                                                                        |
|                             | `https://session-workspace-<account>-<region>-an.s3.<region>.amazonaws.com/*`             | When you approve setting up organization settings, or check a setup link (the bucket of the organization's settings account) |
|                             | `https://<bucket>.s3.<region>.amazonaws.com/*`                                            | When you approve or check a setup link that names its own bucket                                                             |
| `https://*.app.aws/*`       | `https://<instance>.portal.<region>.app.aws/*`                                            | When you connect with the portal session method                                                                              |
| `http://127.0.0.1/*`        | `http://127.0.0.1/*`                                                                      | Catching the OIDC sign-in redirect, and the native local service                                                             |

### Seeing and narrowing what is granted

The settings page lists the granted access under Providers, in the section titled **Granted access**. It is split into what was granted at install and what was granted later, with the providers that use each one. A later grant that no provider uses can be revoked there.

When a provider is deleted, or its S3 location, region, Start URL or connection method is changed and saved in this browser, the extension returns the origins that no other provider uses. A change synced from another browser is not compared: there, the unused origins are listed and can be revoked.

If a Chrome permission dialog shows a bucket host you do not recognize, decline it.

### API permissions

| Permission                            | Used for                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                             | Saving settings and state                                                                                                                                                                                                                                                                                                 |
| `tabs`                                | Finding Console tabs and opening sessions in new tabs, and finding an open IAM Identity Center portal (`*.portal.*.app.aws`) to offer adding it on the options page, the toolbar icon and the popup. Chrome shows this as "Read your browsing history"                                                                    |
| `tabGroups`                           | Grouping Console tabs by account, only while that setting is on (on by default)                                                                                                                                                                                                                                           |
| `scripting`                           | Injecting the content scripts into Console tabs that are already open, only within the hosts above                                                                                                                                                                                                                        |
| `alarms`                              | Session expiry checks                                                                                                                                                                                                                                                                                                     |
| `offscreen`                           | Running scripts in the sandbox                                                                                                                                                                                                                                                                                            |
| `declarativeNetRequestWithHostAccess` | Redirecting the OIDC sign-in return address (`127.0.0.1`) to an extension page. It also adds a parameter (`login_hint`) to the addresses of AWS's session chooser and account sign-in page, so that the chooser appears even with one session and the account in the link is kept; this can be turned off in the settings |

## What it keeps, what it does not do, and what it cannot protect against

- **No long-lived secret and no role credentials are kept.** The portal session method holds no token at all. The OIDC method keeps at most an access token that lasts about an hour, in session memory only, never on disk.
- **It does not read cookies or tokens.** Switching roles, reading the Console's session list and signing in run on the browser's own AWS cookies; the browser attaches them, and the extension never reads them.
- **No remote code.** Every script it runs is bundled, written by you, proposed by an AI agent you run and adopted by you, or offered by your organization and run only after you adopt it. Scripts run in a sandbox page whose `connect-src` is `'none'`.
- **No telemetry.** Nothing goes to the author, to analytics or to advertising.
- **Settings stay on the device** (`chrome.storage.local`) unless you turn on sync. Sign-in state, sessions, diagnostics and the organization record are never synced.
- **AI features send only what you choose.** **Copy message** puts text on your clipboard for you to paste. **Ask an AI agent** runs a bridge on `127.0.0.1` that accepts only the matching `Host` header and a secret that the page sends only after the bridge proves it holds a second one. What reaches the AI is decided by **Include the actual input values**: off sends only kinds and counts, on adds the actual values. **Let the AI adopt** is off by default and ends with the connection; it never adds or deletes a provider and never changes where one reads from. The copied request points the agent to steps on the [website](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) and carries the SHA-256 of the bridge program, whose source is `AGENT_BRIDGE_SOURCE` in `src/application/script-agent-bridge.ts`. The steps tell the agent not to run a program that does not match. The steps themselves are not checked, and the extension does not contact the website for this. The bridge secrets are in the copied request and in the saved `arw-connection.json` by design, and the bridge does not check which program holds them, so treat both like a password. The browser policy key `organizationDocument` applies an organization document without a review.

What it cannot protect against:

- A hijacked running browser or extension, or malware running as your user, can act within the browser session and use the sessions this extension manages.
- Host permissions do not stop a hijacked extension from sending data out. Extension pages can fetch any `*.amazonaws.com` host that answers CORS within the CSP `connect-src`, and opening a tab is outside the CSP. Their value is that you can see what is granted and narrow it.
- Turning **Include the actual input values** off limits what is sent to an AI, but it does not stop an AI that deliberately encodes values in what it gets back, for example a script written to turn values into profile counts.

## Privacy

This section is the privacy policy of Session Workspace for AWS.

The extension has no server of its own. It collects nothing for the author and sends nothing to analytics or advertising. It has no remote code (see above).

- **AWS sign-in state.** It uses the browser's AWS Console and access portal sessions to switch roles, list sessions and sign in. It does not read cookies.
- **AWS Console pages and tabs.** The content scripts read the account, role and session list shown on AWS Console and sign-in pages. The `tabs` permission is used to find Console tabs and open sessions in them. The options page, the toolbar icon and the popup also read the addresses of open tabs, only to offer adding an IAM Identity Center portal (`https://ssoins-….portal.<region>.app.aws`) that is not configured yet; nothing is sent anywhere. Portals you choose not to add are remembered on this device and never synced. This detection can be turned off in the settings (`detect_open_portals`).
- **Your configuration.** Profiles, providers, the script, tags and settings are stored by Chrome on this device. If you turn on syncing on the settings page, the manual configuration and the script are stored in Chrome sync, which belongs to your Google account. Settings, tag rules and providers written in the manual configuration travel with it; a local service provider is never synced.
- **Organization settings.** Read from one file in one S3 bucket (`organization.json`, unless the setup link names another) only after you approve where to read it, with the credentials of one permission set, and kept on this device. Checking a setup link reads the same file when you press **Check**, with each permission set that matches, and keeps nothing.
- **Where data is sent.** Only to AWS (the hosts listed under [Network access and permissions](#network-access-and-permissions)), to the S3 bucket or local service you configure, and to `127.0.0.1` on your machine.
- **AI features.** Data reaches an AI service only when you paste a copied message yourself, or run **Ask an AI agent** with an agent you choose.

The use and transfer of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the Limited Use requirements. No data is sold, used for advertising or creditworthiness, or read by people.

Questions about privacy go to [GitHub Issues](https://github.com/yacchi/session-workspace/issues). To delete the data, uninstall the extension. Data you chose to sync can also be removed by clearing Chrome sync data in your Google account.

## Security

What is done, as facts you can check:

- **CodeQL** (extended query suite) scans every push to `main`. The findings are in the repository's code scanning alerts.
- **Dependabot** alerts and security updates are on, and Dependabot updates the GitHub Actions.
- **Zero runtime dependencies.** `package.json` has only development dependencies; the extension bundles its own code.
- **Secret scanning** with push protection is on.
- **Reproducible builds.** Building the same commit gives the same files. Each version in the Chrome Web Store has a tag `v<version>` and a GitHub release with the zip, SHA-256 lists and a build provenance attestation. See [Verifying a release](#verifying-a-release).
- **OpenSSF Scorecard** runs weekly and on every push to `main`; the badge at the top links to the result.
- **Minimal permissions.** The workflows grant permissions per job and default to read-only, GitHub Actions are pinned to commit SHAs in `.github/workflows/actions.lock`, and the extension's own permissions are listed above.
- **No server of its own, no long-term secrets.** The extension has no backend, and the release workflow uses no stored secrets (it signs in with GitHub's short-lived token).

Report vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/yacchi/session-workspace/security/advisories/new), not in issues. See [SECURITY.md](./SECURITY.md).

## Verifying a release

Each version published to the Chrome Web Store has a tag `v<version>` in this repository (for example `v0.2.1`), and a [GitHub release](https://github.com/yacchi/session-workspace/releases) with the build made by the `release` workflow from that tag:

- `session-workspace-<version>.zip`: the built extension, zipped in a fixed order with fixed timestamps.
- `session-workspace-<version>.zip.intoto.jsonl`: the build provenance attestation of the zip.
- `SHA256SUMS`: the hash of the zip.
- `FILES.sha256`: the hash of every file in the zip, one `<sha256>  <path>` line per file, sorted, with paths relative to the extension root.
- `FILES.normalized.sha256`: for JSON and PNG files, the hash of their content independent of how they are encoded (see below).
- `coverage-summary.txt`: the test coverage summary of that build.

A release proves where a build came from: this repository, this tag, built by this workflow. It does not prove the code is safe; read it for that.

**Check the build's provenance.** With the [GitHub CLI](https://cli.github.com/), in the folder holding the downloaded zip:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace
```

To use the attestation file from the release instead of fetching it from GitHub:

```sh
gh attestation verify session-workspace-<version>.zip -R yacchi/session-workspace \
  --bundle session-workspace-<version>.zip.intoto.jsonl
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

## Contributing

- **Issues are welcome**: bug reports, questions and ideas, at [GitHub Issues](https://github.com/yacchi/session-workspace/issues).
- **Pull requests are not accepted.** Only the maintainer and Dependabot can open them, which the repository setting enforces. This keeps code from outside out of an extension that handles AWS sign-in.
- A fix prompted by an issue is written by the maintainer, and the reporter is credited with `Co-authored-by`.
- Report vulnerabilities privately, not in issues (see [Security](#security)).

See also [CONTRIBUTING.md](./CONTRIBUTING.md).

## Build from source

```sh
pnpm install --frozen-lockfile
pnpm build
```

Then load `dist/` with **Load unpacked** on `chrome://extensions` (Developer mode on). `pnpm check` runs formatting, lint, types, tests and the build; `pnpm test:coverage` prints a coverage summary.

## License

[MIT](./LICENSE)

## Trademarks

This is an independent project. It is not affiliated with, sponsored by, or endorsed by Amazon Web Services, Inc. or its affiliates. Amazon Web Services, AWS and the names of AWS services are trademarks of Amazon.com, Inc. or its affiliates.
