import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  emptyRenewalOperationState,
  migrateRenewalOperationState,
  validateRenewalOperationState,
  type RenewalOperationState,
  type RenewalRowKind,
} from "../domain/renewal";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "renewal.operations";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface RenewalOperationRepository {
  read(): Promise<RenewalOperationState>;
  write(state: RenewalOperationState): Promise<void>;
}

export class ChromeStorageRenewalOperationRepository
  implements RenewalOperationRepository
{
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.session,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}

  async read(): Promise<RenewalOperationState> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      const migrated = migrateRenewalOperationState(value, (kind) =>
        this.reportDropped(kind),
      );
      return migrated ? clone(migrated) : emptyRenewalOperationState();
    } catch {
      return emptyRenewalOperationState();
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
          code: "RENEWAL_OPERATION_ROW_DROPPED",
          detail: { code: kind },
        }),
      )
      .catch(() => undefined);
  }

  async write(state: RenewalOperationState): Promise<void> {
    if (!validateRenewalOperationState(state))
      throw new Error("Invalid renewal operation state");
    await this.area.set({ [STORAGE_KEY]: clone(state) });
  }
}
