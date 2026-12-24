# Dépannage et questions fréquentes

Trouvez votre problème dans Dépannage, ou votre question dans Questions fréquentes. Chaque entrée indique d'abord ce que vous pouvez essayer, puis renvoie à la page qui détaille la réponse.

## Dépannage {#troubleshooting}

### Le popup ou la page des paramètres reste en chargement {#stays-on-loading}

Le processus d'arrière-plan de l'extension ne répond plus. Désactivez l'extension, puis réactivez-la. Vos paramètres sont conservés.

**Depuis la version 0.3.4,** le popup et la page des paramètres affichent dans ce cas le bouton **Redémarrer l'extension**. Cliquez d'abord dessus, puis rouvrez la page. Si le bouton n'apparaît pas ou ne suffit pas, suivez ces étapes.

1. Ouvrez `chrome://extensions`.
2. Désactivez **Session Workspace for AWS**, puis réactivez-la.
3. Rouvrez le popup ou la page des paramètres. Depuis la version 0.3.2, la page indique elle-même ce cas (« Le processus d'arrière-plan de l'extension ne répond pas »).

Ne supprimez pas l'extension : cela efface vos paramètres. Il se peut aussi que vous deviez vous reconnecter à AWS. Si la page ne se charge toujours pas, redémarrez Chrome. Signalez ensuite le problème comme indiqué dans [Signaler un problème](https://yacchi.github.io/session-workspace/fr/help.html#report-problem).

### Un rôle ne s'ouvre pas {#role-does-not-open}

Une cause fréquente est que la multisession est désactivée dans la Console AWS. Le popup affiche alors « La multisession est désactivée dans cette Console AWS. Activez-la pour changer de rôle. »

1. Dans la Console AWS, ouvrez le menu du compte en haut à droite et activez la prise en charge de la multisession. Cela ne déconnecte aucune session.
2. Cliquez à nouveau sur le rôle dans le popup.

