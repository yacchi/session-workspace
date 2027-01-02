# Adapter la liste

## Étiquettes

Les étiquettes classent les profils. Une étiquette ne fait rien tant que vous n'avez pas configuré de règles sous **Étiquettes** dans la page des paramètres. Une étiquette ne vient du nom d'un rôle ou d'un compte que si une règle ci-dessous comporte une condition.

### Écrire des étiquettes

- Dans l'INI, placez-les dans `sws_tags`, séparées par des virgules. Une étiquette compte de 1 à 32 lettres minuscules, chiffres, `.`, `_` et `-`, et commence par une lettre ou un chiffre. Une étiquette invalide est ignorée avec un avertissement ; 16 étiquettes au maximum sont conservées.
- Dans le script, `arw.tag(tag, match)` applique `tag` à chaque profil sélectionné par `match`. `match` peut être un nom de profil, une RegExp testée sur le nom, ou une fonction qui reçoit le profil. Les étiquettes posées par d'autres lignes sont conservées.

### Règles d'étiquettes {#tag-rules}

La section **Étiquettes** est un seul tableau. Les étiquettes avec une règle viennent d'abord, dans l'ordre des règles. Dessous viennent les étiquettes sans règle, chacune avec un bouton **Ajouter la règle**. La colonne **Profils** compte les profils qui ont l'étiquette dans la [configuration effective](https://yacchi.github.io/session-workspace/fr/customize.html#effective-configuration). Il peut y avoir jusqu'à 32 règles. Une règle comprend :

- **Attribuer si** (version 0.7.0 ou ultérieure) : attribue automatiquement l'étiquette aux rôles qui remplissent une condition. Vide : pas automatiquement. Voir [Écrire une condition](https://yacchi.github.io/session-workspace/fr/customize.html#tag-conditions).
- **Affichage** : **Toujours lister** (valeur par défaut) ou **Lister seulement lors d'une recherche**. Un profil dont l'étiquette n'est listée que lors d'une recherche reste absent du pop-up tant que vous ne cherchez pas ou ne choisissez pas cette étiquette.
- **Couleur** : pour un profil qui porte l'étiquette et n'a pas de `color` propre.
- **Poids de tri (sws_priority)** : utilisé comme `sws_priority` (de −1000000 à 1000000) quand le pop-up est trié **Par sws_priority**.

Les règles sont lues de haut en bas ; quand plusieurs s'appliquent, la plus haute l'emporte. Pour les réordonner, faites glisser la poignée (⋮⋮) à gauche de la ligne, utilisez les boutons **↑** et **↓**, ou appuyez sur Alt+↑ et Alt+↓ quand la poignée a le focus. Cet ordre est celui des sections `[sws-tag]` du fichier de configuration, et il se synchronise avec lui. Le `color` et le `sws_priority` propres à un profil l'emportent sur toute règle.

Le tableau des règles d'étiquettes

Dans le pop-up, chaque étiquette qui a une règle reçoit un bouton. Un clic ne liste que les profils qui portent cette étiquette ; un second clic retire le filtre.
Si vous activez **Privilégier la couleur de l'étiquette sur celle du Profile** (`prefer_tag_color`), un Profile couvert par une règle d'étiquette avec couleur prend la couleur de la règle même s'il a sa propre `color`. Utilisez-le quand tous les Profiles ont une `color`. Les poids de tri ne changent pas.

Filtrer par tag

### Écrire une condition {#tag-conditions}

Écrivez la condition dans le champ sous le nom de l'étiquette, ou dans `match` dans la section `[sws-tag]` du fichier de configuration.

```
Account(`*prod*`) && Role(`*Admin*`)
Account(`*prod*`, `111122223333`) && !Role(`*ReadOnly*`)
```

- `Account` est comparé au nom du compte. Exactement 12 chiffres sont comparés à l'ID du compte.
- `Role` est comparé au nom du rôle.
- Mettez chaque nom entre `` ` `` ou `"`. Séparez plusieurs noms par des virgules ; il suffit que l'un corresponde. `*` représente n'importe quel texte, et la casse est ignorée.
- `&&` signifie et, `||` ou, `!` non. Les parenthèses regroupent les conditions.

Les conditions s'appliquent après le script. Elles ajoutent seulement des étiquettes et n'en retirent aucune posée ailleurs. Les règles par défaut `admin`, `poweruser` et `readonly` utilisent aussi des conditions. Si vous avez modifié le script, l'étiquetage qu'il contient continue de fonctionner tel quel. Pour un choix qu'une condition ne peut pas exprimer, utilisez `arw.tag` dans le script.

## Le script {#script}

Chaque source passe par un unique script JavaScript. Il la transforme en profils et décide de leurs noms, couleurs, étiquettes et du filtrage. Un script par défaut est installé, et vous n'avez jamais besoin d'y toucher. Pour changer quelque chose, modifiez-le sous **Script**, puis cliquez sur **Essayer sans enregistrer** pour voir d'abord le résultat sur votre vraie configuration.

Le script et son essai

Les types se trouvent dans [`examples/script.d.ts`](https://github.com/yacchi/session-workspace/blob/main/examples/script.d.ts) et sont affichés à côté de l'éditeur. Gardez ce fichier à côté de votre script, et votre éditeur le vérifie pour vous.

### Façonner le pop-up

Outre `pipeline`, un script peut déclarer deux fonctions facultatives :

- `controls(context)` renvoie jusqu'à 6 interrupteurs et listes de choix, affichés dans le volet gauche du pop-up. Leur état n'est conservé que dans ce navigateur.
- `visibleProfiles(profiles, context)` renvoie les profils à lister, dans l'ordre. Le contexte contient l'état des contrôles, le compte de l'onglet actif, les sessions ouvertes et les noms des profils qui peuvent être ouverts maintenant.

Chaque appel est limité à 500 ms. Si une fonction lève une erreur, renvoie une valeur invalide ou est trop lente, le pop-up revient à sa liste par défaut pour cette ouverture.

```js
function controls(context) {
  return [
    { kind: "toggle", id: "showArchive", label: "Show archived profiles" },
  ];
}

function visibleProfiles(profiles, context) {
  return profiles
    .filter((p) => context.controls.showArchive || !p.tags.includes("archive"))
    .map((p) => p.name);
}

const pipeline = [
  arw.tag("archive", /^legacy-/),
];
```

Ensuite, le pop-up applique encore la recherche, les boutons d'étiquettes, les étiquettes listées seulement lors d'une recherche, et la restriction au compte de la page active.

## La configuration effective {#effective-configuration}

**Configuration effective** dans la page des paramètres affiche tous les profils réellement utilisés, après toutes les sources et le script : compte, rôle, couleur, étiquettes, origine, fréquence d'utilisation, et s'ils peuvent être ouverts maintenant. Un profil qui n'y figure pas n'est utilisé nulle part.

Le champ au-dessus du tableau recherche par nom ou par compte. Les boutons d'étiquette filtrent comme dans la popup : seuls restent les profils qui portent toutes les étiquettes enfoncées.

La configuration effective
