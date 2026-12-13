import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONNECTED_ACCOUNTS_URL,
  PROJECT_SIGNED_OUT_CODE,
  connectedRolesOf,
  isProjectSignedOut,
  opensByProjectEntry,
  projectEntryMaterialFor,
  projectEntryUrl,
} from "../src/domain/project-entry";
import {
  readConnectedAccounts,
  readProjectEntry,
} from "../src/infrastructure/connected-accounts";

const R = "arn:aws:iam::111111111111:role/managed/AccountFullAccessRole";
const N = "arn:aws:sso:::instance/ssoins-example000000000";
const TARGET = {
  accountRef: "111111111111",
  roleName: "AccountFullAccessRole",
};

const valid = {
  accountId: "111111111111",
  accountName: "SampleProject",
  roleArn: R,
  idcInstanceArn: N,
  idcAppArn: "x",
  tenantId: "x",
  isProject: true,
  ownedBy: "x",
  favorite: false,
  isFavorite: false,
  activeSessionDifferentiator: null,
};

const valid2 = {
  ...valid,
  accountId: "222222222222",
  roleArn: "arn:aws:iam::222222222222:role/AccountFullAccessRole",
};

const measuredBody = {
  userDisplayName: "x",
  roles: [valid],
  accountOwners: [],
};

const roleOf = (overrides: Record<string, unknown>) => ({
  accountId: "111111111111",
  accountName: "SampleProject",
  roleArn: R,
  idcInstanceArn: N,
  isProject: true,
  ...overrides,
});

