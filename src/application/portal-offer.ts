import {
  portalStartUrlOf,
  unknownPortalStartUrls,
} from "../domain/portal-tab-session";
import type { ProviderEntry } from "../domain/provider-integration";
import { manualConfigurationOf } from "./manual-provider-refresh";

export interface PortalOfferReads {
  providers(): Promise<readonly ProviderEntry[]>;
  manualIni(): Promise<string | null>;
  dismissed(): Promise<readonly string[]>;
}

export const offeredPortalOf = async (
  url: string | undefined,
  reads: PortalOfferReads,
): Promise<string | null> => {
  if (url === undefined || portalStartUrlOf(url) === null) return null;
  try {
    const [providers, rawIni, dismissed] = await Promise.all([
      reads.providers(),
      reads.manualIni(),
      reads.dismissed(),
    ]);
    return (
      unknownPortalStartUrls(
        [url],
        providers,
        manualConfigurationOf(rawIni ?? ""),
        dismissed,
      )[0] ?? null
    );
  } catch {
    return null;
  }
};
