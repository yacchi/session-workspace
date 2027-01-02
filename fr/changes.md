# Modifications

## 0.7.0 (2027-01-02)

- **Vous pouvez désormais écrire une condition qui attribue une étiquette, sous Étiquettes dans la page des paramètres.** Par exemple, `` Account(`*prod*`) `` attribue l'étiquette aux rôles des comptes dont le nom contient prod. Aucun script n'est nécessaire. Voir [Écrire une condition](https://yacchi.github.io/session-workspace/fr/customize.html#tag-conditions).
- Les paramètres d'organisation peuvent distribuer des étiquettes avec les mêmes conditions. Les membres n'ont pas à adopter de script.
- Les étiquettes `admin`, `poweruser` et `readonly` viennent désormais des conditions de leurs règles sous Étiquettes, et non plus du script par défaut. La mise à jour ajoute une seule fois la condition à vos règles existantes et conserve leurs couleurs et leur ordre. Si vous avez modifié le script, rien ne change. Si vous aviez supprimé ces règles, les étiquettes ne sont plus attribuées ; recréez les règles si vous en avez besoin.
- **Vous pouvez désormais créer les paramètres de votre organisation avec un formulaire sur ce site.** Vous pouvez partir de vos propres paramètres actuels et voir le résultat sans rien enregistrer. Vos paramètres ne sont transmis à la page qu'après que vous les avez vérifiés dans l'extension et avez confirmé, et la page ne les envoie ni ne les enregistre. Voir [Créer les paramètres de l'organisation](https://yacchi.github.io/session-workspace/fr/organization.html).

## 0.6.1 (2026-12-30)

- **Un lien de configuration ouvre désormais les paramètres de l'organisation dans la page des paramètres, où vous approuvez, vérifiez et appliquez.** Auparavant, une page séparée s'ouvrait. Vous voyez d'abord seulement la destination de la connexion et une courte explication. Les jeux d'autorisations et le compartiment se trouvent sous « Détails ». Les liens déjà distribués continuent de fonctionner.
- L'ajout d'un portail n'efface plus le texte non enregistré dans l'éditeur du fichier de configuration.

## 0.6.0 (2026-12-29)

- **Il suffit désormais d'ouvrir un lien de configuration pour commencer à utiliser les paramètres de votre organisation.** L'administrateur crée un lien et le partage. Les membres vérifient la destination, l'approuvent, puis relisent les paramètres et les appliquent. Rien n'est enregistré avant l'approbation. Les codes de configuration déjà distribués continuent de fonctionner. Vous pouvez vérifier un lien avant de l'envoyer, sans rien enregistrer ni appliquer. Les réglages peuvent aussi rester dans un bucket existant. Voir [Créer un lien de configuration](https://yacchi.github.io/session-workspace/fr/setup-link.html).
- **Vous pouvez désormais ajouter un portail IAM Identity Center ouvert en cliquant simplement sur « Ajouter ».** Aucun nom à saisir, aucun formulaire détaillé. Le nom peut être modifié plus tard.
- Si l'ensemble d'autorisations qui lit les paramètres de votre organisation vous est attribué dans le portail, le pop-up vous propose désormais ces paramètres.
- Si les paramètres de votre organisation donnent un nom au portail, le Provider ajouté prend ce nom. Un nom que vous avez choisi ne change pas.
- **Lorsque la multisession est désactivée, le pop-up l'indique désormais et « Activer » permet de l'activer.** Les sessions ouvertes sont conservées.
- Correction du clignotement du bandeau sur la page de choix de session d'AWS, qui pouvait le rendre inutilisable lorsque deux copies de cette extension étaient installées.

## 0.5.0 (2026-12-25)

- **La demande copiée par « Demander à un agent AI » tient désormais en quelques lignes au lieu d'environ 500.** Vous voyez ainsi ce que vous transmettez. Les étapes et la passerelle sont téléchargées depuis ce site, et le programme est vérifié avant d'être exécuté. Voir [Configurer avec un agent IA](https://yacchi.github.io/session-workspace/fr/ai.html).
- **Correction de « Les plus utilisés » dans le pop-up, qui ne comptait presque aucun des profils utilisés.** Le décompte était perdu lorsque le pop-up se fermait juste après un changement. Les changements antérieurs n'ont pas été enregistrés : le décompte commence au premier changement après la mise à jour.
- **À l'ouverture d'un lien de changement de rôle (`https://signin.aws.amazon.com/switchrole?account=…&roleName=…`), le pop-up n'affiche plus que les rôles de ce compte.** Le rôle choisi s'ouvre dans le même onglet. Si le rôle du lien n'est pas dans votre configuration, vous pouvez en choisir un autre du même compte. Si vous n'êtes pas connecté à AWS, AWS retire le compte du lien et la liste n'est pas filtrée.
- Correction : dans un onglet affichant un lien vers un compte absent de votre configuration, le pop-up refusait tous les rôles.
- **Le pop-up indique désormais qu'une nouvelle version est prête, avec un bouton « Mettre à jour ».** Le navigateur n'applique pas une mise à jour tant que l'extension est utilisée : vous pouviez rester sur une ancienne version sans le savoir. Vous pouvez aussi utiliser **Rechercher des mises à jour**, sous le numéro de version de la page des paramètres. La mise à jour ferme cette page : enregistrez d'abord vos modifications.

## 0.4.1 (2026-12-25)

- **Corrigé : on pouvait indiquer plusieurs ensembles d'autorisations pour lire S3, mais une seule URL S3.** Chaque ensemble d'autorisations peut désormais avoir sa propre URL. Avec une même configuration, les personnes ayant leur propre ensemble d'autorisations lisent leur fichier, et les autres celui de leur groupe. Voir [Providers](https://yacchi.github.io/session-workspace/fr/providers.html#s3-url-per-permission-set). Mettez à jour tous les navigateurs vers la version 0.4.1 avant d'utiliser plusieurs URL.

## 0.4.0 (2026-12-25)

- **Un lien Console sans compte affiche désormais le sélecteur de sessions d'AWS même si une seule session est ouverte.** AWS ouvre un tel lien dans cette session sans demander, même s'il était destiné à un autre compte. Pour retrouver ce comportement, désactivez **Afficher le sélecteur de sessions pour les liens sans compte, même avec une seule session** dans la page des paramètres. Voir l'[aide](https://yacchi.github.io/session-workspace/fr/help.html#session-chooser).
- Un lien de connexion avec un numéro de compte (`https://<compte>.signin.aws.amazon.com/console`) ne s'ouvre plus dans une session d'un autre compte.
- **Choisir un rôle** et les noms de Profile apparaissent aussi sur la nouvelle page de sessions d'AWS, « AWS sign-ins ».

## 0.3.4 (2026-12-23)

- **Correction : l'extension pouvait cesser de fonctionner dans les autres onglets quand un onglet de la Console AWS était resté longtemps en arrière-plan.** Elle attendait la réponse d'un onglet que le navigateur avait mis en veille.
- **Quand vous cliquez sur un rôle, la partie gauche du popup affiche « Ouverture de … » jusqu'à son ouverture.**
- Le message affiché quand le processus d'arrière-plan ne répond pas comporte désormais le bouton **Redémarrer l'extension**. Vos paramètres sont conservés. Voir [Dépannage](https://yacchi.github.io/session-workspace/fr/help.html#stays-on-loading).

## 0.3.3 (2026-12-23)

- **Correction d'un clic qui, juste après l'ouverture de la fenêtre contextuelle, pouvait faire passer à un autre rôle que celui visé.** Les sessions ouvertes s'ajoutent en haut de la liste un instant plus tard et décalent les lignes vers le bas. Une ligne qui vient de bouger ignore désormais la souris pendant une demi-seconde. Si un clic reste sans effet, cliquez de nouveau.
- **Correction du passage à un autre rôle depuis un rôle auquel mènent deux profils.** Quand une session ouverte avec un profil était fermée, puis le même rôle ouvert avec l'autre, la session pouvait garder le nom du premier profil et il n'était plus possible de passer au rôle suivant.
- **« Partager l'état de cette extension », dans « Diagnostic », remplace désormais les noms par des noms fictifs.** Profils, comptes, rôles, utilisateurs et autres noms apparaissent sous la forme `profile-1`, etc., et un même nom reçoit toujours le même substitut. Si vous avez besoin des originaux, choisissez « Inclure les vrais noms ».
- « Diagnostic » renvoie vers une [page de signalement](https://yacchi.github.io/session-workspace/fr/report.html) qui permet d'informer l'auteur d'un problème sans le rendre public. L'extension n'envoie jamais le rapport d'elle-même.
- Le message affiché quand le processus d'arrière-plan ne répond pas et « Diagnostic » renvoient désormais vers le [Dépannage](https://yacchi.github.io/session-workspace/fr/help.html).

## 0.3.2 (2026-12-22)

- **La popup affiche immédiatement la liste des rôles enregistrée.** Elle attendait auparavant la liste des sessions d'AWS, et une réponse lente retardait tous les rôles. Les sessions ouvertes s'ajoutent à mesure que les réponses arrivent.
- Quand le processus d'arrière-plan de l'extension ne répond pas, la popup et la page des paramètres ne restent plus bloquées sur le chargement. Elles indiquent comment rétablir la situation (désactiver puis réactiver l'extension), les paramètres enregistrés restent visibles et le rapport de diagnostic peut toujours être enregistré.
- L'extension ne maintient plus son processus d'arrière-plan actif quand il n'est pas nécessaire. L'autorisation `idle` n'est plus demandée.

## 0.3.1 (2026-12-21)

- **Le tableau de la configuration effective se filtre avec les mêmes boutons d'étiquette que la popup.** Seuls restent les profils qui portent toutes les étiquettes enfoncées, et les boutons se combinent avec le champ de recherche.
- La partie droite de la page des paramètres descend désormais jusqu'au bas de la fenêtre ; la version est passée sous le menu. Les commandes au-dessus du tableau tiennent sur une ligne, et le choix des colonnes se replie.
- Les explications courtes d'une ou deux phrases ne passent plus à la ligne trop tôt quand la place ne manque pas.
- Dans la liste des fournisseurs, la colonne des libellés a la même largeur sur toutes les cartes.

## 0.3.0 (2026-12-21)

- **Paramètres de l'organisation.** Un administrateur peut distribuer des Providers, des règles de tags et des paramètres avec un document placé dans un bucket du compte AWS de l'organisation (`session-workspace-<account>-<region>-an`). Chaque élément est soit « imposé » (les utilisateurs ne peuvent pas le modifier), soit « recommandé » (une valeur de départ). L'endroit où le lire est indiqué par la stratégie gérée de Chrome, un code de configuration ou un `[sso-session]` du fichier de configuration. Les utilisateurs examinent le contenu une fois avant sa première application. Voir la [page des administrateurs](https://yacchi.github.io/session-workspace/fr/admin.html).
- **L'identité qui lit S3 peut s'écrire sous la forme d'un compte et d'un permission set.** Écrivez `sws_s3_account_id` et `sws_s3_role_name` dans le `[sso-session]`. Le permission set peut être un motif tel que `User*, GroupDev` : les motifs sont essayés de gauche à droite parmi les permission sets qui vous sont attribués, et le premier qui en désigne exactement un est utilisé. Les mêmes quelques lignes peuvent être données à toute une équipe.
- `sws_s3_profile` est retiré. Si le fichier de configuration le contient, il est réécrit avec le compte et le permission set du profil auquel il renvoyait. Lorsque ce n'est pas possible (par exemple une chaîne avec `role_arn`), un avertissement indique les nouvelles clés.
- Dans l'éditeur de Provider, une fois connecté, le compte et le permission set peuvent être choisis dans des listes.
- Le comportement ajouté en 0.2.1, qui traitait le profil de lecture comme `default` lorsque la configuration récupérée n'en avait pas, est supprimé. Les profils avec `sso_session` dans la configuration récupérée sont les points de départ des chaînes.
- **Le renouvellement automatique est supprimé.** Une session expirée se rouvre avec le bouton **Reprendre ce rôle** de la page expirée, ou depuis le pop-up, de sorte que l'extension n'émet jamais une nouvelle session AWS que vous n'avez pas demandée. `sws_auto_renew` et `renew_before_minutes` sont ignorés s'ils sont présents.
- **Seuls le fichier de configuration et le script se synchronisent.** Les Providers et les paramètres d'affichage sont reconstruits à partir du fichier de configuration sur chaque appareil. L'ordre de tri, les colonnes du tableau et les projets AWS peuvent désormais aussi y être écrits (`profile_order`, `effective_columns`, `aws_projects`). Ce que 0.2.x laissait en synchronisation est repris une fois au premier démarrage. Lorsque des données synchronisées ont été écrites par une version plus récente de l'extension, l'enregistrement s'arrête et l'extension demande de la mettre à jour.
- **Un portail IAM Identity Center ouvert est détecté et proposé comme nouveau Provider.** Avec une URL de démarrage de la forme `ssoins-….portal.<region>.app.aws`, `sso_region` peut être omis.
- La liste des Providers est récupérée de nouveau à l'ouverture du pop-up ou de la page des paramètres lorsqu'elle est plus ancienne que la durée du cache (60 minutes par défaut ; configurable).
- **La page des paramètres est réorganisée.** Le menu suit l'ordre dans lequel on construit une configuration, les tags forment un seul tableau (nombre de profils, glisser pour réordonner), et les explications sont de courtes lignes à côté de chaque champ avec des liens vers ce guide.
- Correction : des profils écrits à la main disparaissaient parfois de la liste après l'enregistrement d'un Provider.
- La page des paramètres affiche la version et renvoie vers sa release GitHub. Les étapes de [Vérifier la version installée](https://yacchi.github.io/session-workspace/fr/verify.html) permettent de contrôler que la version du Chrome Web Store a été construite à partir du code de ce dépôt.

## 0.2.1 (2026-12-18)

- Lorsque plusieurs Providers sont connectés, un nom de `source_profile` n'est désormais recherché que parmi les profils du Provider dont il provient. Auparavant, un nom utilisé par deux Providers (le plus souvent `default`) pouvait lancer une chaîne de rôles à partir du profil de l'autre organisation, et AWS refusait le changement.
- Le `default` d'un Provider qui n'est pas écrit dans sa propre configuration désigne désormais le profil avec lequel le Provider lit sa configuration, identifié par Identity Center, compte et permission set plutôt que par son nom.
- Les noms de compte déduits des noms de profil sont calculés séparément pour chaque Provider, de sorte que les noms d'un Provider n'apparaissent plus sur les profils d'un autre.

## 0.2.0 (2026-12-18)

- **Les tags colorent la liste.** Le script par défaut attribue à chaque profil le tag `admin`, `poweruser` ou `readonly` d'après le nom de son rôle, et la section Tags des paramètres donne une couleur à ces tags. Les règles sont ajoutées une fois et vous pouvez les modifier. Une couleur peut être saisie sous forme de code (`#c0392b`). Un paramètre décide si la couleur d'un tag l'emporte sur un `color` indiqué par le profil lui-même, pour les configurations collées depuis AESR.
- **Chaque profil porte le nom de son Provider comme tag.**
- **Choisissez plusieurs tags dans le pop-up.** La liste affiche les profils qui les ont tous, et le choix est conservé à la réouverture du pop-up. Il n'est gardé que sur cet appareil, si bien qu'un ordinateur professionnel et un ordinateur personnel peuvent chacun partir de leurs propres tags.
- **Une aide à côté de chaque paramètre.** Un « ? » à côté d'un paramètre ouvre une courte explication accompagnée d'une animation de ce qu'il fait.
- **Providers dans le fichier de configuration.** Un Provider peut être déclaré dans une section `[sso-session]`, et les règles de tags et les paramètres sont conservés dans la configuration au format INI, de sorte qu'un seul fichier décrit toute la configuration.
- **Clés S3 avec variables.** Une URL S3 peut contenir le nom ou l'e-mail de l'utilisateur connecté (`{sso_user_name}`, `{sso_email}`, `{sso_attr:localpart}`) ; les détails du Provider affichent la clé avec ces valeurs renseignées.
- Un échec de récupération est désormais signalé au lieu de conserver silencieusement les anciens profils, et les objets S3 stockés en `binary/octet-stream` sont lus.
- Les textes de l'écran ont été réécrits dans des termes simples, avec les noms qu'utilise AWS.

## 0.1.0 (2026-12-14)

La première version.