Si un autre message apparaît, il indique quoi vérifier. « La session d'où part ce changement de rôle n'est pas ouverte » signifie qu'il faut ouvrir l'onglet de la session d'où part le changement. « AWS indique que la session d'où part ce changement de rôle ne peut pas assumer ce rôle » signifie que le `source_profile` du profil ne peut pas assumer ce rôle. Voir [Premiers pas](https://yacchi.github.io/session-workspace/fr/getting-started.html#multi-session).

### La session a expiré {#session-expired}

Quand une session expire, la page affiche le bouton **Reprendre ce rôle**. L'extension ne renouvelle pas les sessions seule.

1. Cliquez sur **Reprendre ce rôle** sur la page expirée, ou cliquez sur le profil dans le popup.
2. Si une fenêtre de connexion IAM Identity Center s'ouvre, approuvez-la. Le rôle reprend ensuite.

Si le bouton n'apparaît pas, cette option est peut-être désactivée. Voir [Modifications de la Console AWS](https://yacchi.github.io/session-workspace/fr/settings.html#console).

### Un rôle manque dans la liste ou n'est plus à jour {#roles-missing}

Vérifiez ces points dans l'ordre.

1. **Filtre par étiquette.** Le popup n'affiche que les profils de l'étiquette sélectionnée. Cliquez à nouveau sur l'étiquette pour retirer le filtre. Une étiquette réglée sur **Lister seulement lors d'une recherche** masque ses profils tant que vous ne cherchez pas ou ne choisissez pas l'étiquette.
2. **Récupérer à nouveau.** Sur la page des paramètres, sous **Providers**, cliquez sur **Tout actualiser**, ou sur **Récupérer** pour un Provider. La liste est aussi récupérée à nouveau lorsque vous ouvrez le popup ou la page des paramètres, si le délai défini dans [Quand les Providers sont récupérés à nouveau](https://yacchi.github.io/session-workspace/fr/settings.html#cache) est dépassé.
3. **Erreur d'un Provider.** Si le popup affiche « Échec de la récupération de la configuration », ou si **Dernière récupération** indique un échec, ouvrez **Diagnostic** sur la page des paramètres. Il indique pourquoi la récupération a échoué.

Pour les règles d'étiquettes, voir [Adapter la liste](https://yacchi.github.io/session-workspace/fr/customize.html#tag-rules).

### La récupération depuis IAM Identity Center ou S3 échoue {#fetch-fails}

Ouvrez la section **Diagnostic** de la page des paramètres. Elle montre chaque requête et la raison pour laquelle une configuration récupérée a été refusée.

1. Avec **Session du portail**, l'URL de démarrage doit être de la forme `https://ssoins-….portal.<region>.app.aws`. Une URL de démarrage `awsapps.com` demande **OIDC**.
2. Pour un objet S3, **Région du compartiment** doit être la région du bucket.
3. Pour un objet S3, les motifs d'ensemble d'autorisations sont essayés de gauche à droite. Le premier motif qui correspond à exactement un ensemble d'autorisations qui vous est attribué est utilisé. Un motif sans correspondance est ignoré. La récupération échoue si un motif correspond à plusieurs ensembles d'autorisations, ou si aucun motif ne correspond à un ensemble.

Pour le détail de chaque réglage, voir [Providers : IAM Identity Center](https://yacchi.github.io/session-workspace/fr/providers.html#identity-center).

### Les paramètres ne se synchronisent pas, ou l'enregistrement s'arrête {#settings-not-synced}

- **L'enregistrement s'arrête et demande de mettre l'extension à jour.** Un autre appareil a écrit les paramètres synchronisés avec une version plus récente de l'extension. Mettez l'extension à jour sur cet appareil. La synchronisation reprend ensuite.
- **Certains éléments ne sont pas synchronisés.** Chrome sync a une limite de 96 Ko, partagée par le fichier de configuration et le script. Ouvrez **Utilisation de la synchronisation** sur la page des paramètres pour voir la place utilisée. Ce qui ne rentre pas reste dans ce navigateur seulement.
- **Rien ne se synchronise.** La synchronisation n'est active que si vous avez choisi **Chrome sync** sous **Synchronisation de la configuration**. Voir [Synchronisation des paramètres](https://yacchi.github.io/session-workspace/fr/settings.html#sync).

### La limite de sessions ouvertes est atteinte {#session-limit}

AWS autorise cinq sessions à la fois, y compris celle avec laquelle vous vous êtes connecté. Le popup l'indique aussi.

1. Dans la Console AWS, déconnectez-vous d'une des sessions.
2. Changez de rôle à nouveau.

### Un lien affiche le sélecteur de sessions {#session-chooser}

Quand un lien Console n'indique pas à quel compte il est destiné, AWS affiche son sélecteur de sessions. Si une seule session est ouverte, AWS ignore normalement cette étape et ouvre le lien dans cette session, même s'il était destiné à un autre compte. **Cette extension affiche le sélecteur dans ce cas aussi**, pour vous éviter de travailler dans le mauvais compte.

- **Pour utiliser une session de la liste**, choisissez-la. La page voulue s'ouvre.
- **Pour utiliser un autre rôle**, cliquez sur **Choisir un rôle** dans la page, puis choisissez-le dans la popup.

Si aucune session n'est ouverte, la page de connexion AWS s'affiche comme d'habitude. Un lien qui indique un compte s'ouvre sans demander si vous avez une session pour ce compte.

Pour retrouver le comportement d'origine d'AWS, désactivez **Afficher le sélecteur de sessions pour les liens sans compte, même avec une seule session** dans la page des paramètres ([liste des modifications](https://yacchi.github.io/session-workspace/fr/settings.html#console)).

### Signaler un problème {#report-problem}

1. Ouvrez [la page de signalement](https://yacchi.github.io/session-workspace/fr/report.html) et décrivez ce qui s'est passé. Aucune connexion ni aucun compte GitHub n'est nécessaire.
2. Si la page des paramètres s'ouvre, allez dans **Diagnostic**. Sous **Partager l'état de cette extension**, cliquez sur **Copier** et collez le texte dans la page de signalement.
3. Cliquez sur **Envoyer** et notez le numéro de réception. Si vous ouvrez aussi un ticket public sur [GitHub](https://github.com/yacchi/session-workspace/issues), indiquez ce numéro au lieu de joindre le rapport.

Ce que vous envoyez n'est pas publié. Seul l'auteur le reçoit, il ne l'utilise que pour étudier le problème, et tout est supprimé automatiquement après 90 jours. Dans le rapport, les noms de profils, de comptes, de rôles et d'utilisateurs sont remplacés par des noms fictifs comme `profile-1`. Il ne contient ni identifiants ni jetons. **Jusqu'à la version 0.3.2, le rapport contient les vrais noms.** La page le refuse : envoyez seulement une description du problème, et ne collez pas ce texte dans un ticket public. Pour en savoir plus, consultez [Confidentialité](https://yacchi.github.io/session-workspace/fr/privacy.html#problem-reports).

## Questions fréquentes {#faq}

### Quelle différence avec AESR, et puis-je migrer ? {#aesr}

Session Workspace lit votre configuration AESR telle quelle, avec les mêmes clés, vous pouvez donc la coller directement. La principale différence est que chaque rôle s'ouvre dans sa propre session de la Console AWS, grâce à la connexion multisession d'AWS. Pendant vos essais, les deux extensions peuvent être installées en même temps. Voir [Passer depuis AESR](https://yacchi.github.io/session-workspace/fr/aesr.html).

### Puis-je utiliser mon `~/.aws/config` tel quel ? {#aws-config}

Oui. Collez-le sous **Fichier de configuration** sur la page des paramètres, puis cliquez sur **Activer la configuration**. Les profils à authentification unique s'ouvrent dès que vous connectez un Provider IAM Identity Center. Ne collez pas `~/.aws/credentials` : l'extension n'utilise pas de clés d'accès. Voir [Premiers pas](https://yacchi.github.io/session-workspace/fr/getting-started.html).

### Puis-je ouvrir plusieurs rôles dans le même compte ? {#same-account-roles}

Oui. Un rôle du même compte s'ouvre à côté de celui que vous utilisez, ou à sa place. Le popup demande lequel, sauf si vous avez choisi un comportement par défaut sur la page des paramètres. Voir [Rôles dans le même compte](https://yacchi.github.io/session-workspace/fr/settings.html#same-account).

### L'extension stocke-t-elle des identifiants, et où vont mes données ? {#data}

Elle ne conserve aucun identifiant de rôle ni aucun secret de longue durée. La méthode OIDC garde un jeton d'accès valable environ une heure, uniquement en mémoire de session. Les profils et les paramètres sont stockés par Chrome sur cet appareil. Si vous choisissez **Chrome sync** sous **Synchronisation de la configuration**, le fichier de configuration et le script sont aussi stockés dans Chrome sync, dans votre compte Google. Les données ne sont envoyées qu'à AWS, au bucket S3 ou au service local que vous configurez, et à `127.0.0.1` sur votre machine. Les données n'atteignent un service d'IA que si vous utilisez **Copier le message** et collez le résultat vous-même, ou si vous lancez **Demander à un agent IA** avec un agent de votre choix. Voir [Confidentialité](https://yacchi.github.io/session-workspace/fr/privacy.html).

### Quelles autorisations demande-t-elle, et pourquoi ? {#permissions}

Les autorisations, et les hôtes auxquels elles servent, sont listées dans le [README](https://github.com/yacchi/session-workspace#network-access-and-permissions). L'extension ne demande à Chrome l'accès à l'hôte d'un Provider que lorsque vous enregistrez ou connectez ce Provider.

### Fonctionne-t-elle dans Edge, Brave ou Firefox ? {#browsers}

L'extension est publiée pour Chrome 127 ou une version ultérieure. Ce site n'indique pas qu'elle fonctionne dans d'autres navigateurs : utilisez Chrome.

### Renouvelle-t-elle les sessions automatiquement ? {#renew}

Non. Le renouvellement automatique a été supprimé dans la version 0.3.0. L'extension n'ouvre jamais une nouvelle session AWS que vous n'avez pas demandée. Quand une session expire, cliquez sur **Reprendre ce rôle**. Voir [Modifications de la Console AWS](https://yacchi.github.io/session-workspace/fr/settings.html#console).

### Puis-je partager les paramètres avec mon équipe ? {#team}

Oui, de deux façons. Votre équipe peut lire un fichier INI depuis S3 à travers un Provider IAM Identity Center ; voir [Ce qu'il faut mettre dans S3 ou dans le service local](https://yacchi.github.io/session-workspace/fr/providers.html#what-to-publish). Un administrateur peut aussi publier une configuration pour l'organisation, dont certains réglages sont figés et ne peuvent pas être modifiés par les membres. Voir [Pour les administrateurs](https://yacchi.github.io/session-workspace/fr/admin.html).

### Est-elle gratuite, et le code est-il ouvert ? {#free}

Oui, elle est gratuite, et le code source est ouvert sous licence MIT. Le code source est sur [GitHub](https://github.com/yacchi/session-workspace).

### Comment passer sur un autre PC, ou sauvegarder mes paramètres ? {#backup}

Choisissez **Chrome sync** sous **Synchronisation de la configuration** sur la page des paramètres. Le fichier de configuration et le script atteignent alors vos autres appareils. Sans synchronisation, copiez le texte de **Fichier de configuration** et de **Script** dans des fichiers que vous conservez. Voir [Synchronisation des paramètres](https://yacchi.github.io/session-workspace/fr/settings.html#sync).

### Configuration recommandée selon votre situation {#recommended-setup}

Repérez votre situation dans le tableau. Le lien mène à la page qui détaille les étapes.

| Situation | Ce qu'il faut utiliser | Détails |
| --- | --- | --- |
| Vous passez depuis AESR | Coller votre configuration AESR telle quelle | [Passer depuis AESR](https://yacchi.github.io/session-workspace/fr/aesr.html) |
| Vous avez un `~/.aws/config` | Le coller sous **Fichier de configuration** | [Premiers pas](https://yacchi.github.io/session-workspace/fr/getting-started.html) |
| Votre entreprise utilise IAM Identity Center | Un Provider IAM Identity Center | [Providers : IAM Identity Center](https://yacchi.github.io/session-workspace/fr/providers.html#identity-center) |
| Votre équipe partage une configuration depuis S3 | Un fichier INI dans S3, lu via un Provider IAM Identity Center | [Ce qu'il faut mettre dans S3 ou dans le service local](https://yacchi.github.io/session-workspace/fr/providers.html#what-to-publish) |
| Un administrateur le déploie dans toute l'organisation | `organization.json` dans S3, distribué par code de configuration, stratégie Chrome ou fichier de configuration | [Pour les administrateurs](https://yacchi.github.io/session-workspace/fr/admin.html) |
| Votre propre outil génère les profils | Un service local natif sur `127.0.0.1` | [Providers](https://yacchi.github.io/session-workspace/fr/providers.html#native-local-service) |
| Vous avez beaucoup de rôles à filtrer | Étiquettes et script | [Adapter la liste](https://yacchi.github.io/session-workspace/fr/customize.html) |
