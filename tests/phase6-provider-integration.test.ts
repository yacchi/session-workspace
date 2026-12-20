import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  ConfigurationProviderCoordinator,
  validateProviderCoordinatorStatus,
  type ProviderSourceScriptGateway,
} from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ScriptService } from "../src/application/script-service";
import {
  MAX_SOURCE_DATA_BYTES,
  candidateDigestMatches,
  sha256Hex,
  validateConfigCandidate,
  type ConfigurationProvider,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  validateProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  singleProviderAuthRuntimeStore,
  type ProviderAuthRuntimeRepository,
} from "../src/infrastructure/provider-auth-runtime-repository";
import type { ProviderBootstrapRepository } from "../src/infrastructure/provider-bootstrap-repository";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import type { ScriptRepository } from "../src/infrastructure/script-repository";
import {
  validateProviderIntegrationRequest,
  validateProviderIntegrationResponse,
} from "../src/shared/provider-integration-messages";
import {
  validateProviderScriptBridgeRequest,
  validateProviderScriptBridgeResponse,
} from "../src/shared/provider-script-bridge";
import {
  validateProviderExtensionAction,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";
import type { ScriptObjectSource } from "../src/domain/script";

const now = 1_753_574_400_000;
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";

// One provider contribution, as a script and the bridge validator both see it.
// Typed as the s3 member because that is what this fixture is: the union would
// let a later edit give it an endpoint as well as a bucket.
const objectSource: ScriptObjectSource = {
  providerId: "s3-config",
  providerName: "Test provider",
  kind: "s3",
  identity: {
    region: "ap-northeast-1",
    bucket: "config-bucket",
    key: "workspace/config.ini",
  },
  revision: null,
  text: "{}",
  // JSON, so the extension read no profiles out of it.
  profiles: null,
};

const trustedFetch = (): TrustedProviderExtensionAction => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: "fetch-integration-1",
      type: "FETCH_CONFIGURATION_PROVIDER",
      payload: { providerId: "s3-config" },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!action) throw new Error("Trusted action expected");
  return action;
};

const repositories = () => {
  const active = {
    value: null as ActiveConfiguration | null,
    read: vi.fn(async () =>
      active.value ? structuredClone(active.value) : null,
    ),
    write: vi.fn(async (value: ActiveConfiguration) => {
      active.value = structuredClone(value);
    }),
  };
  const auth: ProviderAuthRuntimeRepository & {
    value: ProviderAuthRuntime | null;
  } = {
    value: null,
    read: vi.fn(async () => auth.value),
    write: vi.fn(async (value) => {
      auth.value = structuredClone(value);
    }),
    clear: vi.fn(async () => {
      auth.value = null;
    }),
    readLastFailure: vi.fn(async () => null),
    writeLastFailure: vi.fn(async () => undefined),
  };
  const bootstrap: ProviderBootstrapRepository = {
    read: vi.fn(async () => ({
      schemaVersion: 1 as const,
      selectedProviderId: null,
    })),
    write: vi.fn(async () => undefined),
  };
  return { active, auth, bootstrap };
};

