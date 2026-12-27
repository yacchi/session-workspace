import { identityCenterConnectionsOfIni } from "../domain/identity-center-from-config";
import type { ParsedIni } from "../domain/ini";
import {
  type OrganizationLocation,
  sameOrganizationBucket,
  sameOrganizationLocation,
  validateOrganizationLocation,
} from "../domain/organization-location";
import type { OrganizationRecord } from "../domain/organization-record";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import { planOrganizationSetup } from "./organization-setup-flow";

export type OrganizationOffer =
  | {
      origin: "ini";
      sessionName: string;
      location: OrganizationLocation;
      providerReady: boolean;
    }
  | {
      origin: "discovered";
      sessionName: null;
      location: OrganizationLocation;
      providerReady: true;
    };

export const iniOrganizationOffers = (
  manual: ParsedIni | null,
  settings: ProviderIntegrationSettings | null,
): OrganizationOffer[] => {
  if (manual === null) return [];
  const offers: OrganizationOffer[] = [];
  for (const connection of identityCenterConnectionsOfIni(manual)) {
    const { s3 } = connection;
    if (s3.kind !== "organization") continue;
    const location = {
      startUrl: connection.deployment.startUrl,
      region: connection.deployment.oidcRegion,
      accountId: s3.accountId,
      rolePatterns: s3.rolePatterns,
    };
    if (!validateOrganizationLocation(location)) continue;
    if (
      offers.some((offer) => sameOrganizationLocation(offer.location, location))
    )
      continue;
    const providerReady =
      settings !== null &&
      planOrganizationSetup(settings, location).kind === "existing";
    offers.push({
      origin: "ini",
      sessionName: connection.sessionName,
      location,
      providerReady,
    });
  }
  return offers;
};

export const discoveredOrganizationOffers = (
  record: OrganizationRecord,
  settings: ProviderIntegrationSettings | null,
  iniOffers: readonly OrganizationOffer[],
): OrganizationOffer[] => {
  if (
    settings === null ||
    record.discovered === undefined ||
    record.setup !== null ||
    record.source === "managed" ||
    record.policyLocation !== null
  )
    return [];
  const offers: OrganizationOffer[] = [];
  for (const location of record.discovered) {
    if (
      iniOffers.some((offer) =>
        sameOrganizationBucket(offer.location, location),
      )
    )
      continue;
    if (planOrganizationSetup(settings, location).kind !== "existing") continue;
    offers.push({
      origin: "discovered",
      sessionName: null,
      location,
      providerReady: true,
    });
  }
  return offers;
};
