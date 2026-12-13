import {
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ProviderFetchResult,
} from "../domain/configuration-provider";
import { DIAGNOSTIC_ERROR_CATEGORIES } from "../domain/diagnostic-error-category";
import {
  PROJECT_PROVIDER_ID,
  PROJECT_SIGNED_OUT_CODE,
} from "../domain/project-entry";
import {
  projectListingOf,
  projectListingText,
} from "../domain/project-listing";
import {
  readConnectedAccounts,
  type ConnectedAccountsRead,
} from "../infrastructure/connected-accounts";
import type {
  ProviderConnectionAuthorization,
  ProviderSourceFetcher,
} from "./connection-configuration-provider";

export const PROJECT_LISTING_AUTHORIZATION: ProviderConnectionAuthorization = {
  connect: async () => ({ kind: "connected", authRuntime: null }),
  disconnect: async () => {},
};

const unavailableCode = (status: string): string => {
  if (status === "404") return PROJECT_SIGNED_OUT_CODE;
  if (status === "aborted") return "TIMEOUT";
  if ((DIAGNOSTIC_ERROR_CATEGORIES as readonly string[]).includes(status))
    return "PROVIDER_UNAVAILABLE";
  if (/^\d+$/.test(status)) return "STATUS_REJECTED";
  if (status === "RESPONSE_TOO_LARGE") return "CONTENT_LENGTH_REJECTED";
  return "RESPONSE_INVALID";
};

export class ProjectListingSource implements ProviderSourceFetcher {
  readonly sourceKind = "project" as const;

  constructor(
    private readonly providerId: string,
    private readonly read: () => Promise<ConnectedAccountsRead> = () =>
      readConnectedAccounts(),
    private readonly now: () => number = Date.now,
  ) {}

  async fetch(): Promise<ProviderFetchResult> {
    let result: ConnectedAccountsRead;
    try {
      result = await this.read();
    } catch {
      return { kind: "failed", code: "PROVIDER_UNAVAILABLE" };
    }
    if (result.kind === "unavailable")
      return { kind: "failed", code: unavailableCode(result.status) };
    const listing = projectListingOf(result.roles);
    const sourceText = projectListingText(listing);
    const digestSha256 = await sha256Hex(sourceText);
    const fetchedAt = this.now();
    return {
      kind: "candidate",
      candidate: {
        schemaVersion: PROVIDER_SCHEMA_VERSION,
        providerId: this.providerId,
        candidateId: `project:${digestSha256.slice(0, 32)}:${fetchedAt}`,
        sourceText,
        digestSha256,
        providerRevision: `${PROJECT_PROVIDER_ID}:${digestSha256.slice(0, 32)}`,
        fetchedAt,
        sourceIdentity: { kind: "project" },
      },
    };
  }
}
