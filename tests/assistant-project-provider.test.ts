import { describe, expect, it } from "vitest";

import {
  planProviders,
  providersPlanNeedsConfirmation,
} from "../src/application/assistant-proposal";
import { providersContext } from "../src/application/assistant-reply";
import type { ProviderEntry } from "../src/domain/provider-integration";
import type { SignedInUser } from "../src/domain/identity-center-authorization";

const PROJECT: ProviderEntry = {
  id: "projects",
  name: "AWS projects",
  kind: "project",
  enabled: true,
};

const S3: ProviderEntry = {
  id: "s3-aaaa1111",
  name: "Example reader",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-bucket",
  key: "acl-expanded.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example-portal.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "111122223333",
    roleName: "ReaderRole",
  },
  derivedFrom: null,
};

const S3_PROJECTS: ProviderEntry = { ...S3, id: "projects" };

const USER: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: null,
};

const text = (entries: unknown[]): string => JSON.stringify(entries);

const withoutDerived = (entry: ProviderEntry) => {
  const copy: Record<string, unknown> = { ...entry };
  delete copy.derivedFrom;
  return copy;
};

describe("Proposing a project entry in the provider list", () => {
  it("accepts a proposal that echoes the existing project entry", () => {
    const plan = planProviders(text([PROJECT, withoutDerived(S3)]), [
      PROJECT,
      S3,
    ]);
    expect(plan).toEqual({
      ok: true,
      providers: [PROJECT, S3],
      added: [],
      removed: [],
      changed: [],
    });
  });

  it("gives a project entry without a name the fixed name", () => {
    const plan = planProviders(text([{ kind: "project", enabled: true }]), [
      S3,
    ]);
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.providers[0]).toEqual(PROJECT);
    expect(plan.added).toEqual([{ id: "projects", name: "AWS projects" }]);
  });

  it.each(["", "Renamed", 42])(
    "replaces a project entry name %s with the fixed name",
    (name) => {
      const plan = planProviders(
        text([{ name, kind: "project", enabled: true }]),
        [],
      );
      expect(plan.ok).toBe(true);
      if (!plan.ok) return;
      expect(plan.providers[0]).toEqual(PROJECT);
    },
  );

  it("rejects an extra key on a project entry without a name", () => {
    expect(
      planProviders(
        text([
          {
            kind: "project",
            enabled: true,
            endpoint: "http://127.0.0.1:8787/acl",
          },
        ]),
        [],
      ),
    ).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
  });

  it("still requires a name for an s3 entry", () => {
    const item = withoutDerived(S3);
    delete item.name;
    expect(planProviders(text([item]), [S3])).toEqual({
      ok: false,
      code: "PROVIDERS_INVALID",
    });
  });

  it("gives a project entry added without an id the id projects and no derivedFrom", () => {
    const plan = planProviders(
      text([{ name: "AWS projects", kind: "project", enabled: true }]),
      [S3],
    );
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.providers[0]).toEqual(PROJECT);
    expect(plan.added).toEqual([{ id: "projects", name: "AWS projects" }]);
    expect(plan.removed).toEqual([{ id: S3.id, name: S3.name }]);
    expect(providersPlanNeedsConfirmation(plan)).toBe(true);
  });

  it("answers PROVIDERS_INVALID instead of throwing when projects is taken by an s3 entry", () => {
    let result: unknown;
    expect(() => {
      result = planProviders(
        text([{ name: "AWS projects", kind: "project", enabled: true }]),
        [S3_PROJECTS],
      );
    }).not.toThrow();
    expect(result).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
  });

  it("answers PROVIDERS_INVALID instead of throwing when a second project entry is added without an id", () => {
    let result: unknown;
    expect(() => {
      result = planProviders(
        text([PROJECT, { name: "Again", kind: "project", enabled: true }]),
        [PROJECT],
      );
    }).not.toThrow();
    expect(result).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
  });

  it("rejects a project entry that carries a loopback endpoint", () => {
    expect(
      planProviders(
        text([
          {
            name: "AWS projects",
            kind: "project",
            enabled: true,
            endpoint: "http://127.0.0.1:8787/acl",
          },
        ]),
        [],
      ),
    ).toEqual({ ok: false, code: "PROVIDERS_INVALID" });
  });
});

describe("Describing the providers to the assistant", () => {
  it("omits values and signedIn for a project entry and keeps the s3 shape", () => {
    expect(
      providersContext([PROJECT, S3], false, {
        projects: USER,
        "s3-aaaa1111": USER,
      }),
    ).toEqual([
      { id: "projects", kind: "project", enabled: true },
      {
        id: "s3-aaaa1111",
        kind: "s3",
        enabled: true,
        sources: ["identity-center", "s3"],
        fetchIdentity: "assignment",
        derivedFrom: false,
        signedIn: { observed: true },
      },
    ]);
  });

  it("gives a project entry its values without signedIn", () => {
    expect(providersContext([PROJECT], true, { projects: USER })).toEqual([
      { id: "projects", name: "AWS projects", kind: "project", enabled: true },
    ]);
  });
});
