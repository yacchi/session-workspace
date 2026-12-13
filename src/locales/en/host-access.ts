export const hostAccessCopyEn = {
  title: "Granted access",
  intro:
    "The hosts Chrome lets this extension reach. Hosts granted later name the providers that use them; a host no provider uses can be removed.",
  installTime: "Granted at install",
  optional: "Granted later",
  hostHeader: "Host",
  purposeHeader: "Purpose",
  usedByHeader: "Used by",
  unused: "Not used",
  remove: "Remove",
  none: "None",
  unreadable: "Could not read the granted access.",
  purpose: {
    console:
      "Role switching in the Console, reading the session list, and features on Console tabs",
    signin: "Signing in to the Console (federation) and the sign-in pages",
    sessionChooser: "The multi-session chooser",
    switchRole: "The switch-role page",
    s3Object: "Fetching the configuration file (S3)",
    s3RegionProbe:
      "Used by earlier versions to find a bucket's region; no longer used",
    sts: "AssumeRole for role chains (STS)",
    stsGlobal: "Fallback when the regional STS is unreachable (global STS)",
    portal: "Borrowing role credentials from the access portal session",
    oidc: "Signing in with the OIDC method",
    ssoPortal: "Accounts, roles and credentials with the OIDC method",
    loopback:
      "Catching the OIDC sign-in redirect, and the native local service",
  },
};

export type HostAccessCopy = typeof hostAccessCopyEn;
