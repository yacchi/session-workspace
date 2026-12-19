import { describe, expect, it } from "vitest";

import { listAssignedAccounts } from "../src/application/assigned-roles";
import type { AssignmentsAccess } from "../src/domain/identity-center-access";

const accessOf = (
  pages: {
    accountId: string;
    accountName: string | null;
  }[][],
  failAt: number | null = null,
): Extract<AssignmentsAccess, { ok: true }> => {
  let index = 0;
  return {
    ok: true,
    region: "us-east-1",
    startUrl: "https://example.awsapps.com/start",
    listAccounts: async () => {
      const at = index;
      index += 1;
      if (failAt === at) return { ok: false, code: "ASSIGNMENTS_FAILED" };
      return {
        ok: true,
        value: {
          accounts: (pages[at] ?? []).map((account) => ({
            ...account,
            emailAddress: null,
            rolesRef: account.accountId,
          })),
          nextToken: at + 1 < pages.length ? `t${at + 1}` : null,
        },
      };
    },
    listRoles: async () => ({
      ok: true,
      value: { roleNames: [], nextToken: null },
    }),
  } as Extract<AssignmentsAccess, { ok: true }>;
};

describe("listing the accounts a sign-in is assigned to", () => {
  it("follows the pages, drops repeats and tolerates a missing name", async () => {
    const result = await listAssignedAccounts(
      accessOf([
        [{ accountId: "210987654321", accountName: "Example Main" }],
        [
          { accountId: "210987654321", accountName: "Example Main" },
          { accountId: "123456789012", accountName: null },
        ],
      ]),
    );

    expect(result).toEqual({
      ok: true,
      accounts: [
        { accountId: "210987654321", accountName: "Example Main" },
        { accountId: "123456789012", accountName: "" },
      ],
    });
  });

  it("reports the failure of a page", async () => {
    const result = await listAssignedAccounts(
      accessOf([[{ accountId: "210987654321", accountName: "A" }], []], 1),
    );

    expect(result).toEqual({ ok: false, code: "ASSIGNMENTS_FAILED" });
  });
});
