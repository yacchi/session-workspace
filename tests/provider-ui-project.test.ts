import { describe, expect, it } from "vitest";
import {
  buildProviderEntry,
  projectProviderRowState,
  providerEntryDisplayName,
  providerCopy,
  providerRowStateLabel,
  providerRowStateMark,
} from "../src/application/provider-ui";

const SIGNED_OUT_FAILURE = {
  lastOutcome: "failed",
  lastSuccessAt: null,
  lastFailureCode: "PROJECT_SIGNED_OUT",
} as const;

describe("projectProviderRowState", () => {
  it.each([
    [
      "disabled wins over signed-out",
      false,
      {
        lastOutcome: "failed",
        lastSuccessAt: null,
        lastFailureCode: "PROJECT_SIGNED_OUT",
      },
      "disabled",
    ],
    [
      "a failed read with a stored success and the signed-out code is signed-out",
      true,
      {
        lastOutcome: "failed",
        lastSuccessAt: 1700000000000,
        lastFailureCode: "PROJECT_SIGNED_OUT",
      },
      "signed-out",
    ],
    [
      "a later success keeps the old code and is connected",
      true,
      {
        lastOutcome: "ok",
        lastSuccessAt: 1700000000000,
        lastFailureCode: "PROJECT_SIGNED_OUT",
      },
      "connected",
    ],
    [
      "a network failure after a success is connected",
      true,
      {
        lastOutcome: "failed",
        lastSuccessAt: 1700000000000,
        lastFailureCode: "NETWORK_ERROR",
      },
      "connected",
    ],
    [
      "a network failure without a success is not-fetched",
      true,
      {
        lastOutcome: "failed",
        lastSuccessAt: null,
        lastFailureCode: "NETWORK_ERROR",
      },
      "not-fetched",
    ],
    ["no refresh record is not-fetched", true, null, "not-fetched"],
    [
      "an undefined refresh record is not-fetched",
      true,
      undefined,
      "not-fetched",
    ],
    [
      "an empty refresh record is not-fetched",
      true,
      { lastOutcome: null, lastSuccessAt: null, lastFailureCode: null },
      "not-fetched",
    ],
  ] as const)("%s", (_name, enabled, refresh, expected) => {
    expect(projectProviderRowState(enabled, refresh)).toBe(expected);
  });

  it("is signed-out only for the failed signed-out read", () => {
    expect(projectProviderRowState(true, SIGNED_OUT_FAILURE)).toBe(
      "signed-out",
    );
  });
});

describe("signed-out row labels", () => {
  it("names the state in both locales and marks it as a warning", () => {
    expect(providerRowStateLabel(providerCopy("ja"), "signed-out")).toBe(
      "サインインしていません",
    );
    expect(providerRowStateLabel(providerCopy("en"), "signed-out")).toBe(
      "Not signed in",
    );
    expect(providerRowStateMark("signed-out")).toBe("▲");
    expect(providerRowStateLabel(providerCopy("ja"), "not-fetched")).toBe(
      "まだ取得していません",
    );
    expect(providerRowStateLabel(providerCopy("en"), "not-fetched")).toBe(
      "Not fetched yet",
    );
    expect(providerRowStateMark("not-fetched")).toBe("○");
  });
});

describe("buildProviderEntry for a project", () => {
  const input = {
    id: null,
    name: "  My projects  ",
    kind: "project" as const,
    enabled: true,
    sources: ["s3" as const],
    s3: {
      bucket: "config-bucket",
      key: "team/roles.ini",
      region: "ap-northeast-1",
    },
    deployment: {
      kind: "identity-center" as const,
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    endpoint: "http://127.0.0.1:8080",
  };

  it("builds exactly the project entry with the generated id", () => {
    const result = buildProviderEntry(input, ["s3-abc"]);
    expect(result).toEqual({
      id: "projects",
      name: "AWS projects",
      kind: "project",
      enabled: true,
    });
    expect(Object.keys(result ?? {})).toEqual([
      "id",
      "name",
      "kind",
      "enabled",
    ]);
  });

  it("keeps a supplied id without generating one", () => {
    const result = buildProviderEntry({ ...input, id: "projects" }, [
      "projects",
    ]);
    expect(result).toEqual({
      id: "projects",
      name: "AWS projects",
      kind: "project",
      enabled: true,
    });
  });

  it("throws when the generated id is already taken", () => {
    expect(() => buildProviderEntry(input, ["projects"])).toThrow(
      "PROVIDER_ID_UNAVAILABLE",
    );
  });

  it("ignores a blank name", () => {
    const result = buildProviderEntry({ ...input, name: "   " }, ["s3-abc"]);
    expect(result).toEqual({
      id: "projects",
      name: "AWS projects",
      kind: "project",
      enabled: true,
    });
    expect(Object.keys(result ?? {})).toEqual([
      "id",
      "name",
      "kind",
      "enabled",
    ]);
  });

  it("returns null for a blank s3 name", () => {
    expect(
      buildProviderEntry({ ...input, kind: "s3", name: "   " }, ["s3-abc"]),
    ).toBeNull();
  });
});

describe("providerEntryDisplayName", () => {
  it("uses the fixed localized name for projects", () => {
    const entry = {
      id: "projects",
      name: "Old name",
      kind: "project" as const,
      enabled: true,
    };
    expect(providerEntryDisplayName(providerCopy("ja"), entry)).toBe(
      "AWS のプロジェクト",
    );
    expect(providerEntryDisplayName(providerCopy("en"), entry)).toBe(
      "AWS projects",
    );
  });

  it("keeps the stored name for non-project entries", () => {
    const entry = {
      id: "loopback-abc",
      name: "Local",
      kind: "loopback" as const,
      enabled: true,
      endpoint: "http://127.0.0.1:8080",
    };
    expect(providerEntryDisplayName(providerCopy("ja"), entry)).toBe("Local");
    expect(providerEntryDisplayName(providerCopy("en"), entry)).toBe("Local");
  });
});
