# Pour les administrateurs : paramètres de l'organisation

Cette page a été traduite automatiquement. La version anglaise fait foi.

Une organisation peut donner à tous ses membres la même configuration de départ : paramètres, règles d'étiquettes, fournisseurs et un script, certains éléments étant verrouillés pour que les membres ne puissent pas les modifier. La configuration est un seul fichier JSON, `organization.json`, dans un bucket S3 d'un compte AWS. Il suffit d'indiquer aux membres où le trouver.

## Fonctionnement

1. **Entrée.** Quatre valeurs indiquent à l'extension où chercher : l'URL de démarrage d'IAM Identity Center, sa région, le compte propriétaire du bucket et les noms des ensembles d'autorisations utilisés par les membres (séparés par des virgules ; `*` correspond à n'importe quels caractères ; 8 au maximum). Vous les distribuez sous forme de [lien de configuration](https://yacchi.github.io/session-workspace/fr/setup-link.html), de stratégie gérée Chrome ou de lignes dans le fichier de configuration AWS.
2. **Bucket.** L'extension lit `organization.json` dans le bucket `session-workspace-<id du compte>-<région>-an` de ce compte. Elle se connecte avec l'ensemble d'autorisations du membre via IAM Identity Center et vérifie que le compte est bien propriétaire du bucket.
3. **Document.** `organization.json` contient des paramètres, des règles d'étiquettes, des fournisseurs et un script. Chaque paramètre est soit `recommended` (les membres peuvent le modifier), soit `fixed` (ils ne le peuvent pas). Le script fait exception : il ne s'exécute pas tant que chaque membre ne l'a pas adopté dans l'éditeur de script.
4. **Une confirmation.** Avant d'appliquer pour la première fois un document lu dans un bucket, le membre confirme une fois. Un document fourni par la stratégie gérée Chrome n'exige aucune confirmation.

## Générer les valeurs

La page [Créer un lien de configuration](https://yacchi.github.io/session-workspace/fr/setup-link.html) prend les quatre valeurs et produit le lien de configuration, le JSON de la stratégie gérée, les lignes du fichier de configuration et un squelette de `organization.json`. Tout est calculé dans votre navigateur.

## 1. Créer le bucket

Créez le bucket dans l'espace de noms régional du compte, afin que le nom soit réservé à votre compte. Dans `us-east-1`, omettez `--create-bucket-configuration`. Laissez le blocage de l'accès public activé.

```bash
aws s3api create-bucket \
    --bucket session-workspace-210987654321-ap-northeast-1-an \
    --bucket-namespace account-regional \
    --region ap-northeast-1 \
    --create-bucket-configuration LocationConstraint=ap-northeast-1

aws s3 cp organization.json s3://session-workspace-210987654321-ap-northeast-1-an/organization.json
```

Les membres accèdent au fichier par un ensemble d'autorisations. Donnez à cet ensemble (ou à sa stratégie en ligne) un accès en lecture au document, et rien d'autre :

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

Pour utiliser un bucket existant, indiquez l'URL S3 du fichier de réglages lors de la création du [lien de configuration](https://yacchi.github.io/session-workspace/fr/setup-link.html). Autorisez `s3:GetObject` sur cet objet pour les ensembles d'autorisations des membres. La stratégie du navigateur et le fichier de configuration AWS ne fonctionnent qu'avec le bucket par défaut.

## 2. Écrire organization.json

Téléversez le fichier à la racine du bucket, exactement sous ce nom. Un petit exemple avec un paramètre recommandé et un paramètre fixe :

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

Appliquer les paramètres de l'organisation connecte aussi les Providers de l'organisation, en une seule étape. Dans `awsDeployment` d'un Provider, `method` peut être omis ; la valeur par défaut est alors `portal-session`. N'écrivez `"method": "oidc"` que pour un Provider qui utilise OIDC. Voici un élément de `providers` dans `organization.json` :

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

Les fournisseurs, les règles d'étiquettes et un script se placent dans le même fichier ; les pages [Fournisseurs](https://yacchi.github.io/session-workspace/fr/providers.html) et [Façonner la liste](https://yacchi.github.io/session-workspace/fr/customize.html) les décrivent. N'écrivez pas de clé `policy` : elle est réservée, et si l'extension ne connaît pas une clé qu'elle contient, elle demande au membre de mettre à jour.

## 3. Donner l'entrée aux membres

Choisissez l'une de ces options. Toutes mènent au même endroit.

### Lien de configuration

Envoyez le lien de la page [Créer un lien de configuration](https://yacchi.github.io/session-workspace/fr/setup-link.html). Les membres l'ouvrent et donnent leur accord. Ceux qui ne peuvent pas l'ouvrir le collent dans l'extension, sous **Options → Organisation**. Le même lien convient à tous.

### Fichier de configuration AWS

Ajoutez une section comme celle-ci à `~/.aws/config`. Elle ne doit contenir ni `sws_s3_url`, ni `sws_s3_region`, ni `sws_s3_profile`. Une fois le fournisseur IAM Identity Center connecté, un bouton pour appliquer les paramètres de l'organisation apparaît.

```ini
[sso-session org]
sso_start_url = https://d-1234567890.awsapps.com/start
sso_region = ap-northeast-1
sws_s3_account_id = 210987654321
sws_s3_role_name = SessionWorkspaceReader
```

### Stratégie gérée Chrome

Le membre ne peut pas retirer une stratégie gérée. L'extension lit la clé de stratégie `organizationLocation` (un objet avec les mêmes quatre valeurs que le lien de configuration). Elle accepte aussi `organizationDocument`, le document lui-même sous forme de texte JSON. L'ID de l'extension est `ebjgfmbkkbcpofhpjhhonahibpplednf`.

#### Console d'administration Google

Ouvrez **Appareils → Chrome → Applications et extensions**, sélectionnez l'extension et collez ceci dans **Règle pour les extensions** :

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

#### Windows et Intune

Écrivez les valeurs sous le chemin de stratégie `3rdparty` de l'extension. Un fichier `.reg`, une préférence de stratégie de groupe ou un script PowerShell Intune conviennent :

```text
Windows Registry Editor Version 5.00

[HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Google\Chrome\3rdparty\extensions\ebjgfmbkkbcpofhpjhhonahibpplednf\policy\organizationLocation]
"sso_start_url"="https://d-1234567890.awsapps.com/start"
"sso_region"="ap-northeast-1"
"sso_account_id"="210987654321"
"sso_role_name"="SessionWorkspaceReader"
```

#### macOS

Déployez un profil de configuration via votre MDM. Le type de payload est le domaine des préférences gérées de l'extension :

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

Remplacez les identifiants et les UUID par les vôtres.

## Ce que voient les membres {#member-view}

Quelle que soit la façon dont l'entrée arrive, le membre se connecte avec IAM Identity Center et l'extension lit le document. La première fois, elle liste les valeurs et le membre les applique en confirmant une fois. Les valeurs **Fixed** ne peuvent ensuite plus être modifiées ; les valeurs **Recommended** le peuvent. Quand l'entrée est dans une stratégie gérée, les membres ne saisissent rien et ne peuvent pas la retirer. Si leur ensemble d'autorisations ne correspond pas aux motifs, ou si aucun document n'est trouvé, la section Organisation de la page des paramètres l'indique.

L'ID de compte, l'URL de démarrage et l'ensemble d'autorisations ci-dessus sont des valeurs d'exemple.

### Échanges avec la page d'édition {#editor-screens}

La page [Créer les paramètres de l'organisation](https://yacchi.github.io/session-workspace/fr/organization.html) peut demander deux choses à l'extension, à partir de la version 0.7.0. Dans les deux cas, une page de l'extension s'ouvre et vos paramètres ne changent pas.

- **Transmettre vos paramètres.** Affiche d'abord tout ce qui serait transmis à la page, et ne le transmet que lorsque vous cliquez sur le bouton. Le script, le fichier de configuration que vous avez écrit, la liste de vos rôles et vos informations de connexion ne sont jamais inclus. La page utilise ce qu'elle reçoit uniquement dans votre navigateur, sans l'envoyer ni l'enregistrer.
- **Aperçu du brouillon.** Montre comment les couleurs et l'affichage de vos propres rôles changeraient avec le brouillon. La liste de vos rôles n'est pas transmise à la page.
