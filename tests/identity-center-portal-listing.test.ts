import { describe, expect, it } from "vitest";
import type { IdentityCenterTransportResult } from "../src/domain/identity-center-authorization";
import type {
  IdentityCenterPortalTransport,
  PortalGetRequest,
} from "../src/domain/identity-center-portal";
import {
  PortalApiAssignmentsListing,
  parsePortalAccountPage,
  parsePortalRolePage,
} from "../src/application/identity-center-portal-listing";

const ORIGIN = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const INSTANCE = "ins-example0000000001";

type RecordedCall = {
  origin: string;
  path: string;
  query: [string, string][];
};

const bodyTransport = (body: unknown) => {
  const calls: RecordedCall[] = [];
  const transport: Pick<IdentityCenterPortalTransport, "getJson"> = {
    async getJson<T>(
      request: PortalGetRequest,
      parse: (value: unknown) => T | null,
    ): Promise<IdentityCenterTransportResult<T>> {
      calls.push({
        origin: request.origin,
        path: request.path,
        query: [...request.query.entries()],
      });
      const value = parse(body);
      return value === null
        ? { ok: false, code: "RESPONSE_INVALID" }
        : { ok: true, value };
    },
  };
  return { calls, transport };
};

const failingTransport = (result: IdentityCenterTransportResult<never>) => {
  const calls: RecordedCall[] = [];
  const transport: Pick<IdentityCenterPortalTransport, "getJson"> = {
    async getJson<T>(
      request: PortalGetRequest,
    ): Promise<IdentityCenterTransportResult<T>> {
      calls.push({
        origin: request.origin,
        path: request.path,
        query: [...request.query.entries()],
      });
      return result as IdentityCenterTransportResult<T>;
    },
  };
  return { calls, transport };
};

const accountElement = (overrides: Record<string, unknown> = {}) => ({
  id: INSTANCE,
  name: "n",
  icon: "i",
  applicationId: "a",
  searchMetadata: {
    AccountId: "210987654321",
    AccountName: "Example",
    AccountEmail: "owner@example.com",
  },
  ...overrides,
});

