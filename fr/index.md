# Session Workspace for AWS

Une extension Chrome pour changer de rôle AWS dans la Console AWS et garder plusieurs sessions de la Console ouvertes côte à côte.

**Réservé à la multisession de la Console AWS.** L'extension ouvre chaque rôle comme sa propre session grâce à la connexion multisession d'AWS : la multisession doit donc être activée dans la Console AWS. Si elle est désactivée, aucun rôle ne peut être changé et l'extension ne sert à rien. Voir [Prise en main](https://yacchi.github.io/session-workspace/fr/getting-started.html#multi-session).

[Ajouter à Chrome](https://chromewebstore.google.com/detail/ebjgfmbkkbcpofhpjhhonahibpplednf) [Prise en main](https://yacchi.github.io/session-workspace/fr/getting-started.html)

Pop-up de l'extension affichant les rôles AWS disponibles

## Aperçu

- Charge les profils depuis IAM Identity Center, un objet S3, un service local sur `127.0.0.1`, des projets AWS (Builder ID) ou une configuration collée. Vous pouvez coller tel quel votre fichier de configuration partagé d'AWS (`~/.aws/config`) ou une configuration AESR.
- Ouvre chaque profil comme sa propre session de la Console AWS grâce à la connexion multisession d'AWS. Production et développement restent ainsi ouverts en même temps. L'en-tête de la Console prend la couleur du profil et, lorsque **Regrouper les onglets de la Console par compte** est activé, les onglets de chaque compte sont placés dans leur propre groupe d'onglets. Production et développement ouverts côte à côte, distingués par le groupe d'onglets et la couleur de l'en-tête
- Ouvre un autre rôle du même compte à côté de celui que vous utilisez, ou à sa place. Le pop-up vous demande ce que vous voulez. Ouvrir un autre rôle du même compte à côté du rôle actuel
- Lorsqu'une session expire, la page affiche un bouton **Reprendre ce rôle**. Cliquez dessus pour retrouver la même page avec une nouvelle session. L'extension ne fait rien tant que vous n'avez pas cliqué. Reprendre une page expirée avec son bouton
- Sur la page de choix de session d'AWS, chaque session affiche en haut le nom de son profil. AWS ne les liste que par numéro de compte et rôle ; le nom indique laquelle est laquelle. Noms de profil sur les cartes de la page de choix de session d'AWS
- Suit automatiquement les chaînes de rôles `source_profile`.
- Utilise des étiquettes, la recherche et un court script pour choisir les profils affichés dans le pop-up, ainsi que leurs noms et leurs couleurs.
- Permet, si vous le voulez, à un agent IA de rédiger votre configuration et votre script. Rien ne change tant que vous ne l'avez pas adopté.

Filtrer par tag et rechercher

## Documentation

- [Prise en main](https://yacchi.github.io/session-workspace/fr/getting-started.html) : installer l'extension et ouvrir votre premier rôle
- [Providers](https://yacchi.github.io/session-workspace/fr/providers.html) : charger des profils depuis IAM Identity Center, S3, un service local ou des projets AWS
- [Adapter la liste](https://yacchi.github.io/session-workspace/fr/customize.html) : étiquettes, script et contrôles du pop-up
- [Configurer avec un agent IA](https://yacchi.github.io/session-workspace/fr/ai.html)
- [Dépannage et questions fréquentes](https://yacchi.github.io/session-workspace/fr/help.html): que faire quand quelque chose ne fonctionne plus, et questions fréquentes
- [Migrer depuis AESR](https://yacchi.github.io/session-workspace/fr/aesr.html)
- [Confidentialité](https://yacchi.github.io/session-workspace/fr/privacy.html)

## Confidentialité

L'extension n'a pas de serveur propre et n'envoie aucune donnée à l'auteur, ni à des services d'analyse ou de publicité. Elle ne se connecte qu'à AWS, au compartiment S3 ou au service local que vous configurez, et à 127.0.0.1. Les identifiants de rôle et les secrets de longue durée ne sont pas conservés. Les détails figurent dans la [politique de confidentialité](https://yacchi.github.io/session-workspace/fr/privacy.html), et le code source est sur [GitHub](https://github.com/yacchi/session-workspace).
