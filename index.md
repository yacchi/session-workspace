# Session Workspace for AWS

A Chrome extension for switching AWS roles in the AWS Console and keeping multiple Console sessions open side by side.

**For AWS Console multi-session only.** The extension opens each role as its own session through AWS multi-session sign-in, so multi-session support must be turned on in the AWS Console. With it turned off, no role can be switched and the extension has nothing to offer. See [Getting started](https://yacchi.github.io/session-workspace/getting-started.html#multi-session).

[Add to Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [Get started](https://yacchi.github.io/session-workspace/getting-started.html)

Extension popup showing available AWS roles

## Overview

- Loads profiles from IAM Identity Center, an S3 object, a local service on `127.0.0.1`, Builder ID AWS projects, or configuration you paste. You can paste your AWS shared config file (`~/.aws/config`) or an AESR configuration without changes.
- Opens each profile as its own AWS Console session via AWS multi-session sign-in, so you can keep production and development open at the same time. The Console header takes the profile's color, and with **Group Console tabs by account** turned on, each account's tabs go in their own tab group. Production and development open side by side, told apart by tab group and header color
- Opens another role in the same account next to the one you are using, or in its place. The popup asks which you want. Opening another role in the same account alongside the current one
- When a session expires, the page shows a **Resume this role** button. Click it to bring the same page back with a new session. The extension does nothing until you click it. Resuming an expired page with its button
- On the AWS session chooser, each session shows its profile name at the top. AWS lists sessions only by account number and role, so the name tells you which one is which. Profile names on the cards of the AWS session chooser
- Follows `source_profile` role chains automatically.
- Uses tags, search, and a short script to control which profiles appear in the popup along with their names and colors.
- Optionally lets an AI agent draft your configuration and script; nothing changes until you adopt it.

Filter by tag and search

## Documentation

- [Getting started](https://yacchi.github.io/session-workspace/getting-started.html): installing the extension and opening your first role
- [Providers](https://yacchi.github.io/session-workspace/providers.html): loading profiles from IAM Identity Center, S3, a local service or AWS projects
- [Customizing the list](https://yacchi.github.io/session-workspace/customize.html): tags, the script and popup controls
- [Configuring with an AI agent](https://yacchi.github.io/session-workspace/ai.html)
- [Troubleshooting and FAQ](https://yacchi.github.io/session-workspace/help.html): what to do when something stops working, and common questions
- [Moving from AESR](https://yacchi.github.io/session-workspace/aesr.html)
- [Privacy](https://yacchi.github.io/session-workspace/privacy.html)

## Privacy

The extension has no server of its own and does not send data to the author, analytics or advertising services. It connects only to AWS, the S3 bucket or local service you configure, and 127.0.0.1. Role credentials and long-lived secrets are not stored. Details are in the [privacy policy](https://yacchi.github.io/session-workspace/privacy.html), and the source code is on [GitHub](https://github.com/yacchi/session-workspace).
