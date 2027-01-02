# For administrators: organization settings

An organization can give every member the same starting configuration: settings, tag rules, providers and a script, with some of them fixed so that members cannot change them. The configuration is one JSON file, `organization.json`, in an S3 bucket in one AWS account. Members only need to be told where to find it.

## How it works

1. **Entry.** Four values tell the extension where to look: the IAM Identity Center start URL, its region, the account that owns the bucket, and the permission set names members use (comma-separated; `*` matches any characters; up to 8). You hand them out as a [setup link](https://yacchi.github.io/session-workspace/setup-link.html), as a Chrome managed policy, or as lines in the AWS config file.
2. **Bucket.** The extension reads `organization.json` from the bucket `session-workspace-<account id>-<region>-an` in that account. It signs in with the member's own permission set through IAM Identity Center and expects the account to own the bucket.
3. **Document.** `organization.json` holds settings, tag rules, providers and a script. Each setting is either `recommended` (members can change it) or `fixed` (members cannot). The script is the exception: it does not run until each member adopts it in the script editor.
4. **One confirmation.** Before a document read from a bucket is applied for the first time, the member is asked to confirm once. A document delivered whole through Chrome managed policy (`organizationDocument`) needs no confirmation.

## Generate the values

The [Make a setup link](https://yacchi.github.io/session-workspace/setup-link.html) page takes the four values and produces the setup link, the managed policy JSON, the config file lines and a skeleton of `organization.json`. Everything is computed in your browser.

## 1. Create the bucket

Create the bucket in the account regional namespace, so that the name is reserved for your account. Omit `--create-bucket-configuration` in `us-east-1`. Keep Block Public Access on.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

Members reach the file through a permission set. Give the permission set (or its inline policy) read access to the document and nothing else:

```json
{
    "Version": "2012-10-17",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "s3:GetObject",
            "Resource": "arn:aws:s3:::session-workspace-210987654321-ap-northeast-1-an/organization.json"
        }
    ]
}
```

To use a bucket you already have, give the S3 URL of the settings file when you make the [setup link](https://yacchi.github.io/session-workspace/setup-link.html). Allow `s3:GetObject` on that object for the members' permission sets. The browser policy and the AWS config file work with the default bucket only.

## 2. Write organization.json

Upload the file to the top level of the bucket under exactly this name. A small example with one recommended and one fixed setting:

```json
{
    "version": 1,
    "settings": {
        "sameAccountEntry": {
            "strength": "recommended",
            "value": "ask"
        },
        "providerCacheMaxAgeMinutes": {
            "strength": "fixed",
            "value": 30
        }
    }
}
```

Applying the organization settings also connects the organization's Providers in the same click. In a Provider's `awsDeployment`, `method` can be left out; it then defaults to `portal-session`. Write `"method": "oidc"` only for a Provider that uses OIDC. This is one element of `providers` in `organization.json`:

```json
{
    "id": "org-data",
    "strength": "fixed",
    "kind": "s3",
    "name": "Organization",
    "sources": ["s3"],
    "region": "ap-northeast-1",
    "bucket": "session-workspace-210987654321-ap-northeast-1-an",
    "key": "profiles.ini",
    "awsDeployment": {
        "kind": "identity-center",
        "startUrl": "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        "oidcRegion": "ap-northeast-1"
    },
    "fetchIdentity": null
}
```

Providers, tag rules and a script go in the same file; the [Providers](https://yacchi.github.io/session-workspace/providers.html) and [Shaping the list](https://yacchi.github.io/session-workspace/customize.html) pages describe them. Do not write a `policy` key: it is reserved, and an extension that does not know a key inside it asks the member to update.

## 3. Give members the entry

Pick any of these. They all lead to the same place.

### Setup link

Send the link from the [Make a setup link](https://yacchi.github.io/session-workspace/setup-link.html) page. Members open it and approve it. Anyone who cannot open the link can paste it in the extension under **Options → Organization**. The same link works for everyone.

### AWS config file

Add a section like this to `~/.aws/config`. It must not have `sws_s3_url`, `sws_s3_region` or `sws_s3_profile`. After the member connects to that IAM Identity Center provider, a button to apply the organization settings appears.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Chrome managed policy

Managed policy cannot be removed by the member. The extension reads the policy key `organizationLocation` (an object with the same four values as the setup link). It also accepts `organizationDocument`, the document itself as JSON text. In the extension's policy, the extension ID is `ebjgfmbkkbcpofhpjhhonahibpplednf`.

#### Google Admin console

Open **Devices → Chrome → Apps & extensions**, select the extension, and paste this into **Policy for extensions**:

```json
{
    "organizationLocation": {
        "Value": {
            "sso_start_url": "https://d-1234567890.awsapps.com/start",
            "sso_region": "ap-northeast-1",
            "sso_account_id": "210987654321",
            "sso_role_name": "SessionWorkspaceReader"
        }
    }
}
```

#### Windows and Intune

Write the values under the extension's `3rdparty` policy path. A `.reg` file, a Group Policy preference or an Intune PowerShell script can all do it:

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

Deploy a configuration profile through your MDM. The payload type is the extension's managed preferences domain:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>PayloadType</key>
    <string>Configuration</string>
    <key>PayloadVersion</key>
    <integer>1</integer>
    <key>PayloadIdentifier</key>
    <string>com.example.session-workspace</string>
    <key>PayloadUUID</key>
    <string>00000000-0000-0000-0000-000000000001</string>
    <key>PayloadDisplayName</key>
    <string>Session Workspace for AWS</string>
    <key>PayloadContent</key>
    <array>
        <dict>
            <key>PayloadType</key>
            <string>com.google.Chrome.extensions.ebjgfmbkkbcpofhpjhhonahibpplednf</string>
            <key>PayloadVersion</key>
            <integer>1</integer>
            <key>PayloadIdentifier</key>
            <string>com.example.session-workspace.chrome</string>
            <key>PayloadUUID</key>
            <string>00000000-0000-0000-0000-000000000002</string>
            <key>organizationLocation</key>
            <dict>
                <key>sso_start_url</key>
                <string>https://d-1234567890.awsapps.com/start</string>
                <key>sso_region</key>
                <string>ap-northeast-1</string>
                <key>sso_account_id</key>
                <string>210987654321</string>
                <key>sso_role_name</key>
                <string>SessionWorkspaceReader</string>
            </dict>
        </dict>
    </array>
</dict>
</plist>
```

Replace the identifiers and UUIDs with your own.

## What members see {#member-view}

However the entry arrives, the member signs in with IAM Identity Center and the extension reads the document. The first time, it lists the values and the member applies them with one confirmation. **Fixed** values then cannot be changed; **Recommended** ones can. With the entry in a managed policy, members enter nothing and cannot remove it. If the member's permission set does not match the patterns, or no document is found, the Organization section of the settings page says so.

The account ID, start URL and permission set above are placeholders.

### Working with the editor page {#editor-screens}

The [Make organization settings](https://yacchi.github.io/session-workspace/organization.html) page can ask version 0.7.0 or later of the extension for two things. Both open a page of the extension, and neither changes your settings.

- **Hand over your settings.** Shows everything that would go to the page first, and hands it over only when you press the button. Your script, the config file you wrote, your list of roles and your sign-in are never included. The page uses what it receives only in your browser, and does not send or save it.
- **Preview of the draft.** Shows how the colors and listing of your own roles would change with the draft. Your list of roles is not given to the page.
