import type {
  ProviderAuthRuntime,
  ProviderConnectResult,
  ProviderCredentialsResult,
} from "../domain/configuration-provider";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  IC_ACCESS_TOKEN_MARGIN_MS,
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  IDENTITY_CENTER_CLIENT_NAME,
  IDENTITY_CENTER_REDIRECT_URI,
  createIdentityCenterAuthRuntime,
  validateAwsCredentialDeployment,
  type AwsCredentialDeployment,
  type CreateTokenResponse,
  type IdentityCenterCallback,
  type IdentityCenterProtocolTransport,
  type IdentityCenterTransportCode,
  type OidcClientRejection,
  type SignedInUser,
} from "../domain/identity-center-authorization";
import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import {
  ProviderAuthReadError,
  type ProviderAccessToken,
  type ProviderAuthRuntimeRepository,
} from "../infrastructure/provider-auth-runtime-repository";
import type {
  IdentityCenterAuthorizationStore,
  PendingIdentityCenterAuthorization,
} from "../infrastructure/identity-center-authorization-store";
import type { IdentityCenterRedirectCapture } from "../infrastructure/identity-center-redirect-capture";
import {
  readFetchIdentityCredentials,
  type FetchIdentityOutcome,
} from "./fetch-identity-credentials";
import type { IdentityCenterPendingAuthorizationPort } from "./identity-center-pending-authorization";
import type { AssumeRoleGateway } from "./identity-center-session-issuer";
import type { S3AuthorizationGateway } from "./s3-configuration-provider";

export interface IdentityCenterApprovalBrowser {
  openApproval(url: string): Promise<boolean>;
}

export type IdentityCenterFailureCode =
  | IdentityCenterTransportCode
  | "AUTH_PROTOCOL_REJECTED"
  | "RUNTIME_INVALID"
  | "PERMISSION_DENIED"
  | "PORTAL_SIGN_IN_TIMEOUT"
  | "PORTAL_WINDOW_REFUSED";

export interface IdentityCenterApproval {
  authorizeUrl: string;
  deadline: number;
}

export interface IdentityCenterAuthorizationPorts {
  clients: Pick<
    IdentityCenterAuthorizationStore,
    "readClient" | "writeClient" | "clearClient"
  >;
  pending: IdentityCenterPendingAuthorizationPort;
  redirect: Pick<IdentityCenterRedirectCapture, "ensure">;
}

export type IdentityCenterAuthorizationStatus =
  | {
      schemaVersion: 1;
      phase: "idle" | "cancelled" | "preparing" | "success";
      providerId: string;
      approval: IdentityCenterApproval | null;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "awaiting-approval";
      providerId: string;
      approval: IdentityCenterApproval;
      failureCode: null;
    }
  | {
      schemaVersion: 1;
      phase: "failure";
      providerId: string;
      approval: null;
      failureCode: IdentityCenterFailureCode;
    };

const validProviderId = (value: string): boolean =>
  /^[a-z][a-z0-9-]{0,79}$/.test(value);

const endpointHost = (value: string): string => {
  try {
    return new URL(value).host;
  } catch {
    return "";
  }
};

export type IdentityCenterAccessToken =
  | { ok: true; accessToken: string; region: string; startUrl: string }
  | { ok: false; code: string };

export interface IdentityCenterAccessTokenGateway {
  accessToken(): Promise<IdentityCenterAccessToken>;
}