describe("Phase 6 integrated candidate pipeline", () => {
  // ONE candidate shape. There used to be two — one that went to the script and
  // one that was activated as it arrived — and a settings field decided which.
  // A payload is a payload now, and the only question left is whether it is
  // within the transport bound.
  it("accepts a bounded payload and refuses one that is over the bound", async () => {
    const sourceText = '{"roles":[]}';
    const source = {
      schemaVersion: 1 as const,
      providerId: "s3-config",
      candidateId: "source-1",
      sourceText,
      digestSha256: await sha256Hex(sourceText),
      providerRevision: "revision-1",
      fetchedAt: now,
    };
    expect(validateConfigCandidate(source)).toBe(true);
    expect(await candidateDigestMatches(source)).toBe(true);
    expect(
      validateConfigCandidate({
        ...source,
        sourceText: "x".repeat(MAX_SOURCE_DATA_BYTES + 1),
      }),
    ).toBe(false);
    // And nothing else may ride along: a key this build has no meaning for is
    // a payload written by something that is not this build.
    expect(validateConfigCandidate({ ...source, rawIni: goodIni })).toBe(false);
    expect(validateConfigCandidate({ ...source, kind: "source-data" })).toBe(
      false,
    );
  });

  it("composes behind the gateway, then atomically activates validated INI", async () => {
    const sourceText = '{"roles":[]}';
    const candidate = {
      schemaVersion: 1 as const,
      providerId: "s3-config",
      candidateId: "source-1",
      sourceText,
      digestSha256: await sha256Hex(sourceText),
      providerRevision: "revision-1",
      fetchedAt: now,
    };
    const provider: ConfigurationProvider = {
      providerId: "s3-config",
      connect: vi.fn(async () => ({
        kind: "connected" as const,
        authRuntime: null,
      })),
      fetchCandidate: vi.fn(async () => ({
        kind: "candidate" as const,
        candidate,
      })),
      disconnect: vi.fn(async () => undefined),
    };
    const scriptGateway: ProviderSourceScriptGateway = {
      compose: vi.fn(async () => ({ ok: true as const, rawIni: goodIni })),
    };
    const { active, auth, bootstrap } = repositories();
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active as ConfigurationRepository),
      bootstrap,
      singleProviderAuthRuntimeStore(auth),
      () => now,
      undefined,
      scriptGateway,
    );
    await expect(
      coordinator.fetchAndActivate(trustedFetch()),
    ).resolves.toMatchObject({
      ok: true,
      status: { phase: "success", operation: "fetch" },
    });
    // The COMPOSITION is what is activated: this fetch's payload plus every
    // other contributor, not this fetch's payload alone.
    expect(scriptGateway.compose).toHaveBeenCalledWith([candidate]);
    expect(active.value?.rawIni).toBe(goodIni);
  });

  it("preserves last-known-good when script or activation fails", async () => {
    const { active, auth, bootstrap } = repositories();
    const service = new ConfigurationService(active as ConfigurationRepository);
    await service.activateManual(goodIni);
    const previous = structuredClone(active.value);
    const sourceText = "{}";
    const provider: ConfigurationProvider = {
      providerId: "s3-config",
      connect: vi.fn(async () => ({
        kind: "connected" as const,
        authRuntime: null,
      })),
      fetchCandidate: vi.fn(async () => ({
        kind: "candidate" as const,
        candidate: {
          schemaVersion: 1 as const,
          providerId: "s3-config",
          candidateId: "source-2",
          sourceText,
          digestSha256: await sha256Hex(sourceText),
          providerRevision: null,
          fetchedAt: now,
        },
      })),
      disconnect: vi.fn(async () => undefined),
    };
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      service,
      bootstrap,
      singleProviderAuthRuntimeStore(auth),
      () => now,
      undefined,
      {
        compose: vi.fn(async () => ({
          ok: false as const,
          code: "SCRIPT_RESULT_INVALID",
        })),
      },
    );
    expect((await coordinator.fetchAndActivate(trustedFetch())).ok).toBe(false);
    expect(active.value).toEqual(previous);
  });
});

describe("Phase 6 installed script and strict bridge", () => {
  it("runs installed local source twice and rejects nondeterminism", async () => {
    const installed = {
      schemaVersion: 1 as const,
      source: "() => ''",
      sha256: "0".repeat(64),
      installedAt: now,
      validationRevision: 1,
    };
    const repository: ScriptRepository = {
      read: vi.fn(async () => installed),
      write: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
      writable: async () => true,
    };
    let count = 0;
    const executor: ScriptExecutor = {
      validateSyntax: vi.fn(async () => ({
        ok: true as const,
        kind: "syntax-valid" as const,
      })),
      run: vi.fn(async () => ({
        ok: true as const,
        kind: "output" as const,
        output: count++ === 0 ? goodIni : `${goodIni}\n# changed`,
      })),
      inspect: vi.fn(async () => ({
        ok: false as const,
        code: "SCRIPT_RESULT_INVALID" as const,
        detail: null,
      })),
    };
    const service = new ScriptService(
      { getActive: vi.fn(async () => null) },
      repository,
      executor,
    );
    await expect(
      service.runInstalled({ sources: [objectSource] }),
    ).resolves.toEqual({ ok: false, code: "SCRIPT_NONDETERMINISTIC" });
    expect(executor.run).toHaveBeenCalledTimes(2);
  });

  it("accepts only exact bounded bridge messages and matching responses", () => {
    const nonce = "a".repeat(32);
    const request = {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_PROVIDER_SOURCE",
      payload: {
        // The script travels with the request: the page that runs it is an
        // offscreen document, which may use chrome.runtime and nothing else,
        // so it cannot read the installed script for itself.
        functionSource: "(sources) => sources[0].text",
        sources: [objectSource],
        previousIni: "",
      },
    };
    expect(validateProviderScriptBridgeRequest(request)).toEqual(request);
    expect(
      validateProviderScriptBridgeRequest({
        ...request,
        payload: { ...request.payload, credential: "forbidden" },
      }),
    ).toBeNull();
    // A request naming no script is not a request to run the default: the
    // background decides which script this run is of, and one that arrived
    // without an answer to that is malformed.
    expect(
      validateProviderScriptBridgeRequest({
        ...request,
        payload: { ...request.payload, functionSource: "" },
      }),
    ).toBeNull();
    const response = {
      protocolVersion: 1,
      nonce,
      type: "PROVIDER_SCRIPT_RESULT",
      ok: true,
      output: goodIni,
    };
    expect(validateProviderScriptBridgeResponse(response, nonce)).toEqual(
      response,
    );
    expect(
      validateProviderScriptBridgeResponse(response, "b".repeat(32)),
    ).toBeNull();
  });
});

