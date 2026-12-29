import { describe, expect, it, vi } from "vitest";
import type {
  RoleCredentialsAccess,
  RoleCredentialsGateway,
} from "../src/domain/identity-center-access";
import type { OrganizationLocation } from "../src/domain/organization-location";
import type {
  OrganizationObjectRead,
  OrganizationObjectRequest,
} from "../src/infrastructure/organization-bucket-reader";
import { readOrganization } from "../src/application/organization-reader";

type RoleRead = Extract<RoleCredentialsAccess, { ok: true }>["read"];

const location: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};
const credentialsResult = {
  ok: true as const,
  value: {
    roleCredentials: {
      accessKeyId: "AKIAEXAMPLE",
      secretAccessKey: "secret",
      sessionToken: "token",
      expiration: 1,
    },
  },
};
const credentials = {
  accessKeyId: "AKIAEXAMPLE",
  secretAccessKey: "secret",
  sessionToken: "token",
};

const roles = (read: RoleRead = vi.fn(async () => credentialsResult)) => {
  const gateway: RoleCredentialsGateway = {
    roleCredentialsAccess: async () => ({
      ok: true,
      region: "us-east-1",
      read,
    }),
  };
  return { gateway, read };
};

const objectReader = (
  overrides: Partial<Record<string, OrganizationObjectRead>> = {},
) =>
  vi.fn(
    async (
      request: OrganizationObjectRequest,
    ): Promise<OrganizationObjectRead> => {
      const path = request.url.pathname;
      if (overrides[path]) return overrides[path];
      if (path === "/organization.json")
        return { ok: true, text: '{"version":1}' };
      return { ok: false, code: "NOT_FOUND" };
    },
  );

const assigned = (roleNames: string[] | null = []) =>
  vi.fn<(accountId: string) => Promise<string[] | null>>(async () => roleNames);

