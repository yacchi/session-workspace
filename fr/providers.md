# Providers

Un provider est une source de profils. Ajoutez-en un sous **Providers** dans la page des paramètres. Chaque provider activé est combiné à la configuration manuelle, puis passé dans le [script](https://yacchi.github.io/session-workspace/fr/customize.html) pour produire la configuration effective.

| Type | Lit | Connexion |
| --- | --- | --- |
| [IAM Identity Center](https://yacchi.github.io/session-workspace/fr/providers.html#identity-center) | Les comptes et rôles qui vous sont attribués, un objet S3, ou les deux | Emprunte la session du portail d'accès, ou OIDC |
| [Service local natif](https://yacchi.github.io/session-workspace/fr/providers.html#native-local-service) | Un point de terminaison sur 127.0.0.1 | Non |
| [Projets AWS (Builder ID)](https://yacchi.github.io/session-workspace/fr/providers.html#aws-projects-builder-id) | Les projets auxquels ce navigateur est connecté | Aucun jeton |

## La liste des Providers

Au-dessus de la liste, la page **Providers** propose **Tout actualiser** et **Ajouter un Provider**. Sous la liste, **Paramètres des Providers** contient deux réglages :

- **Détecter les portails IAM Identity Center ouverts** (`detect_open_portals`) : lorsqu'un portail IAM Identity Center non encore configuré est ouvert dans un onglet, un badge sur l'icône de la barre d'outils et une ligne dans le popup proposent de l'ajouter comme Provider. **Ajouter** demande le nom de la sso-session, puis enregistre et connecte en une seule étape. **Ne pas ajouter** ferme la proposition pour ce portail.
- **Minutes avant de récupérer à nouveau la liste** (`provider_cache_max_age_minutes`) : voir [Quand les Providers sont récupérés à nouveau](https://yacchi.github.io/session-workspace/fr/settings.html#cache).

La liste des Providers

Pour savoir quoi mettre dans un objet S3 ou derrière un service local, voir [Que mettre dans S3 ou le service local](https://yacchi.github.io/session-workspace/fr/providers.html#what-to-publish).

L'extension ne demande un hôte à Chrome que lorsque vous enregistrez ou connectez un provider qui en a besoin. Les hôtes et leur usage sont listés dans le [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).

## IAM Identity Center {#identity-center}

### Configuration

Ajout d'un provider IAM Identity Center

Choisissez **IAM Identity Center** comme **Type**, puis remplissez :

- **Nom** : le nom affiché dans la liste. Renommer un provider garde son autorisation et ses données récupérées.
- **sso-session** : à choisir parmi les sections `[sso-session …]` de la configuration manuelle. Elle fournit l'URL de démarrage (`sso_start_url`) et la région (`sso_region`). Pour les changer, modifiez la configuration manuelle.
- **Méthode de connexion** : **Session du portail (par défaut)** ou **OIDC**. Voir ci-dessous.
- **Sources de données** : **API Identity Center (comptes et rôles)**, **Objet S3**, ou les deux. Avec les deux, le script reçoit deux sources de ce provider.
- **URI S3 (s3://bucket/key)** : avec **Objet S3** uniquement. `s3://<bucket>/<key>` ou `https://<bucket>.s3.<region>.amazonaws.com/<key>`.
- **Région du compartiment** : avec **Objet S3** uniquement. Si vous enregistrez avec une mauvaise région, l'extension vous indique où se trouve le compartiment et n'enregistre rien.
- **ID de compte** et **Ensemble d'autorisations** : uniquement avec **Objet S3**. Le compte et l'ensemble d'autorisations du rôle qui lit l'objet. L'ensemble d'autorisations peut être un motif (voir [Motifs d'ensembles d'autorisations](https://yacchi.github.io/session-workspace/fr/providers.html#permission-set-patterns)).

Dans les détails du provider, l'URL de démarrage est un lien vers le portail d'accès AWS.

### URL S3 {#s3-url}

Saisissez l'**URL S3** sous la forme `s3://<bucket>/<clé>` ou `https://<bucket>.s3.<région>.amazonaws.com/<clé>`. À l'enregistrement, Chrome ne demande que l'accès à l'hôte de ce bucket. La région par défaut est le `sso_region` de la sso-session ; si l'URL contient une région, c'est celle-ci qui est utilisée.

La clé peut contenir des variables remplacées par les valeurs de l'utilisateur connecté. Elles sont remplacées à chaque récupération.

| Variable | Remplacée par |
| --- | --- |
| `{sso_user_name}` | Le nom d'utilisateur IAM Identity Center |
| `{sso_email}` | L'adresse e-mail de l'utilisateur |
| `{sso_attr:<clé>}` | La valeur d'un attribut de l'utilisateur dans IAM Identity Center |

Exemple : `users/{sso_user_name}/roles.ini`. Il n'y a pas d'autres variables. Si une valeur est vide ou contient `/`, `{`, `}`, `*` ou `?`, l'objet n'est pas récupéré.

### Motifs d'ensembles d'autorisations {#permission-set-patterns}

L'objet S3 est lu avec le rôle d'un ensemble d'autorisations du compte indiqué (`sws_s3_account_id` et `sws_s3_role_name` dans la sso-session). L'ensemble d'autorisations s'écrit sous forme de motif.

- `*` correspond à n'importe quels caractères.
- Séparez les motifs par des virgules ; 8 au maximum.
- Les motifs sont essayés de gauche à droite. Le premier qui correspond à exactement un des ensembles d'autorisations qui vous sont attribués est utilisé. Un motif sans correspondance est ignoré.
- Si un motif correspond à plusieurs ensembles d'autorisations, il est ambigu et l'objet S3 n'est pas récupéré. Précisez le motif.
- Si aucun motif ne correspond, rien n'est récupéré non plus. L'écran liste les ensembles d'autorisations qui vous sont attribués.

### Une URL S3 par ensemble d'autorisations {#s3-url-per-permission-set}

Pour lire des objets différents selon l'ensemble d'autorisations personnel ou celui d'un groupe, activez **Une URL S3 par ensemble d'autorisations** dans l'éditeur du Provider et remplissez une ligne par ensemble d'autorisations. Dans le fichier de configuration, écrivez les URL dans `sws_s3_url`, séparées par des virgules, dans le même ordre que les motifs de `sws_s3_role_name`.

```ini
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

- Seule l'URL associée au motif utilisé est lue. Si elle ne peut pas être lue, la récupération échoue ; aucune autre URL n'est essayée.
- Indiquez une seule URL, ou autant d'URL que de motifs. Toutes doivent utiliser le même compartiment et la même région.
- Ce réglage choisit ce qui est lu ; il ne restreint pas l'accès. Limitez qui peut lire chaque objet avec les politiques des ensembles d'autorisations ou la politique du compartiment.
- Mettez à jour l'extension vers la version 0.4.1 ou ultérieure dans tous les navigateurs avant d'utiliser plusieurs URL. Les versions antérieures ne lisent pas un tel Provider et refusent en entier un `organization.json` qui en contient un.

### Clés du fichier de configuration {#ini-keys}

Dans une section `[sso-session …]` de la configuration manuelle, ces clés décrivent le Provider. Une section collée qui en contient au moins une apparaît dans la liste des **Providers**, en attente de connexion.

```ini
[sso-session corp]
sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws
sso_region = us-east-1
sws_sources = s3
sws_s3_account_id = 111122223333
sws_s3_role_name = User*, GroupDev
sws_s3_url = s3://example-bucket/users/{sso_user_name}/roles.ini, s3://example-bucket/groups/dev/roles.ini
```

| Clé | Signification |
| --- | --- |
| `sws_sources` | Ce qui est lu : `identity-center`, `s3`, ou les deux séparés par une virgule. Sans cette clé, les deux sont lus s'il y a une URL S3, sinon seulement `identity-center` |
| `sws_s3_url` | L'URL S3, ou une par motif d'ensemble d'autorisations |
| `sws_s3_region` | La région du compartiment. Nécessaire seulement si elle diffère de `sso_region` et ne figure pas dans l'URL |
| `sws_s3_account_id` | Le compte du rôle qui lit l'objet |
| `sws_s3_role_name` | Les motifs d'ensembles d'autorisations, séparés par des virgules |
| `sws_tags` | Les tags de tous les profils de ce Provider |

### Session du portail (par défaut) {#portal-session}

L'extension utilise la session que le navigateur a déjà ouverte sur le portail d'accès AWS. Elle n'enregistre pas de client OIDC et ne stocke ni jetons ni identifiants. Les identifiants de rôle sont récupérés de nouveau à chaque utilisation.

- L'URL de démarrage doit être de la forme app.aws : `https://ssoins-….portal.<region>.app.aws`. Vous la trouvez dans `sso_start_url`, dans `~/.aws/config`, ou dans la console IAM Identity Center. Avec une URL de démarrage `awsapps.com`, utilisez OIDC.
- **Connect** demande une seule fois l'autorisation d'accéder à l'hôte du portail.
- Si une action que vous lancez (**Connect**, un clic sur un rôle ou **Fetch**) ne trouve aucune session du portail, le portail d'accès s'ouvre dans une petite fenêtre. Une fois connecté, la fenêtre se ferme toute seule et l'opération se poursuit.
- Les actualisations planifiées n'ouvrent jamais cette fenêtre.
- La page des paramètres indique le temps restant de la session du portail, et le pop-up l'indique aussi quand la session est sur le point d'expirer.
- Si l'API propre au portail cesse de répondre comme prévu, la page des paramètres propose un passage temporaire à OIDC. Le passage, dans un sens comme dans l'autre, dépend toujours de vous.

Avec un fournisseur d'identité SAML externe, le portail app.aws envoie à l'IdP l'URL ACS `https://<region>.sso.signin.aws/platform/saml/acs/…`. Si l'application SAML de l'IdP n'a que `https://<region>.signin.aws.amazon.com/platform/saml/acs/…`, AWS rejette la connexion une fois que l'IdP vous a authentifié. Ajoutez l'URL ACS côté IdP, ou utilisez une URL de démarrage `awsapps.com` avec OIDC.

### OIDC {#oidc}

1. Cliquez sur **Connect** dans la page des paramètres. La première fois, Chrome demande les hôtes S3 et IAM Identity Center, ainsi que `http://127.0.0.1/*`, qui reçoit la redirection de connexion. Acceptez.
2. La connexion AWS s'ouvre dans une petite fenêtre. Connectez-vous et autorisez l'accès, ou fermez la fenêtre pour annuler.
3. La page des paramètres indique le résultat. Cliquez sur **Fetch**.

L'extension ne garde que l'enregistrement du client et un jeton d'accès valable environ une heure, tous deux dans la mémoire de session. Elle ne garde jamais de jeton d'actualisation. Quand le jeton a expiré, la prochaine action que vous lancez ouvre la fenêtre d'approbation. Si votre connexion à IAM Identity Center ou à l'IdP est toujours active, la fenêtre se ferme toute seule et l'action se poursuit. Les actualisations planifiées n'ouvrent jamais cette fenêtre.

### Dépannage

**Diagnostics** dans la page des paramètres affiche, pour chaque requête, le point de terminaison, le statut et la durée, ainsi que la raison pour laquelle une configuration récupérée a été rejetée. Pour tester la chaîne en dehors de l'extension, utilisez `scripts/probe-identity-center.ts` dans le [code source](https://github.com/yacchi/session-workspace).

## Service local natif {#native-local-service}

Ajout d'un provider de service local natif

À utiliser quand vos propres outils (par exemple `aws sso login` et un petit service local) gèrent la configuration.

1. Dans **Providers**, choisissez **Service local natif** et saisissez son URL.
2. Cliquez sur **Enregistrer et connecter**, puis sur **Connect** (Chrome demande `http://127.0.0.1/*`), puis sur **Fetch**.

Le point de terminaison doit répondre ainsi :

- URL exactement `http://127.0.0.1:<port>/<path>`, `GET` uniquement, sans redirection
- `200` avec la configuration, ou `304` si rien n'a changé
- UTF-8, avec un Content-Type `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` ou `application/json`
- en option, un en-tête de révision `x-arw-revision: <token>`

Il peut renvoyer un INI prêt à l'emploi, ou toute donnée que votre script transforme en profils.

## Que mettre dans S3 ou le service local {#what-to-publish}

### Le même INI que `~/.aws/config`

Le plus simple est de publier un INI au format du fichier de configuration partagé d'AWS (`~/.aws/config`), le même que vous pouvez coller dans la configuration manuelle. Aucun script n'est nécessaire.

```ini
[profile prod-readonly]
role_arn = arn:aws:iam::111122223333:role/ReadOnly
source_profile = corp-identity
color = d13212
sws_tags = prod
```

Un profil peut désigner un `source_profile` défini dans une autre source, comme la configuration manuelle : toutes les sources passent ensemble par le script.

- UTF-8, jusqu'à 4 MiB.
- Pour l'objet S3, le Content-Type accepté est `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini`, `application/json` ou `application/octet-stream` / `binary/octet-stream` (celui que S3 attribue quand vous téléversez sans type). Par exemple : `aws s3 cp aws-config.ini s3://example-bucket/aws-config.ini`.
- Un service local doit répondre avec `text/plain`, `text/ini`, `text/x-ini`, `application/x-ini` ou `application/json`. `application/octet-stream` y est refusé.

### Tout autre format, lu par votre script

Tout ce que l'extension ne peut pas lire comme un INI est transmis à votre [script](https://yacchi.github.io/session-workspace/fr/customize.html#the-script) : déclarez `parseSource(source)` et renvoyez les profils. `source.text` contient le contenu, et `source.kind` et `source.identity` indiquent la provenance (`s3` avec son compartiment et sa clé, ou `loopback` avec son point de terminaison).

Pour un JSON comme celui-ci :

```json
{ "roles": [
  { "name": "prod-admin", "arn": "arn:aws:iam::111122223333:role/Administrator" }
] }
```

ajoutez ceci au script :

```js
function parseSource(source) {
  if (source.kind !== "s3" || source.identity.key !== "roles.json") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn, source_profile: "corp-identity" },
  }));
}
```

Renvoyez `null` pour tout ce qui ne vous concerne pas. Cliquez sur **Essayer sans enregistrer** pour vérifier le résultat avant d'enregistrer.

### Un service local minimal

Tout programme qui sert le fichier en HTTP sur 127.0.0.1 convient. Par exemple, avec Python :

```sh
mkdir -p ~/aws-profiles && cp aws-config.ini ~/aws-profiles/config.txt
python3 -m http.server 8080 --bind 127.0.0.1 --directory ~/aws-profiles
```

Utilisez ensuite `http://127.0.0.1:8080/config.txt` comme URL. Donnez au fichier l'extension `.txt` : Python sert `.txt` en `text/plain`, mais `.ini` en `application/octet-stream`, que le service local n'accepte pas.

## Projets AWS (Builder ID) {#aws-projects-builder-id}

Ajout d'un provider de projets AWS

Transforme les projets de votre connexion Builder ID en profils, sans écrire d'INI.

1. Dans **Providers**, choisissez **Projets AWS (Builder ID)**.
2. Cliquez sur **Enregistrer et connecter**. Les projets sont récupérés aussitôt, une première fois.

- Il ne détient aucun jeton. Il lit `https://signin.aws.amazon.com/sessions/v1/connected-accounts` avec la connexion AWS du navigateur.
- Chaque projet devient un profil avec `aws_account_id`, `role_name`, `aws_account_name` et `sws_source = projects`. D'autres profils peuvent s'y enchaîner avec `source_profile`.
- Si vous n'êtes pas connecté, le provider affiche un lien **Se connecter** vers `https://settings.aws.com/projects`, et la ligne d'état du pop-up indique que vous êtes déconnecté. Les derniers projets récupérés restent jusqu'à la prochaine récupération réussie.
