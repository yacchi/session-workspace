import { describe, expect, it, vi } from "vitest";
import type {
  RoleCredentialsAccess,
  RoleCredentialsGateway,
} from "../src/domain/identity-center-access";
import type { CertificateVerdict } from "../src/domain/organization-certificate";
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
  roleName: "ConfigReader",
};
const now = Date.parse("2026-12-15T00:00:00Z");
const expiresAt = Date.parse("2027-12-15T00:00:00Z");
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
const validVerdict: CertificateVerdict = { ok: true, expiresAt };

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
      if (path === "/certificate.jws") return { ok: true, text: "certificate" };
      if (path === "/organization.json")
        return { ok: true, text: '{"version":1}' };
      return { ok: false, code: "NOT_FOUND" };
    },
  );

const verifier = (verdict: CertificateVerdict = validVerdict) =>
  vi.fn(async () => verdict);

describe("readOrganization", () => {
  it("reads the certificate and document with the role credentials of the link", async () => {
    const { gateway, read } = roles();
    const readObject = objectReader();
    const verify = verifier();

    const outcome = await readOrganization({
      location,
      roles: gateway,
      readObject,
      now,
      verify,
    });

    expect(outcome).toEqual({
      status: "valid",
      certificateExpiresAt: expiresAt,
      document: { version: 1 },
    });
    expect(read).toHaveBeenCalledWith({
      accountId: "111122223333",
      roleName: "ConfigReader",
    });
    expect(verify).toHaveBeenCalledWith("certificate", {
      accountId: "111122223333",
      now,
    });
    expect(readObject).toHaveBeenCalledTimes(2);
    const [certificateRequest] = readObject.mock.calls[0];
    expect(certificateRequest.url.href).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/certificate.jws",
    );
    expect(certificateRequest).toMatchObject({
      region: "us-east-1",
      expectedBucketOwner: "111122223333",
      maxBytes: 8192,
    });
    expect(certificateRequest.credentials).toEqual(credentials);
    const [documentRequest] = readObject.mock.calls[1];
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

  it("waits for sign-in without any read when there is no session", async () => {
    const readObject = objectReader();

    const outcome = await readOrganization({
      location,
      roles: null,
      readObject,
      now,
      verify: verifier(),
    });

    expect(outcome).toEqual({
      status: "waiting-for-sign-in",
      certificateExpiresAt: null,
      document: null,
    });
    expect(readObject).not.toHaveBeenCalled();
  });

  it("waits for sign-in when the identity provider is not connected", async () => {
    const readObject = objectReader();

    const outcome = await readOrganization({
      location,
      roles: {
        roleCredentialsAccess: async () => ({
          ok: false,
          code: "NOT_CONNECTED",
        }),
      },
      readObject,
      now,
      verify: verifier(),
    });

    expect(outcome.status).toBe("waiting-for-sign-in");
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
        readObject,
        now,
        verify: verifier(),
      });

      expect(outcome).toEqual({
        status,
        certificateExpiresAt: null,
        document: null,
      });
      expect(readObject).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ ok: false as const, code: "NOT_FOUND" as const }, "no-certificate"],
    [{ ok: false as const, code: "TOO_LARGE" as const }, "certificate-invalid"],
    [{ ok: false as const, code: "ACCESS_DENIED" as const }, "unreadable"],
  ])(
    "maps a certificate read failure to %s and never reads the document",
    async (failure, status) => {
      const { gateway } = roles();
      const readObject = objectReader({ "/certificate.jws": failure });
      const verify = verifier();

      const outcome = await readOrganization({
        location,
        roles: gateway,
        readObject,
        now,
        verify,
      });

      expect(outcome).toEqual({
        status,
        certificateExpiresAt: null,
        document: null,
      });
      expect(readObject).toHaveBeenCalledTimes(1);
      expect(verify).not.toHaveBeenCalled();
    },
  );

  it("reports an expired certificate with its expiry and never reads the document", async () => {
    const { gateway } = roles();
    const readObject = objectReader();

    const outcome = await readOrganization({
      location,
      roles: gateway,
      readObject,
      now,
      verify: verifier({
        ok: false,
        code: "CERTIFICATE_EXPIRED",
        expiresAt: 5,
      }),
    });

    expect(outcome).toEqual({
      status: "certificate-expired",
      certificateExpiresAt: 5,
      document: null,
    });
    expect(readObject).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["CERTIFICATE_ACCOUNT_MISMATCH", expiresAt],
    ["CERTIFICATE_MALFORMED", null],
  ] as const)(
    "reports a %s certificate as invalid and keeps its expiry",
    async (code, carried) => {
      const { gateway } = roles();
      const readObject = objectReader();

      const outcome = await readOrganization({
        location,
        roles: gateway,
        readObject,
        now,
        verify: verifier({ ok: false, code, expiresAt: carried }),
      });

      expect(outcome).toEqual({
        status: "certificate-invalid",
        certificateExpiresAt: carried,
        document: null,
      });
      expect(readObject).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    [{ ok: false as const, code: "NOT_FOUND" as const }, "no-document"],
    [{ ok: false as const, code: "TOO_LARGE" as const }, "document-invalid"],
    [{ ok: false as const, code: "ACCESS_DENIED" as const }, "unreadable"],
  ])(
    "maps a document read failure to %s and keeps the certificate expiry",
    async (failure, status) => {
      const { gateway } = roles();
      const readObject = objectReader({ "/organization.json": failure });

      const outcome = await readOrganization({
        location,
        roles: gateway,
        readObject,
        now,
        verify: verifier(),
      });

      expect(outcome).toEqual({
        status,
        certificateExpiresAt: expiresAt,
        document: null,
      });
      expect(readObject).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    ['{"version":2}', "document-newer"],
    ["not json", "document-invalid"],
  ])(
    "maps document text %s to %s and keeps the certificate expiry",
    async (text, status) => {
      const { gateway } = roles();
      const readObject = objectReader({
        "/organization.json": { ok: true, text },
      });

      const outcome = await readOrganization({
        location,
        roles: gateway,
        readObject,
        now,
        verify: verifier(),
      });

      expect(outcome).toEqual({
        status,
        certificateExpiresAt: expiresAt,
        document: null,
      });
    },
  );
});