describe("PortalApiAssignmentsListing.accounts", () => {
  it("sends the first page with the AWS account filter", async () => {
    const { calls, transport } = bodyTransport({
      paginationToken: null,
      result: [],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    await listing.accounts({
      origin: ORIGIN,
      maxResults: 100,
      nextToken: null,
    });

    expect(calls).toStrictEqual([
      {
        origin: ORIGIN,
        path: "/api/portal/instance/appinstances",
        query: [
          ["max_result", "20"],
          ["resource_type", "AWS_ACCOUNT"],
        ],
      },
    ]);
  });

  it("sends the continuation token as next_token after the filter", async () => {
    const { calls, transport } = bodyTransport({
      paginationToken: null,
      result: [],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    await listing.accounts({
      origin: ORIGIN,
      maxResults: 5,
      nextToken: "tok1",
    });

    expect(calls[0].query).toStrictEqual([
      ["max_result", "5"],
      ["resource_type", "AWS_ACCOUNT"],
      ["next_token", "tok1"],
    ]);
  });

  it("maps accounts and keeps the next token", async () => {
    const { transport } = bodyTransport({
      paginationToken: "p2",
      result: [accountElement()],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          {
            accountId: "210987654321",
            accountName: "Example",
            emailAddress: "owner@example.com",
            rolesRef: INSTANCE,
          },
        ],
        nextToken: "p2",
      },
    });
  });

  it("returns null names and emails when they are not strings", async () => {
    const { transport } = bodyTransport({
      paginationToken: null,
      result: [
        accountElement({
          searchMetadata: { AccountId: "123456789012", AccountName: 7 },
        }),
      ],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          {
            accountId: "123456789012",
            accountName: null,
            emailAddress: null,
            rolesRef: INSTANCE,
          },
        ],
        nextToken: null,
      },
    });
  });

  it("skips elements that are not valid accounts and keeps the rest", async () => {
    const { transport } = bodyTransport({
      paginationToken: null,
      result: [
        accountElement({
          searchMetadata: { AccountId: "21098765432" },
        }),
        { id: INSTANCE, name: "no metadata" },
        accountElement({ id: "app-1" }),
        null,
        accountElement({ id: "ins-example0000000002" }),
      ],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          {
            accountId: "210987654321",
            accountName: "Example",
            emailAddress: "owner@example.com",
            rolesRef: "ins-example0000000002",
          },
        ],
        nextToken: null,
      },
    });
  });

  it("gives no next token for an empty page even when a token is present", async () => {
    const { transport } = bodyTransport({ paginationToken: "p2", result: [] });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toStrictEqual({
      ok: true,
      value: { accounts: [], nextToken: null },
    });
  });

  it("drops a next token that repeats the request's token", async () => {
    const { transport } = bodyTransport({
      paginationToken: "same",
      result: [accountElement()],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: "same",
    });

    expect(result).toStrictEqual({
      ok: true,
      value: {
        accounts: [
          {
            accountId: "210987654321",
            accountName: "Example",
            emailAddress: "owner@example.com",
            rolesRef: INSTANCE,
          },
        ],
        nextToken: null,
      },
    });
  });

  it("returns a transport failure unchanged", async () => {
    const failure = { ok: false, code: "AUTHORIZATION_EXPIRED" } as const;
    const { transport } = failingTransport(failure);
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.accounts({
      origin: ORIGIN,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toBe(failure);
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects maxResults %s without sending a request",
    async (maxResults) => {
      const { calls, transport } = bodyTransport({
        paginationToken: null,
        result: [],
      });
      const listing = new PortalApiAssignmentsListing(transport);

      const result = await listing.accounts({
        origin: ORIGIN,
        maxResults,
        nextToken: null,
      });

      expect(result).toStrictEqual({ ok: false, code: "CLIENT_REJECTED" });
      expect(calls).toHaveLength(0);
    },
  );
});

describe("PortalApiAssignmentsListing.roles", () => {
  it("sends the profile path and page size", async () => {
    const { calls, transport } = bodyTransport({
      paginationToken: null,
      result: [],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    await listing.roles({
      origin: ORIGIN,
      rolesRef: INSTANCE,
      maxResults: 20,
      nextToken: null,
    });

    expect(calls).toStrictEqual([
      {
        origin: ORIGIN,
        path: "/api/portal/instance/appinstance/ins-example0000000001/profiles",
        query: [["max_result", "20"]],
      },
    ]);
  });

  it("accepts a 64-character instance id and sends next_token when given", async () => {
    const longRef = `ins-${"a".repeat(64)}`;
    const { calls, transport } = bodyTransport({
      paginationToken: null,
      result: [],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.roles({
      origin: ORIGIN,
      rolesRef: longRef,
      maxResults: 20,
      nextToken: "tok",
    });

    expect(result).toStrictEqual({
      ok: true,
      value: { roleNames: [], nextToken: null },
    });
    expect(calls[0].path).toBe(
      `/api/portal/instance/appinstance/${longRef}/profiles`,
    );
    expect(calls[0].query).toStrictEqual([
      ["max_result", "20"],
      ["next_token", "tok"],
    ]);
  });

  it("returns role names that pass validation", async () => {
    const { transport } = bodyTransport({
      paginationToken: null,
      result: [
        {
          id: "p-1",
          name: "ExampleRole",
          protocol: "SAML",
          relayState: "r",
          url: "u",
        },
        { name: "bad role!" },
        3,
      ],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.roles({
      origin: ORIGIN,
      rolesRef: INSTANCE,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toStrictEqual({
      ok: true,
      value: { roleNames: ["ExampleRole"], nextToken: null },
    });
  });

  it("drops a next token that repeats the request's token", async () => {
    const { transport } = bodyTransport({
      paginationToken: "same",
      result: [{ name: "ExampleRole" }],
    });
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.roles({
      origin: ORIGIN,
      rolesRef: INSTANCE,
      maxResults: 20,
      nextToken: "same",
    });

    expect(result).toStrictEqual({
      ok: true,
      value: { roleNames: ["ExampleRole"], nextToken: null },
    });
  });

  it("returns a transport failure unchanged", async () => {
    const failure = { ok: false, code: "TIMEOUT" } as const;
    const { transport } = failingTransport(failure);
    const listing = new PortalApiAssignmentsListing(transport);

    const result = await listing.roles({
      origin: ORIGIN,
      rolesRef: INSTANCE,
      maxResults: 20,
      nextToken: null,
    });

    expect(result).toBe(failure);
  });

  it.each(["ins-", "ins-a/b", "../x", "210987654321", `ins-${"a".repeat(65)}`])(
    "rejects rolesRef %s without sending a request",
    async (rolesRef) => {
      const { calls, transport } = bodyTransport({
        paginationToken: null,
        result: [],
      });
      const listing = new PortalApiAssignmentsListing(transport);

      const result = await listing.roles({
        origin: ORIGIN,
        rolesRef,
        maxResults: 20,
        nextToken: null,
      });

      expect(result).toStrictEqual({ ok: false, code: "CLIENT_REJECTED" });
      expect(calls).toHaveLength(0);
    },
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects maxResults %s without sending a request",
    async (maxResults) => {
      const { calls, transport } = bodyTransport({
        paginationToken: null,
        result: [],
      });
      const listing = new PortalApiAssignmentsListing(transport);

      const result = await listing.roles({
        origin: ORIGIN,
        rolesRef: INSTANCE,
        maxResults,
        nextToken: null,
      });

      expect(result).toStrictEqual({ ok: false, code: "CLIENT_REJECTED" });
      expect(calls).toHaveLength(0);
    },
  );
});

describe("parsePortalAccountPage and parsePortalRolePage", () => {
  it.each([
    [],
    "x",
    null,
    {},
    { result: {} },
    { result: new Array(1_001).fill(null), paginationToken: null },
    { result: [], paginationToken: "" },
    { result: [], paginationToken: 5 },
    { result: [], paginationToken: "x".repeat(4_097) },
  ])("gives null for %j", (value) => {
    expect(parsePortalAccountPage(value)).toBeNull();
    expect(parsePortalRolePage(value)).toBeNull();
  });

  it("accepts a 4096-character pagination token", () => {
    const token = "x".repeat(4_096);

    expect(
      parsePortalRolePage({ result: [], paginationToken: token }),
    ).toStrictEqual({
      roleNames: [],
      nextToken: null,
    });
    expect(
      parsePortalAccountPage({
        result: [accountElement()],
        paginationToken: token,
      }),
    ).toStrictEqual({
      accounts: [
        {
          accountId: "210987654321",
          accountName: "Example",
          emailAddress: "owner@example.com",
          rolesRef: INSTANCE,
        },
      ],
      nextToken: token,
    });
  });
});
