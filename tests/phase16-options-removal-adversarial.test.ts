// Adversarial coverage for the removal of the separate script-options
// setting: those values now live as constants inside the script itself. These
// tests probe exactly the two places that removal could silently regress:
// a stored settings blob written by an older build that still carries the
// field, and the cache key that used to include an options fingerprint.

import { describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import type { ProviderSourceScriptResult } from "../src/application/configuration-provider-coordinator";
import {
  sha256Hex,
  type ConfigCandidate,
} from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  migrateProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

class MemoryArea {
  readonly value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

const iniFor = (roleName: string): string =>
  `[safe]\naws_account_id=000000000000\nrole_name=${roleName}\n`;

describe("phase16 options-removal adversarial", () => {
  it("loads a settings blob written before the options field was removed, without resurrecting the field or losing the provider", () => {
    // Exactly what a pre-removal build (schema version 1, single-slot shape)
    // would have persisted: the now-gone scriptOptions sitting alongside a
    // real S3 provider and its deployment.
    const legacyStored = {
      schemaVersion: 1,
      selectedProviderId: "s3-config",
      // The field this whole removal was about. An older machine, or an older
      // version of this very machine, could still have written it.
      scriptOptions: { user: "alice", region: "us-east-1" },
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        oidcRegion: "us-east-1",
        accountId: "111111111111",
        roleName: "AdministratorAccess",
      },
      s3: {
        schemaVersion: 1,
        providerId: "s3-config",
        region: "us-east-1",
        bucket: "legacy-config-bucket",
        key: "workspace/config.ini",
        expectedETag: null,
        expectedVersionId: null,
        expectedSchema: null,
        authOrigins: [],
      },
      loopback: null,
    };

    const migrated = migrateProviderIntegrationSettings(legacyStored);

    // The provider survived the migration...
    expect(migrated.providers).toHaveLength(1);
    expect(migrated.providers[0]).toMatchObject({
      id: "s3-config",
      kind: "s3",
      sources: ["s3"],
      bucket: "legacy-config-bucket",
      key: "workspace/config.ini",
    });
    // ...but nothing in the migrated shape carries the removed field forward,
    // under any name: the current schema has exactly two top-level keys.
    expect(Object.keys(migrated)).toEqual(["schemaVersion", "providers"]);
    expect(migrated).not.toHaveProperty("scriptOptions");
    expect(JSON.stringify(migrated)).not.toContain("scriptOptions");
    // And the result is itself a value this build considers well-formed, so a
    // save immediately after loading does not just re-persist the same
    // problem.
    expect(migrateProviderIntegrationSettings(migrated)).toEqual(migrated);
  });

  it("falls back to the empty default, rather than throwing, when a pre-removal blob names no usable provider", () => {
    // The manual-only case: no S3, no loopback, just the removed options
    // field left over from before. There is nothing to salvage, so this must
    // produce the same empty default a fresh install would — not an
    // exception, and not a settings object with scriptOptions echoed back.
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 1,
      selectedProviderId: "manual",
      scriptOptions: { user: "alice" },
      awsDeployment: null,
      s3: null,
      loopback: null,
    });
    expect(migrated).toEqual(defaultProviderIntegrationSettings());
    expect(migrated).not.toHaveProperty("scriptOptions");
  });

  it("invalidates the script cache when the installed script changes only by whitespace", async () => {
    // The script is the only user-controlled input to a run now, so its
    // digest has to be sensitive to a change a human would call trivial. Two
    // scripts that a naive "normalize before hashing" step could fold
    // together: identical logic, differing by one inserted blank line.
    const scriptA = "sources => [];\n";
    const scriptB = "sources => [];\n\n";
    expect(scriptA).not.toBe(scriptB);

    const shaA = await sha256Hex(scriptA);
    const shaB = await sha256Hex(scriptB);
    // The premise of the test: the two scripts really do hash differently, so
    // a cache keyed on the digest has something to catch.
    expect(shaA).not.toBe(shaB);

    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    const state = { sha256: shaA as string | null };
    const inputs: ScriptInputs = {
      scriptSha256: async () => state.sha256,
      providerSources: async () => [
        {
          providerId: "s3-config",
          providerName: "Test provider",
          sourceKind: "s3" as const,
        },
      ],
    };
    let calls = 0;
    const runner: ScriptRunner = {
      run: async (): Promise<ProviderSourceScriptResult> => {
        calls += 1;
        return { ok: true, rawIni: iniFor("Admin") };
      },
    };
    const script = new CachedSourceScript(runner, repository, inputs);
    const candidate: ConfigCandidate = {
      schemaVersion: 1,
      providerId: "s3-config",
      candidateId: "candidate-1",
      sourceText: '{"roles":[]}',
      digestSha256: await sha256Hex('{"roles":[]}'),
      providerRevision: "etag-1",
      fetchedAt: 1_753_574_400_000,
      // What a connection stamps on every candidate it hands back.
      sourceIdentity: {
        kind: "s3",
        providerName: "Test provider",
        region: "us-east-1",
        bucket: "b",
        key: "k",
      },
    };

    await script.run([candidate]);
    expect(calls).toBe(1);

    // Nothing changed: a second resolve against the same script must be a
    // hit, not a re-run.
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(calls).toBe(1);

    // Whitespace-only edit installed. This alone must be enough to miss the
    // cache and re-run the script.
    state.sha256 = shaB;
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(calls).toBe(2);
  });
});