describe("readOrganization", () => {
  it("reads the object the link names, in its own region and for the account of the link", async () => {
    const readObject = vi.fn<
      (request: OrganizationObjectRequest) => Promise<OrganizationObjectRead>
    >(async () => ({ ok: true, text: '{"version":1}' }));
    const outcome = await readOrganization({
      location: {
        ...location,
        object: {
          bucket: "example-config",
          region: "us-west-2",
          key: "aws/settings.json",
        },
      },
      roles: roles().gateway,
      assignedRoles: assigned(["ConfigReader"]),
      readObject,
    });
    expect(outcome.status).toBe("valid");
    const request = readObject.mock.calls[0]![0];
    expect(request.url.href).toBe(
      "https://example-config.s3.us-west-2.amazonaws.com/aws/settings.json",
    );
    expect(request).toMatchObject({
      region: "us-west-2",
      expectedBucketOwner: "111122223333",
    });
  });

  it("reads the document with the role credentials of the link", async () => {
    const { gateway, read } = roles();
    const readObject = objectReader();
    const assignedRoles = assigned();

    const outcome = await readOrganization({
      location,
      roles: gateway,
      assignedRoles,
      readObject,
    });

    expect(outcome).toEqual({ status: "valid", document: { version: 1 } });
    expect(assignedRoles).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "ConfigReader",
    });
    expect(readObject).toHaveBeenCalledTimes(1);
    const [documentRequest] = readObject.mock.calls[0];
    expect(documentRequest.url.pathname).toBe("/organization.json");
    expect(documentRequest.url.href).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/organization.json",
    );
    expect(documentRequest).toMatchObject({
      region: "us-east-1",
      expectedBucketOwner: "111122223333",
      maxBytes: 327680,
    });
    expect(documentRequest.credentials).toEqual(credentials);
  });

  it("does not list the assigned roles when the pattern is a single literal name", async () => {
    const { gateway, read } = roles();
    const assignedRoles = assigned(["Admin"]);

    await readOrganization({
      location,
      roles: gateway,
      assignedRoles,
      readObject: objectReader(),
    });

    expect(assignedRoles).not.toHaveBeenCalled();
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "ConfigReader",
    });
  });

  it("reads with the single assigned role that matches a wildcard pattern", async () => {
    const { gateway, read } = roles();
    const assignedRoles = assigned(["ConfigReader", "Admin"]);

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["Config*"] },
      roles: gateway,
      assignedRoles,
      readObject: objectReader(),
    });

    expect(outcome.status).toBe("valid");
    expect(assignedRoles).toHaveBeenCalledWith("111122223333");
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "ConfigReader",
    });
  });

  it("uses the first pattern that resolves", async () => {
    const { gateway, read } = roles();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["GroupReaders", "User*"] },
      roles: gateway,
      assignedRoles: assigned(["UserB", "GroupReaders"]),
      readObject: objectReader(),
    });

    expect(outcome.status).toBe("valid");
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "GroupReaders",
    });
  });

  it("lists the assigned roles when two literal patterns are given", async () => {
    const { gateway, read } = roles();
    const assignedRoles = assigned(["GroupReaders"]);

    const outcome = await readOrganization({
      location: {
        ...location,
        rolePatterns: ["ConfigReader", "GroupReaders"],
      },
      roles: gateway,
      assignedRoles,
      readObject: objectReader(),
    });

    expect(outcome.status).toBe("valid");
    expect(assignedRoles).toHaveBeenCalledWith("111122223333");
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "GroupReaders",
    });
  });

  it("reports an ambiguous wildcard pattern without reading", async () => {
    const { gateway, read } = roles();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["User*"] },
      roles: gateway,
      assignedRoles: assigned(["UserA", "UserB"]),
      readObject,
    });

    expect(outcome).toEqual({
      status: "permission-set-ambiguous",
      document: null,
    });
    expect(read).not.toHaveBeenCalled();
    expect(readObject).not.toHaveBeenCalled();
  });

  it("reports a wildcard pattern with no assigned match as not assigned", async () => {
    const { gateway, read } = roles();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["User*"] },
      roles: gateway,
      assignedRoles: assigned(["Admin"]),
      readObject,
    });

    expect(outcome).toEqual({ status: "not-assigned", document: null });
    expect(read).not.toHaveBeenCalled();
    expect(readObject).not.toHaveBeenCalled();
  });

  it("reports an unreadable assignment list as unreadable, not as not assigned", async () => {
    const { gateway, read } = roles();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["User*"] },
      roles: gateway,
      assignedRoles: assigned(null),
      readObject,
    });

    expect(outcome).toEqual({ status: "unreadable", document: null });
    expect(read).not.toHaveBeenCalled();
    expect(readObject).not.toHaveBeenCalled();
  });

  it("waits for sign-in without any read when there is no session", async () => {
    const assignedRoles = assigned();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["User*"] },
      roles: null,
      assignedRoles,
      readObject,
    });

    expect(outcome).toEqual({ status: "waiting-for-sign-in", document: null });
    expect(assignedRoles).not.toHaveBeenCalled();
    expect(readObject).not.toHaveBeenCalled();
  });

  it("waits for sign-in when the identity provider is not connected", async () => {
    const assignedRoles = assigned();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location: { ...location, rolePatterns: ["User*"] },
      roles: {
        roleCredentialsAccess: async () => ({
          ok: false,
          code: "NOT_CONNECTED",
        }),
      },
      assignedRoles,
      readObject,
    });

    expect(outcome).toEqual({ status: "waiting-for-sign-in", document: null });
    expect(assignedRoles).not.toHaveBeenCalled();
    expect(readObject).not.toHaveBeenCalled();
  });

  it.each([
    ["ACCESS_DENIED", "not-assigned"],
    ["AUTHORIZATION_EXPIRED", "waiting-for-sign-in"],
    ["TIMEOUT", "unreadable"],
  ] as const)(
    "maps an assignment read failure %s to %s without reading any object",
    async (code, status) => {
      const { gateway } = roles(
        vi.fn(async () => ({ ok: false as const, code })),
      );
      const readObject = objectReader();

      const outcome = await readOrganization({
        location,
        roles: gateway,
        assignedRoles: assigned(),
        readObject,
      });

      expect(outcome).toEqual({ status, document: null });
      expect(readObject).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ ok: false as const, code: "NOT_FOUND" as const }, "no-document"],
    [{ ok: false as const, code: "TOO_LARGE" as const }, "document-invalid"],
    [{ ok: false as const, code: "ACCESS_DENIED" as const }, "unreadable"],
  ])("maps a document read failure to %s", async (failure, status) => {
    const { gateway } = roles();
    const readObject = objectReader({ "/organization.json": failure });

    const outcome = await readOrganization({
      location,
      roles: gateway,
      assignedRoles: assigned(),
      readObject,
    });

    expect(outcome).toEqual({ status, document: null });
    expect(readObject).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['{"version":2}', "document-newer"],
    ["not json", "document-invalid"],
  ])("maps document text %s to %s", async (text, status) => {
    const { gateway } = roles();
    const readObject = objectReader({
      "/organization.json": { ok: true, text },
    });

    const outcome = await readOrganization({
      location,
      roles: gateway,
      assignedRoles: assigned(),
      readObject,
    });

    expect(outcome).toEqual({ status, document: null });
  });
});
