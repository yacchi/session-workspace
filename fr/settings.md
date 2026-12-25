# Page des paramètres

La page des paramètres garde ses textes courts. Les détails sont réunis ici. La plupart des éléments peuvent aussi s'écrire dans la section `[sws-settings]` du fichier de configuration, avec les clés indiquées ci-dessous.

## Synchroniser les paramètres {#sync}

Choisissez où les paramètres sont stockés : **Ce navigateur uniquement** ou **Chrome sync**. Ce choix n'est lui-même pas synchronisé.

### Ce qui est synchronisé

Chrome sync ne transporte que deux éléments :

- le fichier de configuration
- le script

Les paramètres, les règles d'étiquettes, les réglages d'affichage ainsi que les Providers IAM Identity Center et projets AWS sont écrits dans le fichier de configuration. Les autres appareils les reconstruisent à partir du fichier de configuration reçu.

### Ce qui reste sur l'appareil

- Les Providers de service local
- Les Providers S3 qui n'indiquent ni compte ni ensemble d'autorisations pour la lecture
- Les Providers qui n'ont pas pu être écrits dans le fichier de configuration (par exemple parce que le nom est déjà pris)
- Les identifiants (jetons d'accès, secrets client OIDC, identifiants AWS temporaires)
- Le journal de diagnostic, la liste des sessions et les changements en cours
- La position de la fenêtre d'approbation et le dernier élément ouvert dans la page des paramètres
- Ce que chaque Provider a récupéré et l'enregistrement des récupérations (relancez Fetch pour les reconstruire depuis le Provider)

### Taille

Chrome sync a une limite de taille. Le fichier de configuration et le script partagent une seule limite, affichée sous la forme « Total utilisé / 96 Ko ». Les tailles sont mesurées après compression.

S'il n'y a pas assez de place, l'élément n'est pas synchronisé et reste uniquement dans ce navigateur. Les autres extensions et appareils utilisent aussi le même espace Chrome sync.

### Données d'une version plus récente

Si les données synchronisées ont été écrites par une version de l'extension plus récente que celle que vous utilisez, ce navigateur ne les écrase pas. L'enregistrement est refusé et la page vous demande de mettre l'extension à jour. Après la mise à jour, la synchronisation reprend avec les données les plus récentes.

### Copies des versions précédentes

Jusqu'à la 0.2.x, les paramètres, les règles d'étiquettes et les Providers étaient synchronisés séparément. Après la mise à jour, ces anciennes copies sont importées une fois dans le fichier de configuration, puis retirées de l'espace de synchronisation.

### Revenir en arrière

Quand vous revenez à **Ce navigateur uniquement**, les paramètres synchronisés sont copiés dans ce navigateur. La copie synchronisée est conservée pour que les autres appareils puissent continuer à l'utiliser.

## Rôles du même compte {#same-account}

Voici ce qui se passe quand vous choisissez un autre rôle du même compte que l'onglet affiché. Si vous choisissez un rôle d'un autre compte, une session supplémentaire s'ouvre comme d'habitude.

### D'où part le changement

Par défaut, le changement part de la session `source_profile`, comme dans `~/.aws/config`. Si vous activez **Changer depuis une session ouverte du même compte** (`same_account_switching`) et que la session `source_profile` n'est pas ouverte mais qu'exactement une session du même compte l'est, le changement part de celle-ci.

Cela n'ajoute aucune autorisation. La requête est la même que celle de la page de changement de rôle d'AWS, et son succès dépend de la politique d'approbation du rôle.

### Quand vous choisissez un autre rôle

**Quand vous choisissez un autre rôle du même compte** (`same_account_entry`) détermine le comportement.

| Valeur | Comportement |
| --- | --- |
| `ask` (par défaut) | Demande à chaque fois s'il faut ajouter ou remplacer, car remplacer ferme une session. |
| `add` | Le comportement habituel d'AWS. Chaque rôle s'ouvre dans sa propre session : il y a une session de plus. |
| `replace` | Ferme la session affichée, change de rôle et rouvre la page actuelle dans la nouvelle session. Le nombre de sessions n'augmente pas. |

Le remplacement part aussi de la session source, les rôles n'ont donc pas besoin de se faire confiance.

Si vous avez choisi **Mémoriser ce choix** dans la boîte de confirmation, vous pouvez le modifier ici.

Choisir un autre rôle du même compte

## Modifications de la AWS Console {#console}

Ce sont les modifications que l'extension apporte aux pages de la AWS Console. Chacune peut être désactivée séparément. Dans le fichier de configuration, utilisez ces clés dans `[sws-settings]`.

Les huit sont activées par défaut.

| Élément | Clé | Effet |
| --- | --- | --- |
| Teinter l'en-tête avec la couleur du Profile | `console_header_tint` | Si le Profile vers lequel vous avez basculé a une couleur, l'en-tête de la Console prend cette couleur. |
| Garder l'onglet affiché à la déconnexion | `console_quiet_sign_out` | Après la déconnexion, AWS passe au sélecteur de sessions. Ce passage se fait dans un onglet en arrière-plan et votre page reste telle quelle. |
| Éviter que le menu du compte soit tronqué en japonais | `console_japanese_menu_fit` | En japonais, le menu du compte AWS ne tient pas dans sa largeur et les boutons du bord obligent à faire défiler. Le menu est élargi à son contenu. |
| Grouper les onglets de la Console par compte | `console_tab_grouping` | Place les onglets de chaque compte dans un groupe d'onglets. Activé par défaut. Le nom du groupe est `aws_account_name` ou, à défaut, l'alias du compte ; les comptes sans nom ne sont pas groupés. Les onglets des groupes que vous avez créés ne sont pas déplacés. |
| Afficher les noms de Profile dans le sélecteur de sessions | `console_session_chooser_names` | Le sélecteur de sessions d'AWS affiche les sessions sous la forme numéro de compte et nom de rôle. Cela ajoute le nom du Profile en tête de chaque carte. Le texte d'AWS ne change pas. |
| Afficher le sélecteur de sessions pour les liens sans compte, même avec une seule session | `console_ask_before_sole_session` | Quand un lien Console n'indique pas de compte et qu'une seule session est ouverte, AWS l'ouvre dans cette session sans demander, même s'il était destiné à un autre compte. Cette option affiche d'abord le sélecteur de sessions d'AWS. Voir l'[aide](https://yacchi.github.io/session-workspace/fr/help.html#session-chooser). |
| Ne pas passer à une autre session à la fermeture de la boîte de session expirée | `console_signed_out_dialog_guard` | Quand une session expire, AWS affiche une boîte de dialogue ; un clic à l'extérieur ou la touche Échap vous envoie vers une autre session sans confirmation. Cela les désactive. Avec « Se reconnecter », la même page est rechargée. |
| Afficher un bouton de reprise sur les pages expirées | `console_resume_prompt` | Affiche le bouton « Reprendre ce rôle » sur une page dont la session a expiré. Rien ne se passe tant que vous ne l'avez pas pressé. Désactivé, vous pouvez toujours rouvrir le profil depuis le pop-up. |

Le bouton de reprise sur une page expirée

## Quand les Providers sont récupérés à nouveau {#cache}

La liste des Providers (comptes et rôles) est récupérée à nouveau :

- à l'ouverture du pop-up ou de la page des paramètres, si la dernière récupération date de plus que le **Délai avant de récupérer à nouveau la liste**
- juste après une connexion
- juste après le refus d'un changement de rôle parce que le rôle ne vous est pas attribué
- chaque fois que vous appuyez sur **Fetch**

Le délai est **Minutes avant de récupérer à nouveau la liste** (`provider_cache_max_age_minutes`). La valeur par défaut est de 60 minutes et le minimum de 10. Choisissez **Manuel uniquement** pour désactiver l'actualisation par délai ci-dessus.

## Apparence {#appearance}

- **Thème** (`theme`) : celui du navigateur, clair ou sombre.
- **Langue** (`locale`) : celle du navigateur ou une langue choisie.
- **Ordre de tri** (`profile_order`) : l'ordre des Profiles dans le pop-up : par nom, par fréquence d'utilisation ou par `sws_priority`. Avec `sws_priority`, les poids des [règles d'étiquettes](https://yacchi.github.io/session-workspace/fr/customize.html#tag-rules) s'appliquent.
- **Colonnes** (`effective_columns`) : les colonnes du tableau de la [configuration effective](https://yacchi.github.io/session-workspace/fr/customize.html#effective-configuration).
- **Privilégier la couleur de l'étiquette sur celle du Profile** (`prefer_tag_color`) : si activé, un Profile couvert par une règle d'étiquette avec couleur prend la couleur de la règle même s'il a sa propre `color`. Utile quand tous les Profiles ont une `color`. Les poids de tri ne changent pas.

## Mettre à jour l'extension {#update}

Le navigateur télécharge lui-même les nouvelles versions, mais ne les applique pas tant que l'extension est utilisée. Lorsqu'une version est prête, le popup affiche son numéro et le bouton **Mettre à jour**.

Pour vérifier vous-même, cliquez sur **Rechercher des mises à jour** sous le numéro de version, en bas de la page des paramètres. La mise à jour ferme la page des paramètres : enregistrez d'abord vos modifications.
