# Für Administratoren: Organisationseinstellungen

Diese Seite wurde maschinell übersetzt. Maßgeblich ist die englische Fassung.

Eine Organisation kann allen Mitgliedern dieselbe Startkonfiguration geben: Einstellungen, Tag-Regeln, Provider und ein Skript. Einiges lässt sich festschreiben, sodass Mitglieder es nicht ändern können. Die Konfiguration ist eine JSON-Datei, `organization.json`, in einem S3-Bucket eines AWS-Kontos. Mitglieder müssen nur wissen, wo sie liegt.

## So funktioniert es

1. **Eintrag.** Vier Werte sagen der Erweiterung, wo sie suchen soll: die Start-URL von IAM Identity Center, deren Region, das Konto, dem der Bucket gehört, und die Namen der Berechtigungssätze der Mitglieder (durch Kommas getrennt; `*` steht für beliebige Zeichen; bis zu 8). Sie verteilen sie als [Einrichtungslink](https://yacchi.github.io/session-workspace/de/setup-link.html), als verwaltete Chrome-Richtlinie oder als Zeilen in der AWS-Konfigurationsdatei.
2. **Bucket.** Die Erweiterung liest `organization.json` aus dem Bucket `session-workspace-<Konto-ID>-<Region>-an` in diesem Konto. Sie meldet sich mit dem eigenen Berechtigungssatz des Mitglieds über IAM Identity Center an und prüft, dass das Konto den Bucket besitzt.
3. **Dokument.** `organization.json` enthält Einstellungen, Tag-Regeln, Provider und ein Skript. Jede Einstellung ist entweder `recommended` (Mitglieder dürfen sie ändern) oder `fixed` (Mitglieder dürfen sie nicht ändern). Das Skript ist die Ausnahme: Es wird erst ausgeführt, wenn das jeweilige Mitglied es im Skripteditor übernimmt.
4. **Eine Bestätigung.** Bevor ein aus einem Bucket gelesenes Dokument zum ersten Mal angewendet wird, bestätigt das Mitglied einmal. Ein Dokument, das über die verwaltete Chrome-Richtlinie kommt, braucht keine Bestätigung.

## Werte erzeugen

Die Seite [Einrichtungslink erstellen](https://yacchi.github.io/session-workspace/de/setup-link.html) nimmt die vier Werte und erzeugt den Einrichtungslink, das JSON der verwalteten Richtlinie, die Zeilen für die Konfigurationsdatei und ein Gerüst für `organization.json`. Alles wird in Ihrem Browser berechnet.

## 1. Den Bucket erstellen

Erstellen Sie den Bucket im kontoregionalen Namensraum, damit der Name für Ihr Konto reserviert ist. In `us-east-1` lassen Sie `--create-bucket-configuration` weg. Lassen Sie „Block Public Access“ eingeschaltet.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

Mitglieder erreichen die Datei über einen Berechtigungssatz. Geben Sie dem Berechtigungssatz (oder seiner Inline-Richtlinie) Lesezugriff auf das Dokument und sonst nichts:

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

Um einen vorhandenen Bucket zu verwenden, geben Sie beim Erstellen des [Einrichtungslinks](https://yacchi.github.io/session-workspace/de/setup-link.html) die S3-URL der Einstellungsdatei an. Erlauben Sie den Berechtigungssätzen der Mitglieder `s3:GetObject` für dieses Objekt. Die Browser-Richtlinie und die AWS-Konfigurationsdatei funktionieren nur mit dem Standard-Bucket.

## 2. organization.json schreiben

Laden Sie die Datei mit genau diesem Namen auf der obersten Ebene des Buckets hoch. Ein kleines Beispiel mit je einer empfohlenen und einer festen Einstellung:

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

Wenn Sie die Organisationseinstellungen anwenden, werden die Provider der Organisation im selben Schritt verbunden. In `awsDeployment` eines Providers kann `method` fehlen; dann gilt `portal-session`. `"method": "oidc"` schreiben Sie nur für einen Provider, der OIDC verwendet. Dies ist ein Element von `providers` in `organization.json`:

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

Provider, Tag-Regeln und ein Skript stehen in derselben Datei; die Seiten [Provider](https://yacchi.github.io/session-workspace/de/providers.html) und [Die Liste anpassen](https://yacchi.github.io/session-workspace/de/customize.html) beschreiben sie. Schreiben Sie keinen Schlüssel `policy`: Er ist reserviert, und kennt die Erweiterung einen Schlüssel darin nicht, bittet sie das Mitglied um ein Update.

## 3. Mitgliedern den Eintrag geben

Wählen Sie eine der Möglichkeiten. Alle führen an denselben Ort.

### Einrichtungslink

Senden Sie den Link von der Seite [Einrichtungslink erstellen](https://yacchi.github.io/session-workspace/de/setup-link.html). Mitglieder öffnen ihn und stimmen zu. Wer den Link nicht öffnen kann, fügt ihn in der Erweiterung unter **Optionen → Organisation** ein. Derselbe Link gilt für alle.

### AWS-Konfigurationsdatei

Fügen Sie `~/.aws/config` einen Abschnitt wie diesen hinzu. `sws_s3_url`, `sws_s3_region` und `sws_s3_profile` dürfen nicht vorkommen. Sobald das Mitglied den IAM-Identity-Center-Provider verbindet, erscheint eine Schaltfläche zum Anwenden der Organisationseinstellungen.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Verwaltete Chrome-Richtlinie

Eine verwaltete Richtlinie können Mitglieder nicht entfernen. Die Erweiterung liest den Richtlinienschlüssel `organizationLocation` (ein Objekt mit denselben vier Werten wie der Einrichtungslink). Außerdem akzeptiert sie `organizationDocument`, das Dokument selbst als JSON-Text. Die Erweiterungs-ID lautet `ebjgfmbkkbcpofhpjhhonahibpplednf`.

#### Google Admin-Konsole

Öffnen Sie **Geräte → Chrome → Apps und Erweiterungen**, wählen Sie die Erweiterung und fügen Sie dies unter **Richtlinie für Erweiterungen** ein:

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

#### Windows und Intune

Schreiben Sie die Werte unter den `3rdparty`-Richtlinienpfad der Erweiterung. Das geht mit einer `.reg`-Datei, einer Gruppenrichtlinieneinstellung oder einem PowerShell-Skript in Intune:

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

Verteilen Sie ein Konfigurationsprofil über Ihr MDM. Der Payload-Typ ist die Domain der verwalteten Einstellungen der Erweiterung:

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

Ersetzen Sie die Bezeichner und UUIDs durch Ihre eigenen.

## Was Mitglieder sehen {#member-view}

Gleich, wie der Eintrag ankommt: Das Mitglied meldet sich mit IAM Identity Center an, und die Erweiterung liest das Dokument. Beim ersten Mal listet sie die Werte auf, und das Mitglied wendet sie mit einer Bestätigung an. **Fixed**-Werte lassen sich danach nicht mehr ändern, **Recommended**-Werte schon. Steht der Eintrag in einer verwalteten Richtlinie, geben Mitglieder nichts ein und können ihn nicht entfernen. Passt der Berechtigungssatz nicht zu den Mustern oder wird kein Dokument gefunden, sagt das der Bereich „Organisation“ der Einstellungsseite.

Konto-ID, Start-URL und Berechtigungssatz oben sind Platzhalter.

### Zusammenspiel mit der Bearbeitungsseite {#editor-screens}

Die Seite [Organisationseinstellungen erstellen](https://yacchi.github.io/session-workspace/de/organization.html) kann die Erweiterung ab Version 0.7.0 um zwei Dinge bitten. In beiden Fällen öffnet sich eine Seite der Erweiterung, und Ihre Einstellungen ändern sich nicht.

- **Einstellungen übergeben.** Zeigt zuerst alles an, was an die Seite gehen würde, und übergibt es erst, wenn Sie auf die Schaltfläche klicken. Skript, selbst geschriebene Konfigurationsdatei, Rollenliste und Anmeldedaten sind nie enthalten. Die Seite verwendet die Daten nur in Ihrem Browser und sendet oder speichert sie nicht.
- **Vorschau des Entwurfs.** Zeigt, wie sich Farben und Anzeige Ihrer eigenen Rollen mit dem Entwurf ändern würden. Ihre Rollenliste wird nicht an die Seite übergeben.
