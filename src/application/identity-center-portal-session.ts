import {
  MAX_PROVIDER_AUTH_LIFETIME_MS,
  type ProviderAuthRuntime,
  type ProviderConnectResult,
  type ProviderCredentialsResult,
} from "../domain/configuration-provider";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticLevel,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  identityCenterMethodOf,
  parsePortalStartUrl,
  parseSignedInUser,
  validateAwsCredentialDeployment,
  type AwsCredentialDeployment,
  type IdentityCenterTransportResult,
  type SignedInUser,
} from "../domain/identity-center-authorization";
import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import type {
  AssignmentsAccess,
  AssignmentsGateway,
  RoleCredentialsAccess,
  RoleCredentialsGateway,
} from "../domain/identity-center-access";
import {
  PORTAL_USER_PATH,
  type IdentityCenterPortalTransport,
  type PortalAssignmentsListing,
} from "../domain/identity-center-portal";
import type { PortalShortcutSession } from "../domain/portal-shortcut";
import type { ProviderAuthRuntimeRepository } from "../infrastructure/provider-auth-runtime-repository";
import { readFetchIdentityCredentials } from "./fetch-identity-credentials";
import type {
  IdentityCenterApprovalBrowser,
  IdentityCenterAuthorizationStatus,
  IdentityCenterFailureCode,
} from "./identity-center-authorization-provider";
import type { AssumeRoleGateway } from "./identity-center-session-issuer";
import type { S3AuthorizationGateway } from "./s3-configuration-provider";
import {
  checkPortalSession,
  signInThroughPortal,
  type PortalSessionCheck,
} from "./portal-sign-in";
import { PortalBreakageWatch } from "./portal-breakage-watch";
import type { PortalEndpoint } from "./portal-breakage-watch";

export interface PortalSessionPorts {
  transport: IdentityCenterPortalTransport;
  listing: PortalAssignmentsListing;
  browser: Pick<IdentityCenterApprovalBrowser, "openApproval">;
  authRuntime: Pick<
    ProviderAuthRuntimeRepository,
    "read" | "clear" | "writeLastFailure" | "readSignedIn" | "writeSignedIn"
  >;
  diagnostics: ProviderDiagnosticsSink;
  fetchIdentity: () => Promise<ResolvedFetchIdentity | null>;
  assumeRole: AssumeRoleGateway | null;
  listsAssignments: boolean;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
}

type DiagnosticDetail = Partial<
  Record<ProviderDiagnosticDetailKey, string | number>
>;

type AccessGate = { ok: true; origin: string } | { ok: false; code: string };

const quietly = async (operation: () => Promise<unknown>): Promise<void> => {
  try {
    await operation();
  } catch {
    return;
  }
};

const usableOrigin = (deployment: AwsCredentialDeployment): string | null => {
  if (
    !validateAwsCredentialDeployment(deployment) ||
    identityCenterMethodOf(deployment) !== "portal-session"
  ) {
    return null;
  }
  return parsePortalStartUrl(deployment.startUrl)?.origin ?? null;
};

