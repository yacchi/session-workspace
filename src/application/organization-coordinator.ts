import type { RoleCredentialsGateway } from "../domain/identity-center-access";
import { applyOrganizationDocument } from "../domain/organization-apply";
import { parseOrganizationDocument } from "../domain/organization-document";
import {
  sameOrganizationLocation,
  type OrganizationLocation,
} from "../domain/organization-location";
import { sameValue } from "../domain/organization-merge";
import {
  EMPTY_ORGANIZATION_LEDGER,
  EMPTY_ORGANIZATION_RECORD,
  organizationActive,
  organizationPolicyHeld,
  type OrganizationRecord,
  type OrganizationStatus,
} from "../domain/organization-record";
import {
  validateProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { OrganizationObjectReader } from "../infrastructure/organization-bucket-reader";
import type { ChromeStorageOrganizationRepository } from "../infrastructure/organization-repository";
import type {
  OrganizationRequest,
  OrganizationRequestHandler,
  OrganizationResponse,
  OrganizationResponseCode,
} from "../shared/organization-messages";
import { readOrganization } from "./organization-reader";
import {
  persistUiSettingsPatch,
  type UiSettingsStore,
} from "./ui-settings-writer";

export interface OrganizationCoordinatorPorts {
  repository: Pick<
    ChromeStorageOrganizationRepository,
    "read" | "update" | "readManagedDocument" | "readManagedLocation"
  >;
  ui: UiSettingsStore;
  providers: {
    read(): ProviderIntegrationSettings | null;
    save(settings: ProviderIntegrationSettings): Promise<void>;
  };
  roles(providerId: string): RoleCredentialsGateway | null;
  assignedRoles(
    providerId: string,
    accountId: string,
  ): Promise<string[] | null>;
  readObject: OrganizationObjectReader;
  now: () => number;
}

const withoutSetup = (r: OrganizationRecord): OrganizationRecord =>
  r.source === "managed"
    ? { ...r, setup: null, ledger: EMPTY_ORGANIZATION_LEDGER }
    : { ...EMPTY_ORGANIZATION_RECORD, policyLocation: r.policyLocation };

const withPolicyLocation = (
  r: OrganizationRecord,
  next: OrganizationLocation | null,
): OrganizationRecord | null => {
  const { policyLocation: old, setup } = r;
  const clear =
    setup !== null &&
    (next === null
      ? old !== null && sameOrganizationLocation(setup.location, old)
      : !sameOrganizationLocation(setup.location, next));
  const same =
    old === null || next === null
      ? old === next
      : sameOrganizationLocation(old, next);
  return clear || !same
    ? { ...(clear ? withoutSetup(r) : r), policyLocation: next }
    : null;
};

export class OrganizationCoordinator implements OrganizationRequestHandler {
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly ports: OrganizationCoordinatorPorts) {}

  start(): Promise<void> {
    return this.enqueue(async () => {
      if (await this.managed()) return;
      await this.syncPolicyLocation();
      await this.reassertUnlocked();
    });
  }

  refresh(): Promise<void> {
    return this.enqueue(() => this.refreshUnlocked());
  }

  signedIn(providerId: string): Promise<void> {
    return this.enqueue(async () => {
      const record = await this.ports.repository.read();
      if (record.setup?.providerId === providerId) await this.refreshUnlocked();
    });
  }

  reassert(): Promise<void> {
    return this.enqueue(() => this.reassertUnlocked());
  }

  handle(request: OrganizationRequest): Promise<OrganizationResponse> {
    return this.enqueue(async () => {
      let code: OrganizationResponseCode | null;
      try {
        code = await this.handleUnlocked(request);
      } catch {
        code = "FAILED";
      }
      return {
        protocolVersion: 1,
        requestId: request.requestId,
        ok: code === null,
        code,
      };
    });
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const queued = this.queue.then(operation, operation);
    this.queue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }

  private async handleUnlocked(
    request: OrganizationRequest,
  ): Promise<OrganizationResponseCode | null> {
    switch (request.type) {
      case "ORGANIZATION_SET_SETUP":
        return this.setSetup(request.payload);
      case "ORGANIZATION_APPROVE":
        return this.approve(request.payload.checkedAt);
      case "ORGANIZATION_REFRESH":
        await this.refreshUnlocked();
        return null;
      case "ORGANIZATION_FORGET":
        if (organizationPolicyHeld(await this.ports.repository.read()))
          return "MANAGED_BY_POLICY";
        await this.forget();
        return null;
    }
  }

  private async setSetup(
    payload: Extract<
      OrganizationRequest,
      { type: "ORGANIZATION_SET_SETUP" }
    >["payload"],
  ): Promise<OrganizationResponseCode | null> {
    const { providerId, location } = payload;
    const { policyLocation } = await this.ports.repository.read();
    if (
      policyLocation !== null &&
      !sameOrganizationLocation(location, policyLocation)
    )
      return "MANAGED_BY_POLICY";
    const entry = this.ports.providers
      .read()
      ?.providers.find((candidate) => candidate.id === providerId);
    if (
      !(
        entry?.kind === "s3" &&
        entry.enabled &&
        entry.sources.includes("identity-center")
      )
    )
      return "PROVIDER_MISSING";
    await this.ports.repository.update((r) =>
      r.setup !== null && sameOrganizationLocation(r.setup.location, location)
        ? {
            ...r,
            setup: { providerId, location, approved: r.setup.approved },
          }
        : {
            ...withoutSetup(r),
            setup: { providerId, location, approved: false },
          },
    );
    await this.refreshUnlocked();
    return null;
  }

  private async approve(
    checkedAt: number,
  ): Promise<OrganizationResponseCode | null> {
    const record = await this.ports.repository.read();
    const setup = record.setup;
    if (
      record.status !== "awaiting-review" ||
      setup === null ||
      record.checkedAt !== checkedAt
    )
      return "STALE";
    const approved = await this.ports.repository.update((r) => ({
      ...r,
      setup: { ...setup, approved: true },
      status: "applied",
    }));
    await this.apply(approved);
    return null;
  }

  private async managed(): Promise<boolean> {
    const { repository } = this.ports;
    const text = await repository.readManagedDocument();
    if (text === null) {
      if ((await repository.read()).source === "managed")
        await repository.update((r) => ({
          ...r,
          source: null,
          status: null,
          document: null,
        }));
      return false;
    }
    const parsed = parseOrganizationDocument(text);
    const checkedAt = this.ports.now();
    if (!parsed.ok) {
      await repository.update((r) => ({
        ...r,
        source: "managed",
        status:
          parsed.code === "DOCUMENT_NEWER"
            ? "document-newer"
            : "document-invalid",
        checkedAt,
        policyLocation: null,
        document: null,
      }));
      return true;
    }
    const stored = await repository.update((r) => ({
      ...r,
      source: "managed",
      status: "applied",
      checkedAt,
      policyLocation: null,
      document: parsed.document,
    }));
    await this.apply(stored);
    return true;
  }

  private async refreshUnlocked(): Promise<void> {
    if (await this.managed()) return;
    await this.syncPolicyLocation();
    const setup = (await this.ports.repository.read()).setup;
    if (setup === null) return;
    const current = this.ports.providers.read();
    if (current === null) return;
    if (
      !current.providers.some(
        (entry) => entry.kind === "s3" && entry.id === setup.providerId,
      )
    ) {
      await this.forget();
      return;
    }
    const now = this.ports.now();
    const outcome = await readOrganization({
      location: setup.location,
      roles: this.ports.roles(setup.providerId),
      assignedRoles: (accountId) =>
        this.ports.assignedRoles(setup.providerId, accountId),
      readObject: this.ports.readObject,
    });
    const valid = outcome.status === "valid";
    const status: OrganizationStatus = valid
      ? setup.approved
        ? "applied"
        : "awaiting-review"
      : outcome.status;
    const stored = await this.ports.repository.update((r) => ({
      ...r,
      source: "setup",
      checkedAt: now,
      status,
      document: outcome.document,
    }));
    if (stored.status === "applied") await this.apply(stored);
  }

  private async reassertUnlocked(): Promise<void> {
    const record = await this.ports.repository.read();
    if (organizationActive(record)) await this.apply(record);
  }

  private async syncPolicyLocation(): Promise<void> {
    const { repository } = this.ports;
    const next = await repository.readManagedLocation();
    if (withPolicyLocation(await repository.read(), next) === null) return;
    await repository.update((r) => withPolicyLocation(r, next) ?? r);
  }

  private async forget(): Promise<void> {
    await this.ports.repository.update(withoutSetup);
  }

  private async apply(record: OrganizationRecord): Promise<void> {
    const document = record.document;
    if (document === null) return;
    const { settings } = await this.ports.ui.read();
    const current = this.ports.providers.read();
    if (current === null) return;
    const result = applyOrganizationDocument({
      ui: settings,
      providers: current,
      document,
      ledger: record.ledger,
    });
    if (result.providers !== null) {
      if (!validateProviderIntegrationSettings(result.providers))
        throw new Error("ORGANIZATION_PROVIDERS_INVALID");
      await this.ports.providers.save(result.providers);
    }
    const uiWritten =
      Object.keys(result.uiPatch).length === 0 ||
      (await persistUiSettingsPatch(this.ports.ui, result.uiPatch));
    const ledger = uiWritten
      ? result.ledger
      : {
          ...result.ledger,
          settings: record.ledger.settings,
          consoleEnhancements: record.ledger.consoleEnhancements,
          tagRules: record.ledger.tagRules,
        };
    if (
      !(
        sameValue(ledger, record.ledger) &&
        sameValue(result.skipped, record.skipped)
      )
    )
      await this.ports.repository.update((r) => ({
        ...r,
        ledger,
        skipped: result.skipped,
      }));
    if (!uiWritten) throw new Error("ORGANIZATION_UI_WRITE_FAILED");
  }
}
