# Providers

A provider is a source of profiles. Add one under **Providers** on the settings page. Every enabled provider is combined with the manual configuration and run through the [script](https://yacchi.github.io/session-workspace/customize.html) to produce the effective configuration.

| Kind | Reads | Signs in |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/providers.html#identity-center) | The accounts and roles assigned to you, an S3 object, or both | Borrows the access portal session, or OIDC |
| [Native local service](https://yacchi.github.io/session-workspace/providers.html#native-local-service) | An endpoint on 127.0.0.1 | No |
| [AWS projects (Builder ID)](https://yacchi.github.io/session-workspace/providers.html#aws-projects-builder-id) | The projects this browser is signed in to | No token |

## The Providers list

Above the list on the **Providers** page are **Refresh all** and **Add provider**. **Provider settings**, below the list, holds two settings:

- **Detect open IAM Identity Center portals** (`detect_open_portals`): when an IAM Identity Center portal that is not set up yet is open in a tab, a badge on the toolbar icon and a line in the popup offer to add it as a Provider. **Add** asks for the sso-session name, then saves and connects in one step. **Don't add** closes the offer for that portal.
- **Minutes before the list is fetched again** (`provider_cache_max_age_minutes`): see [When Providers are fetched again](https://yacchi.github.io/session-workspace/settings.html#cache).

The Providers list

For what to put in an S3 object or behind a local service, see [What to put in S3 or the local service](https://yacchi.github.io/session-workspace/providers.html#what-to-publish).

The extension asks Chrome for a host only when you save or connect a provider that needs it. The hosts and what each is used for are listed in the [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).

## IAM Identity Center {#identity-center}

### Setup

Adding an IAM Identity Center provider

Choose **IAM Identity Center** as the **Kind**, then fill in:

- **Name**: the name shown in the list. Renaming a provider keeps its authorization and its fetched data.
- **sso-session**: chosen from the `[sso-session …]` sections of the manual configuration. It supplies the start URL (`sso_start_url`) and the region (`sso_region`). To change them, change the manual configuration.
- **Connection method**: **Portal session** (the default) or **OIDC**. See below.
- **Data sources**: **Identity Center API (accounts and roles)**, **S3 object**, or both. With both, the script receives two sources from this provider.
- **S3 URI**: with **S3 object** only. `s3://<bucket>/<key>` or `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Bucket region**: with **S3 object** only. If you save with the wrong region, the extension tells you where the bucket is and does not save.
- **Account ID** and **Permission set**: with **S3 object** only. The account and permission set of the role that reads the object. The permission set can be a pattern (see [Permission set patterns](https://yacchi.github.io/session-workspace/providers.html#permission-set-patterns)).

In the provider's details the start URL is a link to the AWS access portal.

### S3 URL {#s3-url}

Write the **S3 URL** as `s3://<bucket>/<key>` or `https://<bucket>.s3.<region>.amazonaws.com/<key>`. When you save, Chrome asks only for access to that bucket's host. The region defaults to the `sso_region` of the sso-session; if the URL contains a region, that one is used.

The key can contain variables that are replaced with the values of the signed-in user. They are replaced at every fetch.

| Variable | Replaced with |
| --- | --- |
| `{sso_user_name}` | The IAM Identity Center user name |
| `{sso_email}` | The user's email address |
| `{sso_attr:<key>}` | The value of an attribute attached to the user in IAM Identity Center |

Example: `users/{sso_user_name}/roles.ini`. No other variables are available. If a value is empty, or contains `/`, `{`, `}`, `*` or `?`, the object is not fetched.

### Permission set patterns {#permission-set-patterns}

The S3 object is read with the role of a permission set in the account you set (`sws_s3_account_id` and `sws_s3_role_name` in the sso-session). The permission set is written as a pattern.

- `*` matches any characters.
- Separate patterns with commas; up to 8 are allowed.
- Patterns are tried from left to right. The first pattern that matches exactly one of the permission sets assigned to you is used. A pattern that matches none is skipped.
- If a pattern matches several permission sets, it is ambiguous and the S3 object is not fetched. Narrow the pattern.
- If no pattern matches, nothing is fetched either. The screen lists the permission sets assigned to you.

### A separate S3 URL for each permission set {#s3-url-per-permission-set}

To read different objects for a user's own permission set and for a group's, turn on **Use a separate S3 URL for each permission set** in the Provider editor and enter one row per permission set. In the configuration file, write the URLs in `sws_s3_url` in the same order as the patterns in `sws_s3_role_name`, separated by commas.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- Only the URL paired with the pattern that was used is read. If it cannot be read, the fetch fails; no other URL is tried.
- Write either one URL, or as many as there are patterns. All URLs must use the same bucket and region.
- This chooses what is read; it does not restrict access. Restrict who can read each object with permission set policies or the bucket policy.
- Update the extension in every browser to 0.4.1 or later before using several URLs. Earlier versions do not read such a Provider, and reject the whole of an `organization.json` that contains one.

### Keys in the configuration file {#ini-keys}

In an `[sso-session …]` section of the manual configuration, these keys describe the provider. A pasted section that has any of them appears under **Providers**, waiting to be connected.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| Key | Meaning |
| --- | --- |
| `sws_sources` | What to read: `identity-center`, `s3`, or both separated by a comma. Without it, both are read when there is an S3 URL, otherwise only `identity-center` |
| `sws_s3_url` | The S3 URL, or one per permission set pattern |
| `sws_s3_region` | The bucket's region. Needed only when it differs from `sso_region` and the URL does not contain it |
| `sws_s3_account_id` | The account of the role that reads the object |
| `sws_s3_role_name` | The permission set patterns, separated by commas |
| `sws_tags` | Tags for every profile from this provider |

### Portal session (default) {#portal-session}

The extension uses the browser's existing AWS access portal session without registering an OIDC client or storing tokens or credentials. Role credentials are fetched fresh on each use.

- The start URL must be the app.aws form: `https://ssoins-….portal.<region>.app.aws`. You find it in `sso_start_url` in `~/.aws/config` or in the IAM Identity Center console. With an `awsapps.com` start URL, use OIDC.
- **Connect** asks once for permission to the portal host.
- When an action you start (Connect, clicking a role, or **Fetch / refresh**) finds no portal session, the access portal opens in a small window. Once you sign in, the window closes automatically and the operation continues.
- Refreshes on a timer never open that window.
- The settings page shows how long the portal session has left, and the popup shows it too when the session is about to expire.
- If the portal's own API stops responding as expected, the settings page offers a temporary switch to OIDC. Switching in either direction is always up to you.

With an external SAML identity provider, the app.aws portal sends the IdP the ACS URL `https://<region>.sso.signin.aws/platform/saml/acs/…`. If the IdP's SAML application only has `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`, AWS rejects the sign-in after the IdP has authenticated you. Add the ACS URL on the IdP side, or use an `awsapps.com` start URL with OIDC.

### OIDC {#oidc}

1. Click **Connect** on the settings page. The first time, Chrome asks for the S3 and IAM Identity Center hosts and `http://127.0.0.1/*`, which catches the sign-in redirect. Accept it.
2. AWS sign-in opens in a small window. Sign in and allow access, or close the window to cancel.
3. The settings page reports the result. Click **Fetch / refresh**.

The extension keeps only the client registration and an access token that lasts about an hour, both in session memory, and never keeps a refresh token. Once the token expires, the next action you start opens the approval window. If your IAM Identity Center or IdP sign-in is still active, the window closes automatically and the action continues. Refreshes on a timer never open this window.

### Troubleshooting

**Diagnostics** on the settings page shows each request's endpoint, status and timing, and why a fetched configuration was rejected. To test the chain outside the extension, use `scripts/probe-identity-center.ts` in the [source code](https://github.com/yacchi/session-workspace).

## Native local service {#native-local-service}

Adding a native local service provider

Use this when your own tooling (for example `aws sso login` and a small local service) owns the configuration.

1. In **Providers**, choose **Native local service** and enter its URL.
2. Click **Save and connect**, then **Connect** (Chrome asks for `http://127.0.0.1/*`), then **Fetch / refresh**.

The endpoint must be:

- `http://127.0.0.1:<port>/<path>` exactly, `GET` only, no redirects
- `200` with the configuration, or `304` when nothing changed
- UTF-8, with a Content-Type of `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` or `application/json`
- optionally with a revision header `x-arw-revision: <token>`

It can return a ready INI, or any data your script turns into profiles.

## What to put in S3 or the local service {#what-to-publish}

### The same INI as `~/.aws/config`

The simplest thing to publish is an INI in the format of the AWS shared config file (`~/.aws/config`), the same format you can paste into the manual configuration. It needs no script.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

A profile can name a `source_profile` that is defined in another source, such as the manual configuration: every source goes through the script together.

- UTF-8, up to 4 MiB.
- S3 accepts the object's Content-Type `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` or `application/octet-stream` / `binary/octet-stream` (what S3 sets when you upload without a type). For example: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- A local service must answer with `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` or `application/json`. `application/octet-stream` is not accepted there.

### Any other format, read by your script

Whatever the extension cannot read as an INI is handed to your [script](https://yacchi.github.io/session-workspace/customize.html#the-script): declare `parseSource(source)` and return the profiles. `source.text` holds the content, and `source.kind` and `source.identity` say where it came from (`s3` with its bucket and key, or `loopback` with its endpoint).

For a JSON like this:

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

add this to the script:

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

Return `null` for anything that is not yours. Press **Try without saving** to check the result before you save.

### A minimal local service

Any program that serves the file over HTTP on 127.0.0.1 works. For example, with Python:

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

Then use `http://127.0.0.1:8080/config.txt` as the URL. Name the file `.txt`: Python serves `.txt` as `text/plain`, but `.ini` as `application/octet-stream`, which a local service may not use.

## AWS projects (Builder ID) {#aws-projects-builder-id}

Adding an AWS projects provider

Turns the projects of your Builder ID sign-in into profiles, without writing an INI.

1. In **Providers**, choose **AWS projects (Builder ID)**.
2. Click **Save and connect**. The projects are fetched once right away.

- It holds no token. It reads `https://signin.aws.amazon.com/sessions/v1/connected-accounts` with the browser's AWS sign-in.
- Each project becomes a profile with `aws_account_id`, `role_name`, `aws_account_name` and `sws_source = projects`. Other profiles chain to one with `source_profile`.
- When you are not signed in, the provider shows a **Sign in** link to `https://settings.aws.com/projects`, and the popup's status line indicates that you are signed out. The most recently fetched projects remain until the next successful fetch.
