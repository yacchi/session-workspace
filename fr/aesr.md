# Migrer depuis AWS Extend Switch Roles

Session Workspace lit telle quelle votre configuration d'AWS Extend Switch Roles (AESR). Il utilise le même format INI que le fichier de configuration partagé d'AWS (`~/.aws/config`), qu'il lit aussi.

1. Dans les options d'AESR, copiez toute votre configuration.
2. [Installez Session Workspace](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) et ouvrez sa page des paramètres.
3. Ouvrez **Fichier de configuration**, collez la configuration et cliquez sur **Activer la configuration**.
4. Ouvrez **Configuration effective** pour vérifier que tous les profils sont là et peuvent être ouverts.

Les clés standard d'AESR gardent leur sens : `aws_account_id`, `role_name`, `role_arn`, `source_profile`, `target_role_name`, `color`, `region`, `image` et `role_name_display`.

## Ce qui change

- Chaque profil s'ouvre dans sa propre session de la Console grâce à la connexion multisession d'AWS. Plusieurs comptes restent donc ouverts côte à côte. Lorsque **Regrouper les onglets de la Console par compte** est activé, les onglets de chaque compte sont placés dans leur propre groupe d'onglets. Production et développement ouverts côte à côte, distingués par le groupe d'onglets et la couleur de l'en-tête
- Un autre rôle du même compte s'ouvre à côté de celui que vous utilisez, ou à sa place ; le pop-up vous demande lequel des deux. Ouvrir un autre rôle du même compte à côté du rôle actuel
- Lorsqu'une session expire, la page affiche un bouton **Reprendre ce rôle** qui ramène la même page. Reprendre une page expirée avec son bouton
- En plus de l'INI collé, les profils peuvent venir d'[IAM Identity Center, de S3, d'un service local ou de projets AWS](https://yacchi.github.io/session-workspace/fr/providers.html).
- Des étiquettes et un script façonnent le pop-up. Voir [Adapter la liste](https://yacchi.github.io/session-workspace/fr/customize.html).
- La synchronisation est facultative : les paramètres restent sur cet appareil, sauf si vous activez la synchronisation Chrome sous **Synchronisation de la configuration**.

Vous pouvez installer les deux extensions en même temps pour comparer.
