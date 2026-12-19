import { identityCenterConnectionsOfIni } from "../domain/identity-center-from-config";
import type { ParsedIni } from "../domain/ini";
import {
  type OrganizationLocation,
  sameOrganizationLocation,
  validateOrganizationLocation,
} from "../domain/organization-location";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import { planOrganizationSetup } from "./organization-setup-flow";

export interface IniOrganizationOffer {
  sessionName: string;
  location: OrganizationLocation;
  providerReady: boolean;
}

export const iniOrganizationOffers = (
  manual: ParsedIni | null,
  settings: ProviderIntegrationSettings | null,
): IniOrganizationOffer[] => {
  if (manual === null) return [];
  const offers: IniOrganizationOffer[] = [];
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
      sessionName: connection.sessionName,
      location,
      providerReady,
    });
  }
  return offers;
};
