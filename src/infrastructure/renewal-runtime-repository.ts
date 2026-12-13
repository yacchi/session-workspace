import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  emptyRenewalRuntime,
  migrateRenewalRuntimeState,
  validateRenewalRuntimeState,
  type RenewalRowKind,
  type RenewalRuntimeState,
} from "../domain/renewal";
import type { LocalOnlyArea } from "./storage-areas";

const KEY = "session.renewalRuntime";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
export interface RenewalRuntimeRepository {
  read(): Promise<RenewalRuntimeState>;
  write(value: RenewalRuntimeState): Promise<void>;
}
export class ChromeStorageRenewalRuntimeRepository
  implements RenewalRuntimeRepository
{
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.session,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}
  async read(): Promise<RenewalRuntimeState> {
    try {
      const value = (await this.area.get(KEY))[KEY];
      const migrated = migrateRenewalRuntimeState(value, (kind) =>
        this.reportDropped(kind),
      );
      return migrated ? clone(migrated) : emptyRenewalRuntime();
    } catch {
      return emptyRenewalRuntime();
    }
  }
  private reportDropped(kind: RenewalRowKind): void {
    void this.diagnostics
      ?.append(
        createProviderDiagnosticEvent({
          at: Date.now(),
          providerId: "renewal",
          area: "storage",
          level: "error",
          code: "RENEWAL_RUNTIME_ROW_DROPPED",
          detail: { code: kind },
        }),
      )
      .catch(() => undefined);
  }
  async write(value: RenewalRuntimeState): Promise<void> {
    if (!validateRenewalRuntimeState(value))
      throw new Error("RENEWAL_RUNTIME_INVALID");
    await this.area.set({ [KEY]: clone(value) });
  }
}