const jsonResponse = (body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("connectedRolesOf", () => {
  it("keeps only the five keys of each well-formed role and drops malformed elements", () => {
    const body = {
      roles: [
        valid,
        { ...valid, accountId: "1111" },
        { ...valid, isProject: "true" },
        null,
        valid2,
      ],
    };
    expect(connectedRolesOf(body)).toEqual([
      {
        accountId: "111111111111",
        accountName: "SampleProject",
        roleArn: R,
        idcInstanceArn: N,
        isProject: true,
      },
      {
        accountId: "222222222222",
        accountName: "SampleProject",
        roleArn: valid2.roleArn,
        idcInstanceArn: N,
        isProject: true,
      },
    ]);
  });

  it.each([
    [
      "missing",
      {
        accountId: "111111111111",
        roleArn: R,
        idcInstanceArn: N,
        isProject: true,
      },
    ],
    [
      "a number",
      {
        accountId: "111111111111",
        accountName: 5,
        roleArn: R,
        idcInstanceArn: N,
        isProject: true,
      },
    ],
    [
      "null",
      {
        accountId: "111111111111",
        accountName: null,
        roleArn: R,
        idcInstanceArn: N,
        isProject: true,
      },
    ],
  ])(
    "keeps a role whose accountName is %s, with an empty name",
    (_label, role) => {
      const body = { roles: [role] };
      expect(connectedRolesOf(body)).toEqual([
        {
          accountId: "111111111111",
          accountName: "",
          roleArn: R,
          idcInstanceArn: N,
          isProject: true,
        },
      ]);
    },
  );

  it("passes a string accountName through untouched", () => {
    const body = { roles: [roleOf({ accountName: "  Padded Name  " })] };
    expect(connectedRolesOf(body)?.[0]?.accountName).toBe("  Padded Name  ");
  });

  it.each([
    ["a missing roles array", { userDisplayName: "x" }],
    ["roles that is not an array", { roles: {} }],
    ["a bare array", []],
    ["null", null],
  ])("answers null for %s", (_label, body) => {
    expect(connectedRolesOf(body)).toBeNull();
  });
});

describe("projectEntryMaterialFor", () => {
  const roles = connectedRolesOf(measuredBody)!;

  it("matches the role name ignoring the path", () => {
    expect(projectEntryMaterialFor(roles, TARGET)).toEqual({
      iamRoleArn: R,
      idcInstanceArn: N,
    });
  });

  it.each([
    ["a case-different role name", { roleName: "accountfullaccessrole" }],
    ["a different role name", { roleName: "managed/AccountFullAccessRole" }],
    ["another account", { accountRef: "222222222222" }],
  ])("answers null for %s", (_label, override) => {
    expect(
      projectEntryMaterialFor(roles, { ...TARGET, ...override }),
    ).toBeNull();
  });

  it("answers null when the listed role is not a project", () => {
    const notProject = connectedRolesOf({
      roles: [{ ...valid, isProject: false }],
    })!;
    expect(projectEntryMaterialFor(notProject, TARGET)).toBeNull();
  });

  it("answers null when the ARN names another account", () => {
    const mismatched = connectedRolesOf({
      roles: [
        roleOf({
          accountId: "111111111111",
          roleArn: "arn:aws:iam::222222222222:role/AccountFullAccessRole",
        }),
      ],
    })!;
    expect(projectEntryMaterialFor(mismatched, TARGET)).toBeNull();
  });

  it("returns the first qualifying role", () => {
    const first = roleOf({
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000001",
    });
    const second = roleOf({ idcInstanceArn: N });
    const both = connectedRolesOf({ roles: [first, second] })!;
    expect(projectEntryMaterialFor(both, TARGET)?.idcInstanceArn).toBe(
      "arn:aws:sso:::instance/ssoins-example000000001",
    );
  });
});

describe("projectEntryUrl", () => {
  const redirectUrl =
    "https://us-east-1.console.aws.amazon.com/console/home?region=us-east-1";

  it("carries all three parameters, URL-encoded, in interface order", () => {
    expect(
      projectEntryUrl({ iamRoleArn: R, redirectUrl, idcInstanceArn: N }),
    ).toBe(
      "https://signin.aws.amazon.com/v1/authenticate?iamRoleArn=arn%3Aaws%3Aiam%3A%3A111111111111%3Arole%2Fmanaged%2FAccountFullAccessRole&redirectUrl=https%3A%2F%2Fus-east-1.console.aws.amazon.com%2Fconsole%2Fhome%3Fregion%3Dus-east-1&idcInstanceArn=arn%3Aaws%3Asso%3A%3A%3Ainstance%2Fssoins-example000000000",
    );
  });

  it.each([
    [
      "a non-https redirect",
      { redirectUrl: "http://us-east-1.console.aws.amazon.com/" },
    ],
    ["a redirect that is not a URL", { redirectUrl: "not a url" }],
    [
      "a role ARN in another partition",
      {
        iamRoleArn:
          "arn:aws-cn:iam::111111111111:role/managed/AccountFullAccessRole",
      },
    ],
    [
      "an assumed-role ARN",
      {
        iamRoleArn:
          "arn:aws:sts::111111111111:assumed-role/AccountFullAccessRole/session",
      },
    ],
    ["a bare role name", { iamRoleArn: "AccountFullAccessRole" }],
    [
      "a short instance id",
      { idcInstanceArn: "arn:aws:sso:::instance/ssoins-short" },
    ],
    [
      "an instance in another partition",
      { idcInstanceArn: "arn:aws-cn:sso:::instance/ssoins-example000000000" },
    ],
  ])("answers null for %s", (_label, override) => {
    expect(
      projectEntryUrl({
        iamRoleArn: R,
        redirectUrl,
        idcInstanceArn: N,
        ...override,
      }),
    ).toBeNull();
  });
});

describe("readConnectedAccounts", () => {
  it("reads the measured answer into the five-key roles", async () => {
    await expect(
      readConnectedAccounts(async () => jsonResponse(measuredBody)),
    ).resolves.toEqual({
      kind: "listed",
      roles: [
        {
          accountId: "111111111111",
          accountName: "SampleProject",
          roleArn: R,
          idcInstanceArn: N,
          isProject: true,
        },
      ],
    });
  });

  it("reports an empty list as listed", async () => {
    await expect(
      readConnectedAccounts(async () => jsonResponse({ roles: [] })),
    ).resolves.toEqual({ kind: "listed", roles: [] });
  });

  it("reports a 404 with an empty body as its status, not as unreadable", async () => {
    await expect(
      readConnectedAccounts(async () => new Response(null, { status: 404 })),
    ).resolves.toEqual({ kind: "unavailable", status: "404" });
  });

  it("resolves a rejected fetch to the error category instead of throwing", async () => {
    await expect(
      readConnectedAccounts(async () => {
        throw new TypeError("Failed to fetch");
      }),
    ).resolves.toEqual({ kind: "unavailable", status: "type" });
    await expect(
      readConnectedAccounts(async () => {
        throw new DOMException("x", "TimeoutError");
      }),
    ).resolves.toEqual({ kind: "unavailable", status: "aborted" });
  });

  it.each([
    [
      "a body that is not JSON",
      new Response("not json", { status: 200 }),
      "RESPONSE_UNREADABLE",
    ],
    [
      "a missing roles array",
      jsonResponse({ userDisplayName: "x" }),
      "RESPONSE_UNEXPECTED",
    ],
    [
      "roles that is an object",
      jsonResponse({ roles: {} }),
      "RESPONSE_UNEXPECTED",
    ],
    ["a bare array", jsonResponse([]), "RESPONSE_UNEXPECTED"],
  ])("reports %s", async (_label, response, status) => {
    await expect(readConnectedAccounts(async () => response)).resolves.toEqual({
      kind: "unavailable",
      status,
    });
  });

  it("uses the global fetch resolved at call time", async () => {
    const stub = vi.fn(async () => jsonResponse({ roles: [] }));
    vi.stubGlobal("fetch", stub);
    await readConnectedAccounts();
    expect(stub).toHaveBeenCalledWith(
      CONNECTED_ACCOUNTS_URL,
      expect.objectContaining({
        method: "GET",
        credentials: "include",
        signal: expect.any(AbortSignal),
      }),
    );
  });
});

describe("readProjectEntry", () => {
  it("returns the material for the target role", async () => {
    await expect(
      readProjectEntry(TARGET, async () => jsonResponse(measuredBody)),
    ).resolves.toEqual({
      kind: "listed",
      material: { iamRoleArn: R, idcInstanceArn: N },
    });
  });

  it.each([
    [
      "a case-different role name",
      { ...TARGET, roleName: "accountfullaccessrole" },
    ],
    [
      "the path included in the role name",
      { ...TARGET, roleName: "managed/AccountFullAccessRole" },
    ],
    ["another account", { ...TARGET, accountRef: "222222222222" }],
  ])("answers not-listed for %s", async (_label, target) => {
    await expect(
      readProjectEntry(target, async () => jsonResponse(measuredBody)),
    ).resolves.toEqual({ kind: "not-listed" });
  });

  it("passes an unavailable read through unchanged", async () => {
    await expect(
      readProjectEntry(TARGET, async () => new Response(null, { status: 500 })),
    ).resolves.toEqual({ kind: "unavailable", status: "500" });
  });
});

describe("isProjectSignedOut", () => {
  it("is true for a failed refresh with the signed-out code", () => {
    expect(
      isProjectSignedOut({
        lastOutcome: "failed",
        lastFailureCode: PROJECT_SIGNED_OUT_CODE,
      }),
    ).toBe(true);
  });

  it("is false once a later refresh succeeded and kept the old code", () => {
    expect(
      isProjectSignedOut({
        lastOutcome: "ok",
        lastFailureCode: PROJECT_SIGNED_OUT_CODE,
      }),
    ).toBe(false);
  });

  it("is false for a failed refresh with another code", () => {
    expect(
      isProjectSignedOut({
        lastOutcome: "failed",
        lastFailureCode: "RESPONSE_UNREADABLE",
      }),
    ).toBe(false);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
  ])("is false for %s", (_label, refresh) => {
    expect(isProjectSignedOut(refresh)).toBe(false);
  });
});

describe("opensByProjectEntry", () => {
  const projectRoot = {
    usable: true,
    sourceProfileName: null,
    identityCenter: false,
    targetRoleName: null,
    accountRef: "111111111111",
    roleName: "AccountFullAccessRole",
  };

  it("is true for a usable project root", () => {
    expect(opensByProjectEntry(projectRoot)).toBe(true);
  });

  it.each([
    ["an unusable profile", { usable: false }],
    ["a profile with a source profile", { sourceProfileName: "base" }],
    ["an IAM Identity Center profile", { identityCenter: true }],
    ["a profile with a target role", { targetRoleName: "Admin" }],
    ["an alias account reference", { accountRef: "my-alias" }],
    ["an 11-digit account reference", { accountRef: "11111111111" }],
    ["an empty role name", { roleName: "" }],
  ])("is false for %s", (_label, override) => {
    expect(opensByProjectEntry({ ...projectRoot, ...override })).toBe(false);
  });
});