export class IdentityCenterPortalSessionProvider
  implements S3AuthorizationGateway, RoleCredentialsGateway, AssignmentsGateway
{
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly origin: string | null;
  private readonly watch: PortalBreakageWatch;
  private statusValue: IdentityCenterAuthorizationStatus;
  private epoch = 0;
  private connecting: Promise<ProviderConnectResult> | null = null;

  constructor(
    readonly providerId: string,
    private readonly deployment: AwsCredentialDeployment,
    private readonly ports: PortalSessionPorts,
  ) {
    this.now = ports.now ?? Date.now;
    this.wait =
      ports.wait ??
      ((ms) =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, ms);
        }));
    this.origin = usableOrigin(deployment);
    this.statusValue = this.idleStatus("idle");
    this.watch = new PortalBreakageWatch(
      ({ endpoint, code }) => {
        void this.record("error", "PORTAL_API_BROKEN", { endpoint, code });
        if (this.connecting === null) {
          this.statusValue = {
            schemaVersion: 1,
            phase: "failure",
            providerId: this.providerId,
            approval: null,
            failureCode: "PORTAL_API_BROKEN",
          };
        }
      },
      () => {
        if (
          this.statusValue.phase === "failure" &&
          this.statusValue.failureCode === "PORTAL_API_BROKEN"
        ) {
          this.statusValue = this.idleStatus("idle");
        }
      },
    );
  }

  status(): IdentityCenterAuthorizationStatus {
    return structuredClone(this.statusValue);
  }

  connect(): Promise<ProviderConnectResult> {
    if (this.connecting === null) {
      this.epoch += 1;
      this.connecting = this.run(this.epoch).finally(() => {
        this.connecting = null;
      });
    }
    return this.connecting;
  }

  async cancel(): Promise<void> {
    this.epoch += 1;
    this.statusValue = this.idleStatus("cancelled");
  }

  async disconnect(): Promise<void> {
    this.epoch += 1;
    this.statusValue = this.idleStatus("idle");
  }

  async credentials(): Promise<ProviderCredentialsResult> {
    const origin = this.origin;
    if (origin === null) {
      return { kind: "denied", code: "AUTH_PROTOCOL_REJECTED" };
    }
    const startedAt = this.now();
    const identity = await this.ports.fetchIdentity();
    if (identity === null) {
      return { kind: "none" };
    }
    const outcome = await readFetchIdentityCredentials({
      identity,
      region: this.deployment.oidcRegion,
      roleCredentials: () =>
        this.observe(
          "portal:federationCredentials",
          this.ports.transport.roleCredentials({
            origin,
            accountId: identity.accountId,
            roleName: identity.roleName,
          }),
        ),
      roleEndpoint: "portal:federationCredentials",
      assumeRole: this.ports.assumeRole,
    });
    if (outcome.ok) {
      return {
        kind: "credentials",
        credentials: {
          accessKeyId: outcome.value.accessKeyId,
          secretAccessKey: outcome.value.secretAccessKey,
          sessionToken: outcome.value.sessionToken,
          expiresAt: outcome.value.expiration,
        },
      };
    }
    await this.record("error", "CREDENTIALS_FAILED", {
      operation: "credentials",
      endpoint: outcome.endpoint,
      code: outcome.code,
      elapsedMs: this.now() - startedAt,
    });
    if (outcome.code === "AUTHORIZATION_EXPIRED") {
      await this.expire();
      return { kind: "expired" };
    }
    if (
      outcome.code === "ACCESS_DENIED" ||
      outcome.code === "PORTAL_API_BROKEN"
    ) {
      return { kind: "denied", code: outcome.code };
    }
    return { kind: "retryable", code: outcome.code };
  }

  async roleCredentialsAccess(): Promise<RoleCredentialsAccess> {
    const gate = await this.gate();
    if (!gate.ok) {
      return gate;
    }
    const origin = gate.origin;
    return {
      ok: true,
      region: this.deployment.oidcRegion,
      read: (request) =>
        this.expiring(
          "portal:federationCredentials",
          this.ports.transport.roleCredentials({
            origin,
            accountId: request.accountId,
            roleName: request.roleName,
            ...(request.signal === undefined ? {} : { signal: request.signal }),
          }),
        ),
    };
  }

  async signedInUser(): Promise<SignedInUser | null> {
    try {
      const stored = (await this.ports.authRuntime.readSignedIn?.()) ?? null;
      if (stored !== null) return stored;
      const epoch = this.epoch;
      const gate = await this.gate();
      if (!gate.ok) return null;
      return await this.readUser(epoch, gate.origin);
    } catch {
      return null;
    }
  }

  async shortcutSession(): Promise<PortalShortcutSession> {
    try {
      const gate = await this.gate();
      if (!gate.ok) {
        return gate.code === "AUTHORIZATION_EXPIRED"
          ? { kind: "signed-out" }
          : { kind: "failed", code: gate.code };
      }
      const result = await this.ports.transport.whoAmI({ origin: gate.origin });
      if (result.ok) {
        return { kind: "signed-in" };
      }
      if (result.code === "AUTHORIZATION_EXPIRED") {
        await this.expire();
        return { kind: "signed-out" };
      }
      return { kind: "failed", code: result.code };
    } catch {
      return { kind: "failed", code: "AUTH_UNREADABLE" };
    }
  }

  async assignmentsAccess(): Promise<AssignmentsAccess> {
    const gate = await this.gate();
    if (!gate.ok) {
      return gate;
    }
    const origin = gate.origin;
    return {
      ok: true,
      region: this.deployment.oidcRegion,
      startUrl: this.deployment.startUrl,
      listAccounts: ({ maxResults, nextToken }) =>
        this.expiring(
          "portal:appInstances",
          this.ports.listing.accounts({ origin, maxResults, nextToken }),
        ),
      listRoles: ({ rolesRef, maxResults, nextToken }) =>
        this.expiring(
          "portal:profiles",
          this.ports.listing.roles({ origin, rolesRef, maxResults, nextToken }),
        ),
    };
  }

  private async run(epoch: number): Promise<ProviderConnectResult> {
    const superseded = (): boolean => epoch !== this.epoch;
    const startedAt = this.now();
    const origin = this.origin;
    if (origin === null) {
      return this.fail(
        superseded,
        "AUTH_PROTOCOL_REJECTED",
        "deployment",
        startedAt,
      );
    }
    if (superseded()) {
      return { kind: "cancelled" };
    }
    this.statusValue = this.idleStatus("preparing");
    const outcome = await signInThroughPortal({
      origin,
      check: () => this.check(origin),
      browser: this.ports.browser,
      now: this.now,
      wait: this.wait,
      cancelled: superseded,
      onAwaiting: (approval) => {
        if (superseded()) {
          return;
        }
        this.statusValue = {
          schemaVersion: 1,
          phase: "awaiting-approval",
          providerId: this.providerId,
          approval: {
            authorizeUrl: approval.authorizeUrl,
            deadline: approval.deadline,
          },
          failureCode: null,
        };
      },
    });
    if (superseded() || outcome.kind === "cancelled") {
      return { kind: "cancelled" };
    }
    if (outcome.kind === "failed") {
      return this.fail(superseded, outcome.code, outcome.endpoint, startedAt);
    }
    const issuedAt = this.now();
    const expiresAt = Math.min(
      outcome.expiresAt ?? Infinity,
      issuedAt + MAX_PROVIDER_AUTH_LIFETIME_MS,
    );
    if (expiresAt <= issuedAt) {
      return this.fail(
        superseded,
        "AUTHORIZATION_EXPIRED",
        "portal:whoAmI",
        startedAt,
      );
    }
    if (superseded()) {
      return { kind: "cancelled" };
    }
    if (outcome.expiresAt === null) {
      await this.record("warn", "PORTAL_WHO_AM_I_UNAVAILABLE", {
        operation: "connect",
      });
      if (superseded()) {
        return { kind: "cancelled" };
      }
    }
    this.statusValue = this.idleStatus("success");
    void this.readUser(epoch, origin);
    const authRuntime: ProviderAuthRuntime = {
      schemaVersion: 1,
      providerId: this.providerId,
      authorizationState: null,
      opaqueToken: null,
      proofKey: null,
      issuedAt,
      expiresAt,
    };
    return { kind: "connected", authRuntime };
  }

  private check(origin: string): Promise<PortalSessionCheck> {
    return checkPortalSession({
      origin,
      whoAmI: (request) => this.ports.transport.whoAmI(request),
      roleCredentials: (request) =>
        this.observe(
          "portal:federationCredentials",
          this.ports.transport.roleCredentials(request),
        ),
      accounts: this.ports.listsAssignments
        ? (request) =>
            this.observe(
              "portal:appInstances",
              this.ports.listing.accounts(request),
            )
        : null,
      fetchIdentity: () => this.ports.fetchIdentity(),
      now: this.now,
    });
  }

  private async fail(
    superseded: () => boolean,
    code: IdentityCenterFailureCode,
    endpoint: string,
    startedAt: number,
  ): Promise<ProviderConnectResult> {
    if (superseded()) {
      return { kind: "cancelled" };
    }
    await quietly(() =>
      this.ports.authRuntime.writeLastFailure({
        schemaVersion: 1,
        providerId: this.providerId,
        code,
        at: this.now(),
      }),
    );
    if (superseded()) {
      return { kind: "cancelled" };
    }
    this.statusValue = {
      schemaVersion: 1,
      phase: "failure",
      providerId: this.providerId,
      approval: null,
      failureCode: code,
    };
    await this.record("error", code, {
      operation: "connect",
      endpoint,
      code,
      elapsedMs: this.now() - startedAt,
    });
    if (superseded()) {
      return { kind: "cancelled" };
    }
    return { kind: "failed", code };
  }

  private async gate(): Promise<AccessGate> {
    const origin = this.origin;
    if (origin === null) {
      return { ok: false, code: "AUTH_PROTOCOL_REJECTED" };
    }
    let stored: ProviderAuthRuntime | null;
    try {
      stored = await this.ports.authRuntime.read();
    } catch {
      return { ok: false, code: "AUTH_UNREADABLE" };
    }
    if (
      stored === null ||
      stored.providerId !== this.providerId ||
      stored.expiresAt <= this.now()
    ) {
      return { ok: false, code: "AUTHORIZATION_EXPIRED" };
    }
    return { ok: true, origin };
  }

  private async readUser(
    epoch: number,
    origin: string,
  ): Promise<SignedInUser | null> {
    let user: SignedInUser | null = null;
    try {
      const result = await this.ports.transport.getJson(
        { origin, path: PORTAL_USER_PATH, query: new URLSearchParams() },
        parseSignedInUser,
      );
      if (epoch !== this.epoch) return null;
      if (result.ok) {
        user = result.value;
      } else {
        await this.record("warn", "PORTAL_USER_UNAVAILABLE", {
          endpoint: "portal:user",
          code: result.code,
        });
      }
    } catch {
      user = null;
    }
    if (epoch !== this.epoch) return null;
    await quietly(
      () => this.ports.authRuntime.writeSignedIn?.(user) ?? Promise.resolve(),
    );
    return user;
  }

  private async observe<T>(
    endpoint: PortalEndpoint,
    pending: Promise<IdentityCenterTransportResult<T>>,
  ): Promise<IdentityCenterTransportResult<T>> {
    return this.watch.observe(endpoint, await pending);
  }

  private async expiring<T>(
    endpoint: PortalEndpoint,
    pending: Promise<IdentityCenterTransportResult<T>>,
  ): Promise<IdentityCenterTransportResult<T>> {
    const result = await this.observe(endpoint, pending);
    if (!result.ok && result.code === "AUTHORIZATION_EXPIRED") {
      await this.expire();
    }
    return result;
  }

  private async expire(): Promise<void> {
    await quietly(() => this.ports.authRuntime.clear());
    await quietly(() =>
      this.ports.authRuntime.writeLastFailure({
        schemaVersion: 1,
        providerId: this.providerId,
        code: "AUTHORIZATION_EXPIRED",
        at: this.now(),
      }),
    );
  }

  private idleStatus(
    phase: "idle" | "cancelled" | "preparing" | "success",
  ): IdentityCenterAuthorizationStatus {
    return {
      schemaVersion: 1,
      phase,
      providerId: this.providerId,
      approval: null,
      failureCode: null,
    };
  }

  private async record(
    level: ProviderDiagnosticLevel,
    code: string,
    detail: DiagnosticDetail,
  ): Promise<void> {
    try {
      await this.ports.diagnostics.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId: this.providerId,
          area: "auth",
          level,
          code,
          detail,
        }),
      );
    } catch {
      return;
    }
  }
}