describe("Phase 6 provider settings, messages, and UI boundary", () => {
  it("keeps defaults an empty provider list and settings credential-free", () => {
    const settings = defaultProviderIntegrationSettings();
    expect(settings.providers).toEqual([]);
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(JSON.stringify(settings)).not.toMatch(
      /accessKey|secretAccess|sessionToken|refreshToken|proofKey/i,
    );
  });

  it("strictly validates versioned settings/status/code messages", () => {
    const request = {
      protocolVersion: 1,
      requestId: "provider-status-1",
      type: "GET_PROVIDER_STATUS",
      payload: {},
    };
    expect(validateProviderIntegrationRequest(request)).toEqual(request);
    expect(
      validateProviderIntegrationRequest({ ...request, extra: true }),
    ).toBeNull();
    const response = {
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      code: null,
      status: null,
      settings: defaultProviderIntegrationSettings(),
    };
    expect(
      validateProviderIntegrationResponse(response, request.requestId),
    ).toEqual(response);

    const status = {
      schemaVersion: 1,
      phase: "success",
      providerId: "s3-config",
      operation: "fetch",
      candidate: {
        schemaVersion: 1,
        providerId: "s3-config",
        candidateId: "candidate-1",
        digestSha256: "a".repeat(64),
        providerRevision: "revision-1",
        fetchedAt: now,
      },
      failureCode: null,
    };
    expect(validateProviderCoordinatorStatus(status)).toBe(true);
    expect(
      validateProviderIntegrationResponse(
        { ...response, status },
        request.requestId,
      ),
    ).not.toBeNull();
    for (const invalidStatus of [
      {},
      { ...status, extra: true },
      { ...status, operation: "cancel" },
      {
        ...status,
        candidate: { ...status.candidate, candidateId: "x".repeat(101) },
      },
      { ...status, failureCode: "secret" },
    ])
      expect(
        validateProviderIntegrationResponse(
          { ...response, status: invalidStatus },
          request.requestId,
        ),
      ).toBeNull();

    expect(
      validateProviderIntegrationResponse(
        { ...response, ok: false, code: "PROVIDER_FAILED" },
        request.requestId,
      ),
    ).not.toBeNull();
    for (const invalid of [
      { ...response, ok: false, code: null },
      { ...response, ok: true, code: "PROVIDER_FAILED" },
      { ...response, ok: false, code: "" },
      { ...response, ok: false, code: "x".repeat(101) },
      { ...response, ok: false, code: "not-public" },
    ])
      expect(
        validateProviderIntegrationResponse(invalid, request.requestId),
      ).toBeNull();
  });

  it("wires a hidden sandbox, accessible provider controls, a restart-surviving auth runtime, and no inline handlers", () => {
    const popup = readFileSync(
      new URL("../src/popup.ts", import.meta.url),
      "utf8",
    );
    const worker = readFileSync(
      new URL("../src/background/service-worker.ts", import.meta.url),
      "utf8",
    );
    const options = readFileSync(
      new URL("../src/options.ts", import.meta.url),
      "utf8",
    );
    const panel = readFileSync(
      new URL("../src/application/provider-status-panel.ts", import.meta.url),
      "utf8",
    );
    const html = readFileSync(
      new URL("../popup.html", import.meta.url),
      "utf8",
    );
    const optionsHtml = readFileSync(
      new URL("../options.html", import.meta.url),
      "utf8",
    );
    // The sandbox belongs to the script host, and the host lives on a
    // page the BACKGROUND opens — not on whichever window happened to be open.
    // Hosting it here made every refresh depend on this popup being open, and
    // the scheduled one runs precisely when it is not.
    expect(popup).not.toContain("installScriptHost(");
    expect(
      readFileSync(new URL("../src/offscreen.ts", import.meta.url), "utf8"),
    ).toContain("installScriptHost(");
    expect(
      readFileSync(
        new URL("../src/application/script-host.ts", import.meta.url),
        "utf8",
      ),
    ).toContain("new SandboxFrame()");
    expect(worker).toContain("ChromeOffscreenScriptRunner");
    expect(panel).toContain('setAttribute("aria-live", "polite")');
    expect(options).toContain('"SAVE_PROVIDER_SETTINGS"');
    expect(worker).toContain("providerRuntime.initialize(retiredSyncImport)");
    // The startup clear is gone on purpose: surviving a browser restart is the
    // whole point of the split runtime, and chrome.storage.session still drops
    // the AWS credentials by itself.
    expect(worker).not.toContain("providerAuth.clear()");
    expect(worker).toContain("SplitProviderAuthRuntimeStore");
    expect(html).not.toMatch(/\son\w+=/i);
    expect(optionsHtml).not.toMatch(/\son\w+=/i);
  });

  it("keeps provider origins optional without inventing a named local-network permission", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"),
    ) as Record<string, unknown>;

    expect(manifest.host_permissions).toEqual([
      "https://*.console.aws.amazon.com/*",
      "https://*.signin.aws.amazon.com/*",
    ]);
    expect(manifest.optional_host_permissions).toEqual([
      "https://*.amazonaws.com/*",
      "http://127.0.0.1/*",
      "https://*.app.aws/*",
    ]);
    expect(manifest).not.toHaveProperty("optional_permissions");
    expect(JSON.stringify(manifest)).not.toContain("localNetworkAccess");
  });
});
