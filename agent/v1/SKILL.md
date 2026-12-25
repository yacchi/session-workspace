---
name: session-workspace-config
description: Write or review configuration for the Session Workspace for AWS browser extension - sso-session sections with sws_* keys, IAM Identity Center and S3 providers, S3 layouts per user or group, and organization.json. Use only when the user asks about this extension.
license: MIT
disable-model-invocation: true
---

# Configure Session Workspace for AWS

Help the user write the configuration of the extension.

- **The request has a `Connection` line** (the user pressed **Ask an AI agent**
  on the options page): the extension is open and answers you. Fetch
  https://yacchi.github.io/session-workspace/agent/v1/connect.md with `curl`,
  read all of it, and follow it. Always fetch it, even if this skill is
  installed: the installed copy may be older. Use the rest of this file for how
  to write S3 providers.
- **Otherwise** work on files and explain; the user applies the result in the
  extension. If they want you to read or change the live settings, tell them to
  press **Ask an AI agent** on the options page and paste the request here.

## Read the guide first

The published guide is the reference. Fetch only the page the task needs, and
do not rely on memory for key names or limits.

| Task | Page |
| --- | --- |
| Choose a setup | https://yacchi.github.io/session-workspace/help.md (Recommended setup) |
| IAM Identity Center, S3 URLs, variables, permission set patterns | https://yacchi.github.io/session-workspace/providers.md |
| Settings for a whole team (`organization.json`) | https://yacchi.github.io/session-workspace/admin.md |
| Tags and scripts | https://yacchi.github.io/session-workspace/customize.md |
| Coming from AWS Extend Switch Roles | https://yacchi.github.io/session-workspace/aesr.md |
| What a version added | https://yacchi.github.io/session-workspace/changes.md |

If a page cannot be fetched, say so and ask the user to paste it. Do not guess.

## Steps

1. **Look before asking.** Read the files the user points to. Ask before
   reading `~/.aws/config`; never read `~/.aws/credentials` or token caches.
2. **Ask only for what is missing**, in one message. For S3 you need: the start
   URL and region of the sso-session, the bucket and its region, the account and
   permission sets that read it, and which object belongs to which permission set.
3. **Write the smallest configuration that works.** Keep the keys the user
   already has. Mark every value you made up as a placeholder.
4. **Check it** against the list below, then show the result with a table:
   who (which permission set) reads which object.
5. **Tell the user how to confirm it**: paste it into the manual configuration
   on the settings page. An sso-session with `sws_*` keys appears under
   **Providers**, waiting to be connected; there is no need to add it by hand.
   Connect, fetch, and compare the permission set and S3 path in its details
   with the table.

## Example

People read their own file, and others the file of their group:

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

## Check before you hand it over

- `sws_sources` in the sso-session picks what is read: `s3` for the S3 object
  only, `identity-center` for the assigned accounts and roles only, or both,
  separated by a comma. Without it, a section with an S3 URL reads both.
- With several S3 URLs, their number equals the number of patterns, in the same
  order, and all name the same bucket and region.
- The bucket is taken to be in `sso_region`. If the user did not name its region,
  say so in your answer. If it differs, set `sws_s3_region`.
- Patterns are tried left to right, and the first that matches exactly one
  assigned permission set wins. A pattern that matches none is skipped, but one
  that matches several stops the fetch with an error; later patterns are not
  tried. Put the more specific choice (a user's own)
  before the shared one. Say what happens to somebody in two groups: only the
  first matching row is read, and nothing is merged.
- Nobody falls back to another object. A person whose permission set maps to a
  missing object gets an error, so list the objects that must exist.
- Choosing an object is not access control. If groups must not read each
  other's files, say that the permission set or bucket policy has to enforce it.
- Several S3 URLs need extension 0.4.1 or later in every browser. Older versions
  cannot read that provider, and reject a whole `organization.json` that has one.

## Limits

- Do not upload to S3, change IAM or bucket policies, or deploy anything unless
  the user asks for that step.
- Do not put secrets, access keys or tokens in any of these files.
- Do not send account IDs, role names or bucket names to any service other than
  the ones the user is already using.
