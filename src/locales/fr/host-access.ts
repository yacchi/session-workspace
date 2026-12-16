import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyFr: HostAccessCopy = {
  title: "Accès autorisés",
  intro:
    "Les hôtes que Chrome autorise cette extension à atteindre. Pour les hôtes autorisés plus tard, les Providers qui les utilisent sont indiqués. Vous pouvez retirer un hôte qu'aucun Provider n'utilise.",
  installTime: "Autorisés à l'installation",
  optional: "Autorisés plus tard",
  hostHeader: "Hôte",
  purposeHeader: "Usage",
  usedByHeader: "Utilisé par",
  unused: "Non utilisé",
  remove: "Retirer",
  none: "Aucun",
  unreadable: "Impossible de lire les accès autorisés.",
  purpose: {
    console:
      "Changement de rôle dans la Console, lecture de la liste des sessions et fonctions des onglets de la Console",
    signin: "Connexion à la Console (fédération) et pages de connexion",
    sessionChooser: "Le sélecteur de sessions en multisession",
    switchRole: "La page de changement de rôle",
    s3Object: "Récupération du fichier de configuration depuis S3",
    s3RegionProbe:
      "Utilisé par d'anciennes versions pour trouver la région d'un compartiment (n'est plus utilisé)",
    sts: "Assumer les rôles d'une chaîne de rôles (STS AssumeRole)",
    stsGlobal: "STS global, utilisé lorsque le STS régional est injoignable",
    portal:
      "Récupération des identifiants de rôle avec la session du portail d'accès AWS",
    oidc: "Connexion par la méthode OIDC",
    ssoPortal:
      "Liste des comptes et des rôles, et récupération des identifiants, par la méthode OIDC",
    loopback:
      "Retour après la connexion OIDC, et récupération de la configuration depuis un Provider de type « Service local »",
  },
};
