# Privacy policy

Session Workspace for AWS does not connect to any server run by the author, does not collect data for the author, and does not send data to analytics or advertising services. It does not run remote code: every script it runs is bundled with the extension, written by you on the settings page, or proposed by an AI agent you run and adopted there. Scripts run in a sandbox page that cannot connect anywhere.

## What it handles

All of this is used only to provide the features of the extension.

- To switch roles, list sessions and sign in, the extension uses the browser's AWS Console and access portal sessions. It does not read cookies. With the OIDC method it keeps an access token that lasts about an hour, in session memory only. It keeps no role credentials and no long-lived secret.
- Its content scripts read the account, role and session list shown on AWS Console and sign-in pages. The `tabs` permission is used to find AWS Console tabs and open sessions in them.
- Profiles, providers, the script, tags and settings are stored by Chrome on this device. If you turn on syncing, only the configuration file and the script are stored in Chrome sync, which belongs to your Google account. Sign-in state, sessions and diagnostics are never synced.
- Data is sent only to AWS, to the S3 bucket or local service you configure, and to 127.0.0.1 on your machine. The exact hosts are listed in the [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).
- Data reaches an AI service only when you use **Copy message** and paste it yourself, or run **Ask an AI agent** with an agent you choose. See [what is sent](https://yacchi.github.io/session-workspace/ai.html#what-is-sent).

The use and transfer of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), including the Limited Use requirements. No data is sold, used for advertising or creditworthiness, or read by people.

## Problem reports {#problem-reports}

The extension never sends reports by itself. When you send one yourself from [Report a problem](https://yacchi.github.io/session-workspace/report.html), what you wrote, the state report if you pasted one, your email address if you entered one, and the time of receipt are stored on AWS in the Tokyo region. State reports that contain real names are refused. Only the author receives it and uses it only to investigate the problem and to reply to you. An AI service may be used in the investigation, but your email address is not given to it. It is deleted automatically after 90 days; the deletion can take a few more days to finish. The notification email to the author holds only the receipt number, a summary without names (version, error codes, whether you want a reply) and a link that stops working after 90 days; that email can remain longer. To have it deleted earlier, tell us the receipt number.

## Deleting your data

Uninstall the extension. Data you chose to sync can also be removed by clearing Chrome sync data in your Google account.

## Contact

For questions, use [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Report security problems through [private vulnerability reporting](https://github.com/yacchi/session-workspace/security/advisories/new).
