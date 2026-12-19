import { describe, expect, it } from "vitest";

import { identityCenterDeploymentFromValues } from "../src/application/provider-ui";
import { literalRolePatternName } from "../src/domain/fetch-identity-pattern";
import {
  validateProviderIntegrationRequest,
  validateProviderIntegrationResponse,
} from "../src/shared/provider-integration-messages";

const values = (accountId: string, roleName: string, readsS3 = true) => ({
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "us-east-1",
  accountId,
  roleName,
  readsS3,
});

describe("the account and permission set fields of the editor", () => {
  it("reads one name or a comma-separated list of patterns", () => {
    expect(
      identityCenterDeploymentFromValues(
        values(" 210987654321 ", " User* , ExampleGroup "),
      ),
    ).toMatchObject({
      ok: true,
      fetchIdentity: {
        accountId: "210987654321",
        rolePatterns: ["User*", "ExampleGroup"],
      },
    });
  });

  it.each([
    ["no account", values("", "ExampleRole"), "accountId"],
    ["a short account", values("1234", "ExampleRole"), "accountId"],
    ["no permission set", values("210987654321", ""), "roleName"],
    ["an empty pattern", values("210987654321", "A,,B"), "roleName"],
  ])("refuses %s when S3 is read", (_label, form, field) => {
    expect(identityCenterDeploymentFromValues(form)).toEqual({
      ok: false,
      field,
    });
  });

  it("needs no identity when S3 is not read and both fields are empty", () => {
    expect(
      identityCenterDeploymentFromValues(values("", "", false)),
    ).toMatchObject({ ok: true, fetchIdentity: null });
  });
});

describe("a single name without * is its own permission set", () => {
  it.each([
    [["ExampleRole"], "ExampleRole"],
    [["User*"], null],
    [["ExampleRole", "Other"], null],
  ])("%j", (patterns, expected) => {
    expect(literalRolePatternName(patterns)).toBe(expected);
  });
});

describe("the request that lists the assigned permission sets", () => {
  const request = (payload: unknown) => ({
    protocolVersion: 1,
    requestId: "r1",
    type: "LIST_ASSIGNED_ROLES",
    payload,
  });

  it("takes a provider and an account", () => {
    expect(
      validateProviderIntegrationRequest(
        request({ providerId: "s3-entry000", accountId: "210987654321" }),
      ),
    ).not.toBeNull();
  });

  it.each([
    { providerId: "s3-entry000", accountId: "1234" },
    { providerId: "Bad Id", accountId: "210987654321" },
    { providerId: "s3-entry000" },
    {
      providerId: "s3-entry000",
      accountId: "210987654321",
      extra: true,
    },
  ])("refuses %j", (payload) => {
    expect(validateProviderIntegrationRequest(request(payload))).toBeNull();
  });
});

describe("the request that lists the assigned accounts", () => {
  const request = (payload: unknown) => ({
    protocolVersion: 1,
    requestId: "r1",
    type: "LIST_ASSIGNED_ACCOUNTS",
    payload,
  });

  it("takes a provider only", () => {
    expect(
      validateProviderIntegrationRequest(
        request({ providerId: "s3-entry000" }),
      ),
    ).not.toBeNull();
  });

  it.each([
    { providerId: "Bad Id" },
    {},
    { providerId: "s3-entry000", accountId: "210987654321" },
  ])("refuses %j", (payload) => {
    expect(validateProviderIntegrationRequest(request(payload))).toBeNull();
  });

  const response = (assignedAccounts: unknown) => ({
    protocolVersion: 1,
    requestId: "r1",
    ok: true,
    code: null,
    status: null,
    settings: null,
    assignedAccounts,
  });

  it("answers with account ids and names", () => {
    expect(
      validateProviderIntegrationResponse(
        response([{ accountId: "210987654321", accountName: "Example" }]),
        "r1",
      ),
    ).not.toBeNull();
  });

  it.each([
    [[{ accountId: "1234", accountName: "Example" }]],
    [[{ accountId: "210987654321" }]],
    [[{ accountId: "210987654321", accountName: "x".repeat(129) }]],
    [[{ accountId: "210987654321", accountName: "Example", extra: 1 }]],
    ["210987654321"],
  ])("refuses an answer of %j", (accounts) => {
    expect(
      validateProviderIntegrationResponse(response(accounts), "r1"),
    ).toBeNull();
  });
});
