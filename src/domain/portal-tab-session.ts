import {
  addableConnections,
  pendingIniProviders,
} from "./derived-identity-center-providers";
import {
  parsePortalStartUrl,
  type AwsCredentialDeployment,
} from "./identity-center-authorization";
import {
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
} from "./identity-center-from-config";
import { formatIni, isEmittableIniName, parseIni, type ParsedIni } from "./ini";
import { appendIniSections } from "./ini-text-edit";
import {
  MAX_PROVIDER_NAME_LENGTH,
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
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

export interface PortalOffer {
  startUrl: string;
  sessionName: string | null;
}

export const offeredPortals = (
  tabUrls: readonly string[],
  providers: readonly ProviderEntry[],
  manual: ParsedIni | null,
  dismissed: readonly string[],
): PortalOffer[] => {
  const settings = {
    schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
    providers: [...providers],
  };
  const sessions =
    manual === null ? [] : identityCenterConnectionsOfIni(manual);
  const pending = pendingIniProviders(settings, manual);
  const addable = addableConnections(settings, manual);
  const provided = providers.flatMap((entry) =>
    entry.kind === "s3" ? [entry.awsDeployment] : [],
  );
  const found: PortalOffer[] = [];
  for (const url of tabUrls) {
    const deployment = portalDeploymentOf(url);
    if (
      deployment === null ||
      found.some((offer) => offer.startUrl === deployment.startUrl) ||
      dismissed.includes(deployment.startUrl)
    )
      continue;
    const serves = (other: AwsCredentialDeployment): boolean =>
      sameIdentityCenterConnection(other, {
        ...deployment,
        oidcRegion: other.oidcRegion,
      });
    if (
      provided.some(serves) ||
      pending.some((connection) => serves(connection.deployment))
    )
      continue;
    const session = addable.find((connection) => serves(connection.deployment));
    if (session !== undefined)
      found.push({
        startUrl: deployment.startUrl,
        sessionName: session.sessionName,
      });
    else if (!sessions.some((connection) => serves(connection.deployment)))
      found.push({ startUrl: deployment.startUrl, sessionName: null });
  }
  return found;
};

const PORTAL_LINK_PREFIX = "#providers?portal=";

export const portalOfferLink = (startUrl: string): string =>
  `options.html${PORTAL_LINK_PREFIX}${encodeURIComponent(startUrl)}`;

export const requestedPortalOf = (hash: string): string | null => {
  if (!hash.startsWith(PORTAL_LINK_PREFIX)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(hash.slice(PORTAL_LINK_PREFIX.length));
  } catch {
    return null;
  }
  const portal = parsePortalStartUrl(decoded);
  return portal === null || portal.origin !== decoded ? null : portal.origin;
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
