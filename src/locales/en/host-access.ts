export const hostAccessCopyEn = {
  title: "Granted access",
  intro:
    "The hosts Chrome allows this extension to reach. Hosts granted later show the providers that use them. You can remove a host that no provider uses.",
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
    s3Object: "Fetching the configuration file from S3",
    s3RegionProbe:
      "Used by earlier versions to find a bucket's region (no longer used)",
    sts: "Assuming roles in a role chain (STS AssumeRole)",
    stsGlobal: "Global STS, used when the regional STS cannot be reached",
    portal: "Getting role credentials with the AWS access portal session",
    oidc: "Signing in with the OIDC method",
    ssoPortal:
      "Listing accounts and roles, and getting credentials, with the OIDC method",
    loopback:
      "Returning from the OIDC sign-in, and fetching the configuration from a Local service provider",
  },
};

export type HostAccessCopy = typeof hostAccessCopyEn;
