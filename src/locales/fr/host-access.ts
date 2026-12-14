import type { HostAccessCopy } from "../en/host-access";

export const hostAccessCopyFr: HostAccessCopy = {
  title: "Accès autorisés",
  intro:
    "Hôtes que Chrome autorise cette extension à atteindre. Les hôtes autorisés plus tard indiquent les Providers qui les utilisent. Un hôte qu'aucun Provider n'utilise peut être retiré.",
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
    s3Object: "Récupération du fichier de configuration (S3)",
    s3RegionProbe:
      "Utilisé par d'anciennes versions pour trouver la région d'un compartiment, plus utilisé aujourd'hui",
    sts: "AssumeRole pour les chaînes de rôles (STS)",
    stsGlobal:
      "Solution de repli lorsque le STS régional est injoignable (STS global)",
    portal: "Emprunt des identifiants de rôle à la session du portail d'accès",
    oidc: "Connexion par la méthode OIDC",
    ssoPortal: "Comptes, rôles et identifiants par la méthode OIDC",
    loopback:
      "Capture de la redirection de connexion OIDC et service local natif",
  },
};
