import {
  MAX_READY_INI_BYTES,
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ConfigurationProvider,
  type ProviderFetchResult,
} from "../domain/configuration-provider";

export class ManualConfigurationProvider implements ConfigurationProvider {
  readonly providerId = "manual";

  constructor(
    private readonly readyIni: () => Promise<string | null>,
    private readonly now: () => number = Date.now,
    private readonly candidateId: () => string = () => crypto.randomUUID(),
  ) {}

  async connect() {
    return { kind: "connected" as const, authRuntime: null };
  }

  async fetchCandidate(): Promise<ProviderFetchResult> {
    const rawIni = await this.readyIni();
    if (rawIni === null || rawIni.length === 0) return { kind: "empty" };
    if (new TextEncoder().encode(rawIni).byteLength > MAX_READY_INI_BYTES)
      return { kind: "failed", code: "CANDIDATE_INVALID" };
    const digestSha256 = await sha256Hex(rawIni);
    return {
      kind: "candidate",
      candidate: {
        schemaVersion: PROVIDER_SCHEMA_VERSION,
        providerId: this.providerId,
        candidateId: this.candidateId(),
        sourceText: rawIni,
        digestSha256,
        providerRevision: digestSha256,
        fetchedAt: this.now(),
      },
    };
  }

  async disconnect(): Promise<void> {}
}
