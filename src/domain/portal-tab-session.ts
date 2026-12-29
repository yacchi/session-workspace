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
import { formatIni, type ParsedIni } from "./ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
} from "./provider-integration";

export const portalDeploymentOf = (url: string) => {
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

export const isAutomaticPortalName = (
  name: string,
  startUrl: string,
): boolean => {
  const { host, hostname } = new URL(startUrl);
  if (name === host) return true;
  if (parsePortalStartUrl(startUrl) === null) return false;
  const base = hostname.split(".")[0];
  return (
    name === base ||
    (name.startsWith(`${base}-`) && /^\d+$/.test(name.slice(base.length + 1)))
  );
};

export const portalSessionName = (
  startUrl: string,
  providers: readonly ProviderEntry[],
  manual: ParsedIni | null,
): string => {
  const base = new URL(startUrl).hostname.split(".")[0];
  const taken = new Set<string>();
  for (const section of manual?.sections ?? [])
    if (section.type === "sso-session") taken.add(section.name);
  for (const entry of providers) {
    taken.add(entry.name);
    if (entry.kind === "s3" && entry.derivedFrom !== null)
      taken.add(entry.derivedFrom);
  }
  let name = base;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
  return name;
};

export const portalSessionIni = (
  name: string,
  startUrl: string,
  region: string,
): string =>
  formatIni({
    profiles: [],
    sections: [
      {
        type: "sso-session",
        name,
        values:
          parsePortalStartUrl(startUrl) === null
            ? { sso_start_url: startUrl, sso_region: region }
            : { sso_start_url: startUrl },
        subsections: {},
        order: 0,
        line: 0,
      },
    ],
  });
