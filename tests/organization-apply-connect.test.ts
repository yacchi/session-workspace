import { describe, expect, it, vi } from "vitest";

import {
  applyOrganizationAndConnect,
  organizationConnectOrigins,
  type ApplyConnectPorts,
  type ProviderConnections,
} from "../src/application/organization-apply-connect";
import {
  organizationProviderEntry,
  type OrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import type { ProviderEntry } from "../src/domain/provider-integration";
import type { ProviderAuthSummary } from "../src/shared/provider-integration-messages";

const START_URL =
  "https://ssoins-example000000000.portal.ap-northeast-1.app.aws";

const orgProvider = (id: string, bucket: string): OrganizationProvider => ({
  id,
  strength: "fixed",
  kind: "s3",
  name: id,
  sources: ["identity-center", "s3"],
  region: "ap-northeast-1",
  bucket,
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: START_URL,
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ConfigReader"] },
});

const fresh = orgProvider("fresh", "example-fresh");
const linked = orgProvider("linked", "example-linked");
const document: OrganizationDocument = {
  version: 1,
  providers: [fresh, linked],
};

const userEntry: ProviderEntry = {
  ...organizationProviderEntry(orgProvider("mine", "example-mine")),
  id: "s3-mine1234",
};
const strayOrgEntry: ProviderEntry = organizationProviderEntry(
  orgProvider("gone", "example-gone"),
);

const auth = (
  providerId: string,
  authState: ProviderAuthSummary["authState"],
): ProviderAuthSummary => ({
  schemaVersion: 1,
  providerId,
  method: null,
  phase: null,
  approval: null,
  authState,
  expiresAt: null,
  failureCode: null,
});

const connections: ProviderConnections = {
  settings: {
    schemaVersion: 2,
    providers: [
      userEntry,
      organizationProviderEntry(fresh),
      organizationProviderEntry(linked),
      strayOrgEntry,
    ],
  },
  auths: [
    auth(userEntry.id, "not-connected"),
    auth("s3-org-linked", "connected"),
    auth(strayOrgEntry.id, "not-connected"),
  ],
};

const makePorts = (overrides: Partial<ApplyConnectPorts> = {}) => {
  const ports = {
    requestOrigins: vi.fn<(origins: string[]) => Promise<boolean>>(
      async () => true,
    ),
    approve: vi.fn<(checkedAt: number) => Promise<boolean>>(async () => true),
    readConnections: vi.fn(
      async (): Promise<ProviderConnections | null> => connections,
    ),
    connect: vi.fn<(providerId: string) => Promise<boolean>>(async () => true),
  };
  Object.assign(ports, overrides);
  return ports;
};

describe("applyOrganizationAndConnect", () => {
  it("requests every applied provider's origins once, before anything is awaited", () => {
    const ports = makePorts();
    void applyOrganizationAndConnect(ports, document, 42);
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
    expect(ports.requestOrigins.mock.calls[0]?.[0]).toEqual(
      organizationConnectOrigins(document),
    );
    expect(organizationConnectOrigins(document)).toContain(`${START_URL}/*`);
    expect(ports.approve).toHaveBeenCalledWith(42);
  });

  it("connects only the document's providers that are not connected", async () => {
    const ports = makePorts();
    await expect(
      applyOrganizationAndConnect(ports, document, 42),
    ).resolves.toEqual({ applied: true, notConnected: [] });
    expect(ports.connect.mock.calls).toEqual([["s3-org-fresh"]]);
  });

  it("keeps the apply when connecting fails and names the provider", async () => {
    const ports = makePorts({
      connect: vi.fn(async () => {
        throw new Error("connect failed");
      }),
    });
    await expect(
      applyOrganizationAndConnect(ports, document, 42),
    ).resolves.toEqual({ applied: true, notConnected: ["s3-org-fresh"] });
  });

  it("connects nothing when the permission is refused, and the apply stands", async () => {
    const ports = makePorts({ requestOrigins: vi.fn(async () => false) });
    await expect(
      applyOrganizationAndConnect(ports, document, 42),
    ).resolves.toEqual({ applied: true, notConnected: ["s3-org-fresh"] });
    expect(ports.connect).not.toHaveBeenCalled();
  });

  it("connects nothing when the apply is refused", async () => {
    const ports = makePorts({ approve: vi.fn(async () => false) });
    await expect(
      applyOrganizationAndConnect(ports, document, 42),
    ).resolves.toEqual({ applied: false });
    expect(ports.connect).not.toHaveBeenCalled();
  });

  it("asks for no permission when the document has no providers", async () => {
    const ports = makePorts();
    await applyOrganizationAndConnect(ports, { version: 1 }, 42);
    expect(ports.requestOrigins).not.toHaveBeenCalled();
    expect(ports.connect).not.toHaveBeenCalled();
  });
});
