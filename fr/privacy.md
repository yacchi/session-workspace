# Politique de confidentialité

Session Workspace for AWS ne se connecte à aucun serveur de l'auteur, ne collecte pas de données pour l'auteur et n'en envoie pas à des services d'analyse ou de publicité. Il n'exécute pas de code distant : chaque script exécuté est fourni avec l'extension, écrit par vous dans la page des paramètres, ou proposé par un agent IA que vous lancez, puis adopté dans cette page. Les scripts s'exécutent dans une page en bac à sable qui ne peut se connecter nulle part.

## Ce que l'extension traite

Tout ceci ne sert qu'à fournir les fonctions de l'extension.

- Pour changer de rôle, lister les sessions et se connecter, l'extension utilise les sessions que le navigateur a ouvertes sur la Console AWS et sur le portail d'accès. Elle ne lit pas les cookies. Avec la méthode OIDC, elle garde un jeton d'accès valable environ une heure, uniquement dans la mémoire de session. Elle ne garde ni identifiants de rôle ni secret de longue durée.
- Ses content scripts lisent le compte, le rôle et la liste des sessions affichés sur les pages de la Console AWS et de connexion. La permission `tabs` sert à repérer les onglets de la Console AWS et à y ouvrir des sessions.
- Les profils, providers, le script, les étiquettes et les paramètres sont stockés par Chrome sur cet appareil. Si vous activez la synchronisation, seuls le fichier de configuration et le script sont enregistrés dans Chrome Sync, qui appartient à votre compte Google. L'état de connexion, les sessions et les diagnostics ne sont jamais synchronisés.
- Les données ne sont envoyées qu'à AWS, au compartiment S3 ou au service local que vous configurez, et à 127.0.0.1 sur votre machine. La liste exacte des hôtes figure dans le [README](https://github.com/yacchi/session-workspace#network-access-and-permissions).
- Des données n'arrivent à un service d'IA que si vous utilisez **Copier le message** et collez le résultat vous-même, ou si vous lancez **Demander à un agent AI** avec un agent de votre choix. Voir [ce qui est envoyé](https://yacchi.github.io/session-workspace/fr/ai.html#what-is-sent).

L'utilisation et le transfert des informations reçues des API de Chrome respectent la [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/), y compris les exigences d'utilisation limitée. Aucune donnée n'est vendue, utilisée à des fins publicitaires ou d'évaluation de solvabilité, ni lue par des personnes.

## Signalements de problèmes {#problem-reports}

L'extension n'envoie jamais de rapport d'elle-même. Lorsque vous en envoyez un depuis [la page de signalement](https://yacchi.github.io/session-workspace/fr/report.html), votre description, le rapport d'état si vous l'avez collé, votre adresse e-mail si vous l'avez indiquée et l'heure de réception sont conservés sur AWS, dans la région de Tokyo. Les rapports contenant de vrais noms sont refusés. Seul l'auteur les reçoit et ne les utilise que pour étudier le problème et vous répondre. Un service d'IA peut être utilisé pour cette étude ; votre adresse e-mail ne lui est pas transmise. Le signalement est supprimé automatiquement après 90 jours ; la suppression peut prendre quelques jours de plus. L'e-mail de notification envoyé à l'auteur ne contient que le numéro de réception, un résumé sans noms (version, codes d'erreur, souhait d'une réponse) et un lien qui cesse de fonctionner après 90 jours ; cet e-mail peut être conservé plus longtemps. Pour une suppression plus rapide, indiquez-nous le numéro de réception.

## Supprimer vos données

Désinstallez l'extension. Les données que vous avez choisi de synchroniser peuvent aussi être supprimées en effaçant les données de synchronisation Chrome dans votre compte Google.

## Contact

Pour toute question, utilisez les [GitHub Issues](https://github.com/yacchi/session-workspace/issues). Signalez les problèmes de sécurité par le [signalement privé de vulnérabilités](https://github.com/yacchi/session-workspace/security/advisories/new).
