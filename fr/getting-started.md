# Prise en main

## 1. Installer

Ajoutez l'extension depuis le [Chrome Web Store](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf). Chrome 127 ou plus récent est nécessaire.

Pour la compiler vous-même, consultez le [code source](https://github.com/yacchi/session-workspace) : `pnpm install`, `pnpm build`, puis chargez `dist/` depuis `chrome://extensions` avec **Mode développeur** activé.

## 2. Activer la multisession {#multi-session}

L'extension ne fonctionne qu'avec la multisession de la Console AWS. Connectez-vous à la Console AWS, ouvrez le menu du compte en haut à droite et activez la multisession. Personne n'est déconnecté. La Console garde ensuite jusqu'à cinq sessions dans un même navigateur.

Si la multisession est désactivée, le pop-up l'indique et aucun rôle n'est changé.

## 3. Ajouter vos premiers profils

Le plus rapide est de coller la configuration que vous avez déjà :

1. Ouvrez la page des paramètres : clic droit sur l'icône de l'extension puis **Options**, ou clic sur l'icône d'engrenage dans le pop-up.
2. Ouvrez **Fichier de configuration**, collez la configuration et cliquez sur **Activer la configuration**.

```ini
[profile base]
aws_account_id = 111122223333

[profile dev-admin]
role_arn = arn:aws:iam::444455556666:role/Administrator
source_profile = base
color = 1d8102
sws_tags = dev
```

Vous pouvez coller tel quel votre fichier de configuration partagé d'AWS (`~/.aws/config`). Sont lus : les sections `[profile …]` avec `role_arn` et `source_profile`, les profils d'authentification unique de l'AWS CLI (`[sso-session …]`, `sso_account_id` et `sso_role_name`) et les profils écrits par `aws login`. Les profils d'authentification unique s'ouvrent dès que vous connectez un [provider IAM Identity Center](https://yacchi.github.io/session-workspace/fr/providers.html#iam-identity-center). Une configuration AESR fonctionne aussi telle quelle. L'extension n'utilise pas de clés d'accès : ne collez donc pas le fichier `~/.aws/credentials`.

Pour lire plutôt les profils depuis IAM Identity Center, S3 ou une autre source, ajoutez un [provider](https://yacchi.github.io/session-workspace/fr/providers.html).

## 4. Ouvrir un rôle

Ouvrez le pop-up depuis la barre d'outils et cliquez sur un profil. Il s'ouvre comme une session de la Console AWS, dans son propre onglet. La recherche porte sur le profil, le rôle ou le compte. Le tri peut se faire par nom, par fréquence d'utilisation ou par `sws_priority`.

Le pop-up

## La page des paramètres

| Section | Contenu |
| --- | --- |
| Général | Thème, langue, options de la Console et hôtes accordés à l'extension |
| Providers | Les sources d'où les profils sont récupérés |
| Fichier de configuration | La configuration que vous collez ou écrivez (`~/.aws/config` ou format AESR) |
| Étiquettes | Règles pour les étiquettes de vos profils |
| Script | Le JavaScript qui transforme chaque source en profils et façonne le pop-up |
| Configuration effective | Tous les profils réellement utilisés, après toutes les sources et le script |
| Configurer avec l'IA | Configurer avec un agent IA |
| Synchronisation de la configuration | Paramètres conservés sur cet appareil ou envoyés par la synchronisation Chrome |
| Organisation | Les paramètres distribués par votre organisation (affichés seulement s'il y en a) |
| Diagnostic | Détails quand une récupération ou une connexion échoue, et la liste des sessions ouvertes |

La configuration effective
