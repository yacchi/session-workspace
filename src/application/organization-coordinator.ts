import type { RoleCredentialsGateway } from "../domain/identity-center-access";
import { applyOrganizationDocument } from "../domain/organization-apply";
import type { IdentityCenterAssignments } from "../domain/identity-center-assignments";
import {
  parseOrganizationDocument,
  type OrganizationDocument,
} from "../domain/organization-document";
import {
  discoveredOrganizationLocation,
  sameOrganizationBucket,
  sameOrganizationLocation,
  type OrganizationLocation,
} from "../domain/organization-location";
import { sameValue } from "../domain/organization-merge";
import {
  resolveRolePatterns,
  roleMatchesPattern,
} from "../domain/fetch-identity-pattern";
import { canonicalStartUrl } from "../domain/identity-center-authorization";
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
import {
  MAX_CHECKED_ROLES,
  type OrganizationActionRequest,
  type OrganizationCheck,
  type OrganizationCheckCode,
  type OrganizationCheckRequest,
  type OrganizationCheckResponse,
  type OrganizationRequest,
  type OrganizationRequestHandler,
  type OrganizationResponse,
  type OrganizationResponseCode,
} from "../shared/organization-messages";
import {
  readOrganization,
  type OrganizationReadOutcome,
} from "./organization-reader";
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
    fresh?: boolean,
  ): Promise<string[] | null>;
  readObject: OrganizationObjectReader;
  now: () => number;
}

const withDiscoveryOf = (
  from: OrganizationRecord,
  to: OrganizationRecord,
): OrganizationRecord => {
  const next: OrganizationRecord = { ...to };
  if (from.discovered !== undefined) next.discovered = from.discovered;
  if (from.declined !== undefined) next.declined = from.declined;
  return next;
};

const MAX_DECLINED_LOCATIONS = 20;

const withoutDeclined = (
  r: OrganizationRecord,
  location: OrganizationLocation,
): OrganizationRecord =>
  r.declined === undefined
    ? r
    : {
        ...r,
        declined: r.declined.filter(
          (held) => !sameOrganizationBucket(held, location),
        ),
      };

const withDeclined = (
  r: OrganizationRecord,
  location: OrganizationLocation,
): OrganizationRecord => ({
  ...r,
  declined: [...(withoutDeclined(r, location).declined ?? []), location].slice(
    -MAX_DECLINED_LOCATIONS,
  ),
});

const withoutSetup = (r: OrganizationRecord): OrganizationRecord =>
  r.source === "managed"
    ? { ...r, setup: null, ledger: EMPTY_ORGANIZATION_LEDGER }
    : withDiscoveryOf(r, {
        ...EMPTY_ORGANIZATION_RECORD,
        policyLocation: r.policyLocation,
      });