export class IdentityCenterAuthorizationProvider
  implements S3AuthorizationGateway, IdentityCenterAccessTokenGateway
{
  private operationEpoch = 0;
  private mutationTail: Promise<void> = Promise.resolve();
  private statusValue: IdentityCenterAuthorizationStatus;
  private startedAt = 0;
  private minted: ProviderAccessToken | null = null;

  constructor(
    readonly providerId: string,
    private readonly deployment: AwsCredentialDeployment,
    private readonly browser: IdentityCenterApprovalBrowser,
    private readonly transport: IdentityCenterProtocolTransport,
    private readonly authRuntime: ProviderAuthRuntimeRepository,
    private readonly diagnostics: ProviderDiagnosticsSink,
    private readonly authorization: IdentityCenterAuthorizationPorts,
    private readonly fetchIdentity: () => Promise<ResolvedFetchIdentity | null> = async () =>
      null,
    private readonly assumeRole: AssumeRoleGateway | null = null,
    private readonly now: () => number = Date.now,
  ) {
    this.statusValue = {
      schemaVersion: 1,
      phase: "idle",
      providerId,
      approval: null,
      failureCode: null,
    };
  }

  private async readCredentials(
    region: string,
    accessToken: string,
  ): Promise<FetchIdentityOutcome | null> {
    const identity = await this.fetchIdentity();
    if (identity === null) return null;
    return readFetchIdentityCredentials({
      identity,
      region,
      roleCredentials: () =>
        this.transport.getRoleCredentials({
          region,
          accessToken,
          accountId: identity.accountId,
          roleName: identity.roleName,
        }),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: this.assumeRole,
    });
  }

  status(): IdentityCenterAuthorizationStatus {
    return structuredClone(this.statusValue);
  }

  connect(): Promise<ProviderConnectResult> {
    return this.serialize(() => this.connectMutation());
  }

  finishAuthorization(
    pending: PendingIdentityCenterAuthorization,
    callback: IdentityCenterCallback,
  ): Promise<ProviderConnectResult> {
    return this.serialize(() => this.finishMutation(pending, callback));
  }

  private async connectMutation(): Promise<ProviderConnectResult> {
    this.startedAt = this.now();
    const epoch = ++this.operationEpoch;
    if (
      !validProviderId(this.providerId) ||
      !validateAwsCredentialDeployment(this.deployment)
    ) {
      return this.fail("AUTH_PROTOCOL_REJECTED", "deployment");
    }
    const deployment = this.deployment;
    const region = deployment.oidcRegion;
    const startUrl = deployment.startUrl;
    await this.phase("preparing");
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    const ensured = await this.authorization.redirect.ensure();
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    if (!ensured) {
      return this.fail("PERMISSION_DENIED", "redirect:ensure");
    }
    const stored = await this.authorization.clients.readClient(
      region,
      startUrl,
    );
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    let client = stored;
    if (
      client === null ||
      client.redirectUri !== IDENTITY_CENTER_REDIRECT_URI ||
      client.clientSecretExpiresAt * 1_000 <=
        this.now() + IDENTITY_CENTER_AUTHORIZATION_TTL_MS
    ) {
      if (client !== null) {
        await this.authorization.clients.clearClient(region, startUrl);
        if (epoch !== this.operationEpoch) {
          return this.cancelled();
        }
      }
      const registration = await this.transport.registerClient({
        region,
        clientName: IDENTITY_CENTER_CLIENT_NAME,
        issuerUrl: startUrl,
        redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      });
      if (epoch !== this.operationEpoch) {
        return this.cancelled();
      }
      if (!registration.ok) {
        return this.fail(
          registration.code,
          "oidc:registerClient",
          registration.oidcError,
        );
      }
      client = {
        schemaVersion: 1,
        region,
        issuerUrl: startUrl,
        redirectUri: IDENTITY_CENTER_REDIRECT_URI,
        clientId: registration.value.clientId,
        clientSecret: registration.value.clientSecret,
        clientSecretExpiresAt: registration.value.clientSecretExpiresAt,
      };
      await this.authorization.clients
        .writeClient(client)
        .catch(() => undefined);
      if (epoch !== this.operationEpoch) {
        return this.cancelled();
      }
    }
    const begun = await this.authorization.pending.begin({
      providerId: this.providerId,
      region,
      issuerUrl: startUrl,
      clientId: client.clientId,
      clientSecret: client.clientSecret,
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
    });
    if (epoch !== this.operationEpoch) {
      if (begun.ok) {
        await this.authorization.pending.abandon(this.providerId);
      }
      return this.cancelled();
    }
    if (!begun.ok) {
      return this.fail("RUNTIME_INVALID", "pending:begin");
    }
    const { authorizeUrl, deadline } = begun;
    this.statusValue = {
      schemaVersion: 1,
      phase: "awaiting-approval",
      providerId: this.providerId,
      approval: { authorizeUrl, deadline },
      failureCode: null,
    };
    await this.record("info", "PHASE_AWAITING_APPROVAL", {
      phase: "awaiting-approval",
      host: endpointHost(authorizeUrl),
    });
    if (epoch !== this.operationEpoch) {
      await this.authorization.pending.abandon(this.providerId);
      return this.cancelled();
    }
    const opened = await this.browser.openApproval(authorizeUrl);
    if (epoch !== this.operationEpoch) {
      await this.authorization.pending.abandon(this.providerId);
      return this.cancelled();
    }
    if (!opened) {
      await this.authorization.pending.abandon(this.providerId);
      if (epoch !== this.operationEpoch) {
        return this.cancelled();
      }
      return this.fail("AUTH_PROTOCOL_REJECTED", "browser:openApproval");
    }
    const outcome = await begun.outcome;
    if (epoch !== this.operationEpoch) {
      await this.authorization.pending.abandon(this.providerId);
      return this.cancelled();
    }
    switch (outcome.kind) {
      case "code":
        return this.redeem(epoch, outcome.pending, outcome.code);
      case "denied":
        return this.denied(epoch, outcome.error);
      case "expired":
        return this.fail("AUTHORIZATION_EXPIRED", "oidc:authorize");
      case "abandoned":
        return this.cancelled();
    }
  }

  private async finishMutation(
    pending: PendingIdentityCenterAuthorization,
    callback: IdentityCenterCallback,
  ): Promise<ProviderConnectResult> {
    this.startedAt = this.now();
    const epoch = ++this.operationEpoch;
    if (
      !validProviderId(this.providerId) ||
      !validateAwsCredentialDeployment(this.deployment)
    ) {
      return this.fail("AUTH_PROTOCOL_REJECTED", "deployment");
    }
    if (
      pending.providerId !== this.providerId ||
      pending.region !== this.deployment.oidcRegion ||
      pending.issuerUrl !== this.deployment.startUrl
    ) {
      return this.fail("AUTH_PROTOCOL_REJECTED", "callback");
    }
    await this.phase("preparing");
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    return "error" in callback
      ? this.denied(epoch, callback.error)
      : this.redeem(epoch, pending, callback.code);
  }

  private async denied(
    epoch: number,
    error: string,
  ): Promise<ProviderConnectResult> {
    if (error === "invalid_client" || error === "unauthorized_client") {
      await this.authorization.clients.clearClient(
        this.deployment.oidcRegion,
        this.deployment.startUrl,
      );
    }
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    return this.fail(
      error === "access_denied" ? "ACCESS_DENIED" : "AUTH_PROTOCOL_REJECTED",
      "oidc:authorize",
    );
  }

  private async redeem(
    epoch: number,
    pending: PendingIdentityCenterAuthorization,
    code: string,
  ): Promise<ProviderConnectResult> {
    const token = await this.transport.createToken({
      region: pending.region,
      clientId: pending.clientId,
      clientSecret: pending.clientSecret,
      code,
      redirectUri: pending.redirectUri,
      codeVerifier: pending.codeVerifier,
    });
    if (!token.ok && token.code === "CLIENT_REJECTED") {
      await this.authorization.clients.clearClient(
        this.deployment.oidcRegion,
        this.deployment.startUrl,
      );
    }
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    if (!token.ok) {
      return this.fail(token.code, "oidc:createToken", token.oidcError);
    }
    const tokens = token.value;
    const issuedAt = this.now();
    await this.rememberAccessToken(tokens, issuedAt);
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    const runtime = createIdentityCenterAuthRuntime(
      this.providerId,
      tokens,
      issuedAt,
    );
    if (!runtime) {
      return this.fail("RUNTIME_INVALID", "runtime");
    }
    try {
      await this.authRuntime.write(runtime);
    } catch {
      if (epoch !== this.operationEpoch) {
        return this.cancelled();
      }
      return this.fail("RUNTIME_INVALID", "runtime");
    }
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    await this.phase("success");
    if (epoch !== this.operationEpoch) {
      return this.cancelled();
    }
    const accessToken = tokens.accessToken;
    this.serialize(() =>
      this.rememberSignedIn(epoch, pending.region, accessToken),
    );
    return { kind: "connected", authRuntime: runtime };
  }

  credentials(): Promise<ProviderCredentialsResult> {
    return this.serialize(() => this.credentialsMutation());
  }

  private async credentialsMutation(): Promise<ProviderCredentialsResult> {
    const epoch = this.operationEpoch;
    const startedAt = this.now();
    if ((await this.fetchIdentity()) === null) return { kind: "none" };
    let stored: ProviderAuthRuntime | null;
    try {
      stored = await this.authRuntime.read();
    } catch (error) {
      if (error instanceof ProviderAuthReadError) {
        return { kind: "retryable", code: "AUTH_UNREADABLE" };
      }
      throw error;
    }
    if (
      !stored ||
      stored.providerId !== this.providerId ||
      stored.expiresAt <= this.now()
    )
      return { kind: "expired" };
    if (!validateAwsCredentialDeployment(this.deployment))
      return { kind: "denied", code: "AUTH_PROTOCOL_REJECTED" };
    const held = await this.liveAccessToken();
    if (held === null) return { kind: "expired" };
    const outcome = await this.readCredentials(
      this.deployment.oidcRegion,
      held.accessToken,
    );
    if (epoch !== this.operationEpoch) return { kind: "cancelled" };
    if (outcome === null) return { kind: "none" };
    if (outcome.ok)
      return {
        kind: "credentials",
        credentials: {
          accessKeyId: outcome.value.accessKeyId,
          secretAccessKey: outcome.value.secretAccessKey,
          sessionToken: outcome.value.sessionToken,
          expiresAt: outcome.value.expiration,
        },
      };
    const expired = outcome.code === "AUTHORIZATION_EXPIRED";
    if (expired) {
      this.minted = null;
      await this.clearAccessTokenQuietly();
    }
    await this.record("error", "CREDENTIALS_FAILED", {
      operation: "credentials",
      endpoint: outcome.endpoint,
      code: outcome.code,
      elapsedMs: this.now() - startedAt,
    });
    if (expired) return { kind: "expired" };
    return outcome.code === "ACCESS_DENIED"
      ? { kind: "denied", code: outcome.code }
      : { kind: "retryable", code: outcome.code };
  }

  async accessToken(): Promise<IdentityCenterAccessToken> {
    if (!validateAwsCredentialDeployment(this.deployment))
      return { ok: false, code: "AUTH_PROTOCOL_REJECTED" };
    const held = await this.liveAccessToken();
    return held === null
      ? { ok: false, code: "AUTHORIZATION_EXPIRED" }
      : this.mintedToken(held.accessToken);
  }

  private mintedToken(accessToken: string): IdentityCenterAccessToken {
    return {
      ok: true,
      accessToken,
      region: this.deployment.oidcRegion,
      startUrl: this.deployment.startUrl,
    };
  }

  private live(token: ProviderAccessToken): boolean {
    return token.expiresAt - this.now() > IC_ACCESS_TOKEN_MARGIN_MS;
  }

  private async liveAccessToken(): Promise<ProviderAccessToken | null> {
    if (this.minted !== null && this.live(this.minted)) {
      return this.minted;
    }
    const epoch = this.operationEpoch;
    let read: ProviderAccessToken | null;
    try {
      await this.authRuntime.read();
      read = (await this.authRuntime.readAccessToken?.()) ?? null;
    } catch {
      read = null;
    }
    if (read === null || !this.live(read) || epoch !== this.operationEpoch) {
      return null;
    }
    this.minted = { accessToken: read.accessToken, expiresAt: read.expiresAt };
    return this.minted;
  }

  private async clearAccessTokenQuietly(): Promise<void> {
    try {
      await this.authRuntime.clearAccessToken?.();
    } catch {
      return;
    }
  }

  private async rememberAccessToken(
    tokens: CreateTokenResponse,
    now: number,
  ): Promise<void> {
    const token = {
      accessToken: tokens.accessToken,
      expiresAt: now + tokens.expiresIn * 1_000,
    };
    this.minted = token;
    try {
      await this.authRuntime.writeAccessToken?.({ ...token });
    } catch {
      return;
    }
  }

  private async rememberSignedIn(
    epoch: number,
    region: string,
    accessToken: string,
  ): Promise<void> {
    if (epoch !== this.operationEpoch) {
      return;
    }
    if (this.transport.getSignedInUser === undefined) {
      await this.writeSignedInQuietly(null);
      return;
    }
    let user: SignedInUser | null;
    try {
      user =
        (await this.transport.getSignedInUser({ region, accessToken })) ?? null;
    } catch {
      user = null;
    }
    if (epoch !== this.operationEpoch) {
      return;
    }
    await this.writeSignedInQuietly(user);
  }

  private async writeSignedInQuietly(user: SignedInUser | null): Promise<void> {
    try {
      await this.authRuntime.writeSignedIn?.(user);
    } catch {
      return;
    }
  }

  async disconnect(): Promise<void> {
    this.operationEpoch += 1;
    this.minted = null;
    await this.authRuntime.clear();
    await this.authorization.pending.abandon(this.providerId);
    await this.authorization.clients.clearClient(
      this.deployment.oidcRegion,
      this.deployment.startUrl,
    );
    this.statusValue = {
      schemaVersion: 1,
      phase: "idle",
      providerId: this.providerId,
      approval: null,
      failureCode: null,
    };
    await this.record("info", "PHASE_IDLE", { phase: "idle" });
  }

  async cancel(): Promise<void> {
    this.operationEpoch += 1;
    this.minted = null;
    await this.authRuntime.clear();
    await this.authorization.pending.abandon(this.providerId);
    this.statusValue = {
      schemaVersion: 1,
      phase: "cancelled",
      providerId: this.providerId,
      approval: null,
      failureCode: null,
    };
    await this.record("info", "PHASE_CANCELLED", { phase: "cancelled" });
  }

  private async phase(phase: "preparing" | "success"): Promise<void> {
    this.statusValue = {
      schemaVersion: 1,
      phase,
      providerId: this.providerId,
      approval: null,
      failureCode: null,
    };
    await this.record("info", `PHASE_${phase.toUpperCase()}`, {
      phase,
      elapsedMs: this.now() - this.startedAt,
    });
  }

  private async fail(
    failureCode: IdentityCenterFailureCode,
    endpoint: string,
    oidcError?: OidcClientRejection,
  ): Promise<ProviderConnectResult> {
    this.minted = null;
    await this.clearAccessTokenQuietly();
    await this.authRuntime.writeLastFailure({
      schemaVersion: 1,
      providerId: this.providerId,
      code: failureCode,
      at: this.now(),
    });
    this.statusValue = {
      schemaVersion: 1,
      phase: "failure",
      providerId: this.providerId,
      approval: null,
      failureCode,
    };
    await this.record("error", failureCode, {
      endpoint,
      code: failureCode,
      elapsedMs: this.now() - this.startedAt,
      ...(oidcError === undefined ? {} : { oidcError }),
    });
    return { kind: "failed", code: failureCode };
  }

  private async cancelled(): Promise<ProviderConnectResult> {
    this.statusValue = {
      schemaVersion: 1,
      phase: "cancelled",
      providerId: this.providerId,
      approval: null,
      failureCode: null,
    };
    await this.record("info", "PHASE_CANCELLED", {
      phase: "cancelled",
      elapsedMs: this.now() - this.startedAt,
    });
    return { kind: "cancelled" };
  }

  private async record(
    level: "info" | "error",
    code: string,
    detail: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
  ): Promise<void> {
    try {
      await this.diagnostics.append(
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

  private serialize<T>(operation: () => Promise<T>): Promise<T> {
    const mutation = this.mutationTail.then(operation, operation);
    this.mutationTail = mutation.then(
      () => undefined,
      () => undefined,
    );
    return mutation;
  }
}
