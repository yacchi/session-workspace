import { parsePortalStartUrl } from "./identity-center-authorization";
import {
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
} from "./identity-center-from-config";
import { formatIni, isEmittableIniName, parseIni, type ParsedIni } from "./ini";
import { appendIniSections } from "./ini-text-edit";
import {
  MAX_PROVIDER_NAME_LENGTH,
  type ProviderEntry,
} from "./provider-integration";

const portalDeploymentOf = (url: string) => {
  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return null;
  }
  const portal = parsePortalStartUrl(origin);
  return portal === null
    ? null
    : {
        kind: "identity-center" as const,
        startUrl: portal.origin,
        oidcRegion: portal.region,
      };
};

export const portalStartUrlOf = (url: string): string | null =>
  portalDeploymentOf(url)?.startUrl ?? null;

export const unknownPortalStartUrls = (
  tabUrls: readonly string[],
  providers: readonly ProviderEntry[],
  manual: ParsedIni | null,
  dismissed: readonly string[],
): string[] => {
  const known = [
    ...(manual === null ? [] : identityCenterConnectionsOfIni(manual)).map(
      (connection) => connection.deployment,
    ),
    ...providers.flatMap((entry) =>
      entry.kind === "s3" ? [entry.awsDeployment] : [],
    ),
  ];
  const found: string[] = [];
  for (const url of tabUrls) {
    const deployment = portalDeploymentOf(url);
    if (
      deployment !== null &&
      !found.includes(deployment.startUrl) &&
      !dismissed.includes(deployment.startUrl) &&
      !known.some((other) =>
        sameIdentityCenterConnection(other, {
          ...deployment,
          oidcRegion: other.oidcRegion,
        }),
      )
    )
      found.push(deployment.startUrl);
  }
  return found;
};

export type PortalSessionNameProblem = "empty" | "unusable" | "taken";

export const portalSessionNameProblem = (
  name: string,
  providers: readonly ProviderEntry[],
  manual: ParsedIni | null,
): PortalSessionNameProblem | null => {
  if (name === "") return "empty";
  if (!isEmittableIniName(name) || name.length > MAX_PROVIDER_NAME_LENGTH)
    return "unusable";
  const taken =
    (manual?.sections ?? []).some(
      (section) => section.type === "sso-session" && section.name === name,
    ) ||
    providers.some(
      (entry) =>
        entry.name === name ||
        (entry.kind === "s3" && entry.derivedFrom === name),
    );
  return taken ? "taken" : null;
};

export const appendPortalSession = (
  raw: string,
  name: string,
  startUrl: string,
): string | null => {
  const text = appendIniSections(
    raw,
    formatIni({
      profiles: [],
      sections: [
        {
          type: "sso-session",
          name,
          values: { sso_start_url: startUrl },
          subsections: {},
          order: 0,
          line: 0,
        },
      ],
    }),
  );
  let written: ParsedIni;
  try {
    written = parseIni(text, "tolerant", { allowNoProfiles: true });
  } catch {
    return null;
  }
  const deployment = portalDeploymentOf(startUrl);
  const added = identityCenterConnectionsOfIni(written).filter(
    (connection) => connection.sessionName === name,
  );
  return deployment !== null &&
    added.length === 1 &&
    sameIdentityCenterConnection(added[0].deployment, deployment)
    ? text
    : null;
};