const withDiscovered = (
  r: OrganizationRecord,
  deployment: { startUrl: string; oidcRegion: string },
  found: OrganizationLocation | null,
): OrganizationRecord | null => {
  const previous = r.discovered ?? [];
  const ofConnection = (location: OrganizationLocation): boolean =>
    location.startUrl === deployment.startUrl &&
    location.region === deployment.oidcRegion;
  const index = previous.findIndex(ofConnection);
  const next =
    found === null
      ? previous.filter((location) => !ofConnection(location))
      : index === -1
        ? [...previous, found]
        : previous.map((location, i) => (i === index ? found : location));
  return sameValue(previous, next) ? null : { ...r, discovered: next };
};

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

  assignmentsFetched(
    providerId: string,
    assignments: IdentityCenterAssignments,
  ): Promise<void> {
    return this.enqueue(() => this.discoverUnlocked(providerId, assignments));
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

  check(request: OrganizationCheckRequest): Promise<OrganizationCheckResponse> {
    const { requestId } = request;
    return this.checkOrganization(request.payload).then(
      (outcome): OrganizationCheckResponse =>
        outcome.ok
          ? {
              protocolVersion: 1,
              requestId,
              ok: true,
              code: null,
              check: outcome.check,
            }
          : { protocolVersion: 1, requestId, ok: false, code: outcome.code },
      (): OrganizationCheckResponse => ({
        protocolVersion: 1,
        requestId,
        ok: false,
        code: "FAILED",
      }),
    );
  }

  handle(request: OrganizationActionRequest): Promise<OrganizationResponse> {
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
    request: OrganizationActionRequest,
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
        await this.ports.repository.update((r) =>
          r.setup === null
            ? withoutSetup(r)
            : withDeclined(withoutSetup(r), r.setup.location),
        );
        return null;
      case "ORGANIZATION_DECLINE":
        await this.ports.repository.update((r) =>
          withDeclined(r, request.payload.location),
        );
        return null;
    }
  }

  private async checkOrganization(
    payload: OrganizationCheckRequest["payload"],
  ): Promise<
    | { ok: true; check: OrganizationCheck }
    | { ok: false; code: OrganizationCheckCode }
  > {
    const { location, providerId } = payload;
    const entry = this.ports.providers
      .read()
      ?.providers.find((candidate) => candidate.id === providerId);
    if (
      !(
        entry?.kind === "s3" &&
        entry.sources.includes("identity-center") &&
        canonicalStartUrl(entry.awsDeployment.startUrl) ===
          canonicalStartUrl(location.startUrl) &&
        entry.awsDeployment.oidcRegion === location.region
      )
    )
      return { ok: false, code: "PROVIDER_MISSING" };
    const roles = this.ports.roles(providerId);
    const access = roles === null ? null : await roles.roleCredentialsAccess();
    if (roles === null || access === null || !access.ok)
      return { ok: false, code: "NOT_SIGNED_IN" };
    const assigned = await this.ports.assignedRoles(
      providerId,
      location.accountId,
      true,
    );
    if (assigned === null) return { ok: false, code: "ASSIGNMENTS_UNREADABLE" };
    const assignedNames = [...new Set(assigned)].sort();

    const patterns = location.rolePatterns.map((pattern) => ({
      pattern,
      matches: assignedNames.filter((role) =>
        roleMatchesPattern(pattern, role),
      ),
    }));
    const matched = [...new Set(patterns.flatMap(({ matches }) => matches))];
    const resolution = resolveRolePatterns(
      location.rolePatterns,
      assignedNames,
    );

    const reads: OrganizationCheck["reads"] = [];
    const documents = new Map<string, OrganizationDocument>();
    for (const roleName of matched.slice(0, MAX_CHECKED_ROLES)) {
      const outcome = await readOrganization({
        location: { ...location, rolePatterns: [roleName] },
        roles,
        assignedRoles: async () => assignedNames,
        readObject: this.ports.readObject,
      }).catch(
        (): OrganizationReadOutcome => ({
          status: "unreadable",
          document: null,
        }),
      );
      reads.push({ roleName, status: outcome.status });
      if (outcome.document !== null) documents.set(roleName, outcome.document);
    }

    const selectedRole =
      resolution.kind === "resolved" ? resolution.roleName : null;
    const fallback = reads.find((read) => documents.has(read.roleName));
    const document =
      selectedRole !== null
        ? (documents.get(selectedRole) ?? null)
        : fallback !== undefined
          ? (documents.get(fallback.roleName) ?? null)
          : null;
    return {
      ok: true,
      check: {
        patterns,
        selected: resolution.kind,
        selectedRole,
        reads,
        truncated: matched.length > MAX_CHECKED_ROLES,
        document,
      },
    };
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
      withoutDeclined(
        r.setup !== null && sameOrganizationLocation(r.setup.location, location)
          ? {
              ...r,
              setup: { providerId, location, approved: r.setup.approved },
            }
          : {
              ...withoutSetup(r),
              setup: { providerId, location, approved: false },
            },
        location,
      ),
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
      checkedAt:
        status === "awaiting-review" &&
        r.status === status &&
        sameValue(r.document, outcome.document)
          ? r.checkedAt
          : now,
      status,
      document: outcome.document,
    }));
    if (stored.status === "applied") await this.apply(stored);
  }

  private async discoverUnlocked(
    providerId: string,
    assignments: IdentityCenterAssignments,
  ): Promise<void> {
    const entry = this.ports.providers
      .read()
      ?.providers.find((candidate) => candidate.id === providerId);
    if (!(entry?.kind === "s3" && entry.sources.includes("identity-center")))
      return;
    const deployment = {
      startUrl: entry.awsDeployment.startUrl,
      oidcRegion: entry.awsDeployment.oidcRegion,
    };
    if (
      assignments.startUrl !== deployment.startUrl ||
      assignments.region !== deployment.oidcRegion
    )
      return;
    const found = discoveredOrganizationLocation(assignments, deployment);
    const { repository } = this.ports;
    if (withDiscovered(await repository.read(), deployment, found) === null)
      return;
    await repository.update((r) => withDiscovered(r, deployment, found) ?? r);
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
      setupProviderId: record.setup?.providerId ?? null,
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
