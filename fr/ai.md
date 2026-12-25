# Configurer avec un agent IA

Depuis la page des paramètres, vous pouvez partager votre configuration avec une IA de deux façons :

- **Copier le message** copie un message qui contient les types, le script actuel et la forme de vos données d'entrée. Collez-le dans un chat comme claude.ai, puis recopiez vous-même la réponse.
- **Demander à un agent AI** copie une demande destinée à un agent de programmation comme Claude Code. La demande tient en quelques lignes : l'emplacement des étapes sur ce site, une valeur pour vérifier la passerelle (bridge) et la connexion. L'agent télécharge cette petite passerelle et l'exécute avec Node.js sur votre machine. Par elle, l'agent peut lire votre configuration, vérifier et prévisualiser un brouillon, envoyer une modification et relancer la récupération des providers.

Les modifications envoyées par l'IA apparaissent dans la page des paramètres et ne prennent effet qu'une fois adoptées par vous.

## Ce qui est envoyé {#what-is-sent}

**Inclure les valeurs réelles saisies** détermine ce qui parvient à l'IA :

- **Désactivé** : les types et le nombre des sources, la forme de la configuration manuelle et de la configuration effective, les noms de clés connus, le script actuel tel qu'il est écrit et vos paramètres. Les règles d'étiquettes ne sont envoyées que sous forme de nombres. Les noms et les valeurs des profils ne sont pas envoyés.
- **Activé** : les valeurs réelles aussi, y compris les ID de compte, les noms de rôle, les URL de démarrage et les noms de profil.

Tout ce qui est envoyé est transmis au service de l'IA.

## Laisser l'IA adopter

Désactivé par défaut, et seulement pour la connexion en cours : ce réglage n'est jamais enregistré. Tant qu'il est activé, l'IA peut adopter ses propres modifications de la configuration manuelle, des paramètres et du script, ainsi que du nom, de l'état d'activation et de l'identité de récupération d'un provider existant.

L'IA n'ajoute ni ne supprime jamais de provider, ne change jamais la source qu'il lit, et ne touche ni à la connexion, ni à la synchronisation, ni à la multisession. Ces réglages restent dans la page des paramètres, à vous de les changer.

## La passerelle locale

- Elle n'écoute que sur 127.0.0.1 et refuse tout autre en-tête Host.
- Les étapes demandent à l'agent de comparer le programme téléchargé avec le SHA-256 de la demande et de ne pas l'exécuter s'il diffère. Le texte des étapes n'est pas vérifié. Si `github.io` est inaccessible, utilisez **Copier le message**.
- La demande copiée et le fichier `arw-connection.json` enregistré contiennent un secret, et tout ce qui le détient est traité comme l'agent. Manipulez-les comme un mot de passe.
- La page des paramètres n'envoie ce secret qu'après que la passerelle a prouvé qu'elle détient un second secret, issu de la même demande.

## Un skill pour écrire la configuration {#skill}

Pour faire écrire des fichiers de configuration par un agent sans le connecter à la page des paramètres, par exemple une configuration S3 pour une équipe, utilisez le skill publié sur ce site. Il contient les étapes et les points à vérifier, et ne lit ce guide qu'en cas de besoin.

```sh
# L'utiliser une fois, sans installation (Claude Code)
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# L'installer
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- Dans Claude Code, une fois installé, appelez-le avec `/session-workspace-config`. Claude ne le charge pas de lui-même.
- `npx skills` est un outil tiers qui envoie des données d'utilisation anonymes. Pour l'empêcher, définissez `DISABLE_TELEMETRY=1`.
- Sans `npx`, enregistrez le [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) sous `~/.claude/skills/session-workspace-config/SKILL.md` (Claude Code), ou donnez son URL à l'agent.
