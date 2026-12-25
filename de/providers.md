# Provider

Ein Provider ist eine Quelle für Profile. Fügen Sie einen auf der Einstellungsseite unter **Provider** hinzu. Jeder aktivierte Provider wird mit der manuellen Konfiguration kombiniert und durchläuft das [Skript](https://yacchi.github.io/session-workspace/de/customize.html), woraus die wirksame Konfiguration entsteht.

| Art | Liest | Anmeldung |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/de/providers.html#identity-center) | Die Ihnen zugewiesenen Konten und Rollen, ein S3-Objekt oder beides | Übernimmt die Sitzung des AWS-Zugriffsportals, oder OIDC |
| [Nativer lokaler Dienst](https://yacchi.github.io/session-workspace/de/providers.html#native-local-service) | Einen Endpunkt auf 127.0.0.1 | Nein |
| [AWS-Projekte (Builder ID)](https://yacchi.github.io/session-workspace/de/providers.html#aws-projects-builder-id) | Die Projekte, bei denen dieser Browser angemeldet ist | Kein Token |

## Die Provider-Liste

Über der Liste stehen auf der Seite **Provider** die Schaltflächen **Alle aktualisieren** und **Provider hinzufügen**. Unter der Liste enthält **Provider-Einstellungen** zwei Einstellungen:

- **Geöffnete IAM Identity Center-Portale erkennen** (`detect_open_portals`): Ist ein noch nicht eingerichtetes IAM-Identity-Center-Portal in einem Tab geöffnet, bieten ein Badge am Symbol der Symbolleiste und eine Zeile im Popup an, es als Provider hinzuzufügen. **Hinzufügen** fragt nach dem Namen der sso-session und speichert und verbindet dann in einem Schritt. **Nicht hinzufügen** schließt das Angebot für dieses Portal.
- **Minuten bis zum erneuten Abruf der Liste** (`provider_cache_max_age_minutes`): siehe [Wann Provider erneut abgerufen werden](https://yacchi.github.io/session-workspace/de/settings.html#cache).

Die Provider-Liste

Was in ein S3-Objekt oder hinter einen lokalen Dienst gehört, steht unter [Was in S3 oder im lokalen Dienst liegen sollte](https://yacchi.github.io/session-workspace/de/providers.html#what-to-publish).

Die Erweiterung fragt Chrome nur dann nach einem Host, wenn Sie einen Provider speichern oder verbinden, der ihn benötigt. Die Hosts und wofür jeder verwendet wird, stehen in der [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).

## IAM Identity Center {#identity-center}

### Einrichtung

IAM Identity Center als Provider hinzufügen

Wählen Sie **IAM Identity Center** als **Typ** und füllen Sie dann aus:

- **Name**: der Name, der in der Liste angezeigt wird. Beim Umbenennen eines Providers bleiben Autorisierung und abgerufene Daten erhalten.
- **sso-session**: Auswahl aus den Abschnitten `[sso-session …]` der manuellen Konfiguration. Sie liefert die Start-URL (`sso_start_url`) und die Region (`sso_region`). Um sie zu ändern, ändern Sie die manuelle Konfiguration.
- **Verbindungsmethode**: **Portal-Sitzung** (Standard) oder **OIDC**. Siehe unten.
- **Datenquellen**: **Identity Center API (Konten und Rollen)**, **S3-Objekt** oder beides. Bei beidem erhält das Skript von diesem Provider zwei Quellen.
- **S3-URI (s3://bucket/key)**: nur bei **S3-Objekt**. `s3://<bucket>/<key>` oder `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Bucket-Region**: nur bei **S3-Objekt**. Wenn Sie mit der falschen Region speichern, teilt die Erweiterung mit, wo der Bucket liegt, und speichert nicht.
- **Konto-ID** und **Berechtigungssatz**: nur mit **S3-Objekt**. Konto und Berechtigungssatz der Rolle, die das Objekt liest. Der Berechtigungssatz kann ein Muster sein (siehe [Muster für Berechtigungssätze](https://yacchi.github.io/session-workspace/de/providers.html#permission-set-patterns)).

In den Details des Providers ist die Start-URL ein Link zum AWS-Zugriffsportal.

### S3-URL {#s3-url}

Geben Sie die **S3-URL** als `s3://<bucket>/<key>` oder `https://<bucket>.s3.<region>.amazonaws.com/<key>` an. Beim Speichern fragt Chrome nur nach dem Zugriff auf den Host dieses Buckets. Die Region ist standardmäßig `sso_region` der sso-session; enthält die URL eine Region, wird diese verwendet.

Der Schlüssel kann Variablen enthalten, die durch Werte des angemeldeten Benutzers ersetzt werden. Das geschieht bei jedem Abruf.

| Variable | Wird ersetzt durch |
| --- | --- |
| `{sso_user_name}` | Der IAM-Identity-Center-Benutzername |
| `{sso_email}` | Die E-Mail-Adresse des Benutzers |
| `{sso_attr:<key>}` | Der Wert eines Attributs des Benutzers in IAM Identity Center |

Beispiel: `users/{sso_user_name}/roles.ini`. Andere Variablen gibt es nicht. Ist ein Wert leer oder enthält er `/`, `{`, `}`, `*` oder `?`, wird das Objekt nicht abgerufen.

### Muster für Berechtigungssätze {#permission-set-patterns}

Das S3-Objekt wird mit der Rolle eines Berechtigungssatzes im angegebenen Konto gelesen (`sws_s3_account_id` und `sws_s3_role_name` in der sso-session). Der Berechtigungssatz wird als Muster geschrieben.

- `*` steht für beliebige Zeichen.
- Mehrere Muster werden durch Kommas getrennt; es sind bis zu 8 erlaubt.
- Die Muster werden von links nach rechts geprüft. Verwendet wird das erste Muster, das genau auf einen Ihnen zugewiesenen Berechtigungssatz passt. Ein Muster ohne Treffer wird übersprungen.
- Passt ein Muster auf mehrere Berechtigungssätze, ist es mehrdeutig, und das S3-Objekt wird nicht abgerufen. Grenzen Sie das Muster ein.
- Passt kein Muster, wird ebenfalls nichts abgerufen. Die Seite listet die Ihnen zugewiesenen Berechtigungssätze auf.

### Eigene S3-URL für jeden Berechtigungssatz {#s3-url-per-permission-set}

Sollen der persönliche Berechtigungssatz und der einer Gruppe verschiedene Objekte lesen, schalten Sie im Provider-Editor **Eigene S3-URL für jeden Berechtigungssatz** ein und füllen Sie eine Zeile pro Berechtigungssatz aus. In der Konfigurationsdatei stehen die URLs in `sws_s3_url`, durch Kommas getrennt und in derselben Reihenfolge wie die Muster in `sws_s3_role_name`.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- Gelesen wird nur die URL, die zum verwendeten Muster gehört. Ist sie nicht lesbar, schlägt der Abruf fehl; andere URLs werden nicht versucht.
- Geben Sie entweder eine URL an oder so viele, wie es Muster gibt. Alle URLs müssen denselben Bucket und dieselbe Region verwenden.
- Damit wird nur ausgewählt, was gelesen wird; der Zugriff wird nicht eingeschränkt. Wer ein Objekt lesen darf, legen Sie mit den Richtlinien der Berechtigungssätze oder der Bucket-Richtlinie fest.
- Aktualisieren Sie die Erweiterung in allen Browsern auf 0.4.1 oder neuer, bevor Sie mehrere URLs verwenden. Ältere Versionen lesen einen solchen Provider nicht und lehnen eine `organization.json`, die ihn enthält, vollständig ab.

### Schlüssel in der Konfigurationsdatei {#ini-keys}

In einem Abschnitt `[sso-session …]` der manuellen Konfiguration beschreiben diese Schlüssel den Provider. Ein eingefügter Abschnitt mit mindestens einem davon erscheint in der Liste der **Provider** und wartet auf die Verbindung.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| Schlüssel | Bedeutung |
| --- | --- |
| `sws_sources` | Was gelesen wird: `identity-center`, `s3` oder beides, durch ein Komma getrennt. Ohne Angabe wird beides gelesen, wenn es eine S3-URL gibt, sonst nur `identity-center` |
| `sws_s3_url` | Die S3-URL oder eine pro Muster für Berechtigungssätze |
| `sws_s3_region` | Die Region des Buckets. Nur nötig, wenn sie von `sso_region` abweicht und nicht in der URL steht |
| `sws_s3_account_id` | Das Konto der Rolle, die das Objekt liest |
| `sws_s3_role_name` | Die Muster für Berechtigungssätze, durch Kommas getrennt |
| `sws_tags` | Tags für alle Profile dieses Providers |

### Portal-Sitzung (Standard) {#portal-session}

Die Erweiterung nutzt die bestehende Sitzung des AWS-Zugriffsportals im Browser, ohne einen OIDC-Client zu registrieren oder Token oder Anmeldeinformationen zu speichern. Rollen-Anmeldeinformationen werden bei jeder Verwendung neu abgerufen.

- Die Start-URL muss die app.aws-Form haben: `https://ssoins-….portal.<region>.app.aws`. Sie finden sie in `sso_start_url` in `~/.aws/config` oder in der IAM-Identity-Center-Console. Bei einer Start-URL mit `awsapps.com` verwenden Sie OIDC.
- **Connect** fragt einmalig nach der Berechtigung für den Portal-Host.
- Wenn eine Aktion, die Sie starten (Connect, ein Klick auf eine Rolle oder **Fetch**), keine Portal-Sitzung findet, öffnet sich das AWS-Zugriffsportal in einem kleinen Fenster. Sobald Sie sich anmelden, schließt sich das Fenster automatisch und der Vorgang wird fortgesetzt.
- Aktualisierungen per Timer öffnen dieses Fenster nie.
- Die Einstellungsseite zeigt, wie lange die Portal-Sitzung noch gültig ist. Das Popup zeigt es ebenfalls, wenn die Sitzung bald abläuft.
- Wenn die API des Portals nicht mehr wie erwartet antwortet, bietet die Einstellungsseite einen vorübergehenden Wechsel zu OIDC an. Ein Wechsel in beide Richtungen liegt immer bei Ihnen.

Bei einem externen SAML-Identitätsanbieter sendet das app.aws-Portal dem IdP die ACS-URL `https://<region>.sso.signin.aws/platform/saml/acs/…`. Wenn die SAML-Anwendung des IdP nur `https://<region>.signin.aws.amazon.com/platform/saml/acs/…` kennt, weist AWS die Anmeldung ab, nachdem der IdP Sie authentifiziert hat. Tragen Sie die ACS-URL im IdP ein oder verwenden Sie eine Start-URL mit `awsapps.com` zusammen mit OIDC.

### OIDC {#oidc}

1. Klicken Sie auf der Einstellungsseite auf **Connect**. Beim ersten Mal fragt Chrome nach den Hosts für S3 und IAM Identity Center sowie nach `http://127.0.0.1/*`, das die Weiterleitung nach der Anmeldung auffängt. Bestätigen Sie die Anfrage.
2. Die AWS-Anmeldung öffnet sich in einem kleinen Fenster. Melden Sie sich an und erlauben Sie den Zugriff, oder schließen Sie das Fenster, um abzubrechen.
3. Die Einstellungsseite meldet das Ergebnis. Klicken Sie auf **Fetch**.

Die Erweiterung behält nur die Client-Registrierung und ein Zugriffstoken mit etwa einer Stunde Lebensdauer, beides im Sitzungsspeicher, und bewahrt nie ein Refresh-Token auf. Sobald das Token abgelaufen ist, öffnet die nächste von Ihnen gestartete Aktion das Genehmigungsfenster. Ist Ihre Anmeldung bei IAM Identity Center oder beim IdP noch aktiv, schließt sich das Fenster automatisch und die Aktion wird fortgesetzt. Aktualisierungen per Timer öffnen dieses Fenster nie.

### Fehlerbehebung

Der Abschnitt **Diagnosen** auf der Einstellungsseite zeigt für jede Anfrage Endpunkt, Status und Dauer sowie den Grund, warum eine abgerufene Konfiguration abgelehnt wurde. Um die Kette außerhalb der Erweiterung zu testen, verwenden Sie `scripts/probe-identity-center.ts` im [Quellcode](https://github.com/yacchi/session-workspace).

## Nativer lokaler Dienst

Nativen lokalen Dienst als Provider hinzufügen

Verwenden Sie dies, wenn Ihre eigenen Werkzeuge (zum Beispiel `aws sso login` und ein kleiner lokaler Dienst) die Konfiguration verwalten.

1. Wählen Sie unter **Provider** die Option **Nativer lokaler Dienst** und geben Sie die URL ein.
2. Klicken Sie auf **Speichern und verbinden**, dann auf **Connect** (Chrome fragt nach `http://127.0.0.1/*`) und danach auf **Fetch**.

Der Endpunkt muss Folgendes erfüllen:

- genau `http://127.0.0.1:<port>/<path>`, nur `GET`, keine Weiterleitungen
- `200` mit der Konfiguration oder `304`, wenn sich nichts geändert hat
- UTF-8, mit einem Content-Type von `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` oder `application/json`
- optional mit einem Revisions-Header `x-arw-revision: <token>`

Er kann eine fertige INI zurückgeben oder beliebige Daten, die Ihr Skript in Profile umwandelt.

## Was in S3 oder im lokalen Dienst liegen sollte {#what-to-publish}

### Dieselbe INI wie `~/.aws/config`

Am einfachsten veröffentlichen Sie eine INI im Format der gemeinsamen AWS-Konfigurationsdatei (`~/.aws/config`), das Sie auch in die manuelle Konfiguration einfügen können. Ein Skript ist dafür nicht nötig.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

Ein Profil kann ein `source_profile` nennen, das in einer anderen Quelle definiert ist, etwa in der manuellen Konfiguration: Alle Quellen durchlaufen das Skript gemeinsam.

- UTF-8, bis zu 4 MiB.
- S3 akzeptiert als Content-Type des Objekts `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` oder `application/octet-stream` / `binary/octet-stream` (was S3 setzt, wenn Sie ohne Typ hochladen). Zum Beispiel: `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- Ein lokaler Dienst muss mit `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` oder `application/json` antworten. `application/octet-stream` wird dort nicht akzeptiert.

### Jedes andere Format, das Ihr Skript liest

Alles, was die Erweiterung nicht als INI lesen kann, wird an Ihr [Skript](https://yacchi.github.io/session-workspace/de/customize.html#the-script) übergeben: Deklarieren Sie `parseSource(source)` und geben Sie die Profile zurück. `source.text` enthält den Inhalt, `source.kind` und `source.identity` geben die Herkunft an (`s3` mit Bucket und Key oder `loopback` mit dem Endpunkt).

Für JSON wie dieses:

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

fügen Sie dem Skript Folgendes hinzu:

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

Geben Sie für alles, was Ihre Funktion nicht behandelt, `null` zurück. Klicken Sie auf **Ohne Speichern testen**, um das Ergebnis vor dem Speichern zu prüfen.

### Ein minimaler lokaler Dienst

Jedes Programm, das die Datei per HTTP auf 127.0.0.1 ausliefert, funktioniert. Zum Beispiel mit Python:

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

Verwenden Sie dann `http://127.0.0.1:8080/config.txt` als URL. Nennen Sie die Datei `.txt`: Python liefert `.txt` als `text/plain` aus, `.ini` dagegen als `application/octet-stream`, den ein lokaler Dienst nicht akzeptiert.

## AWS-Projekte (Builder ID)

AWS-Projekte als Provider hinzufügen

Macht aus den Projekten Ihrer Builder-ID-Anmeldung Profile, ohne dass Sie eine INI schreiben müssen.

1. Wählen Sie unter **Provider** die Option **AWS-Projekte (Builder ID)**.
2. Klicken Sie auf **Speichern und verbinden**. Die Projekte werden sofort einmal abgerufen.

- Dieser Provider hält kein Token. Er liest `https://signin.aws.amazon.com/sessions/v1/connected-accounts` mit der AWS-Anmeldung des Browsers.
- Jedes Projekt wird zu einem Profil mit `aws_account_id`, `role_name`, `aws_account_name` und `sws_source = projects`. Andere Profile können über `source_profile` auf eines davon verweisen.
- Wenn Sie nicht angemeldet sind, zeigt der Provider einen **Anmelden**-Link zu `https://settings.aws.com/projects`, und die Statuszeile des Popups weist darauf hin, dass Sie abgemeldet sind. Die zuletzt abgerufenen Projekte bleiben bis zum nächsten erfolgreichen Abruf erhalten.
