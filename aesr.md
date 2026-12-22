# Moving from AWS Extend Switch Roles

Session Workspace reads your existing AWS Extend Switch Roles (AESR) configuration as it is. It uses the same INI format as the AWS shared config file (`~/.aws/config`), which Session Workspace reads too.

1. In AESR's options, copy your whole configuration.
2. [Install Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) and open its settings page.
3. Open **Config file**, paste it, and click **Activate configuration**.
4. Open **Effective configuration** to check that every profile is there and can be opened.

The standard AESR keys keep their meaning: `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image` and `role_name_display`.

## What is different

- Each profile opens as its own Console session through AWS multi-session sign-in, so several accounts stay open side by side. With **Group Console tabs by account** turned on, each account's tabs go in their own tab group. Production and development open side by side, told apart by tab group and header color
- Another role in the same account opens next to the one you are using, or in its place; the popup asks which. Opening another role in the same account alongside the current one
- When a session expires, the page shows a **Resume this role** button that brings the same page back. Resuming an expired page with its button
- Besides the pasted INI, profiles can come from [IAM Identity Center, S3, a local service or AWS projects](https://yacchi.github.io/session-workspace/providers.html).
- Tags and a script shape the popup. See [Shaping the list](https://yacchi.github.io/session-workspace/customize.html).
- Sync is opt-in: settings stay on this device unless you turn on Chrome sync under **Configuration sync**.

Both extensions can be installed at the same time while you try it.
