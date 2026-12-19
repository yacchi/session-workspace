import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { parseIni, IniParseError } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import { validateRequest } from "../src/shared/messages";
import { validateResponse, routeRequest } from "../src/shared/messages";
import { ChromeStorageConfigurationRepository } from "../src/infrastructure/storage-repository";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// A comment is a WHOLE line, and a value is exactly what is written after the
// separator. Both were once otherwise here: `sws_auto_renew = TrUe ; comment` used
// to parse as `TrUe`, and `"quoted # value"` used to lose its quotes. Measured
// against botocore 1.43.65 on 2026-08-06, AWS does neither \u2014 see
// spec/aws-config-ini-\u4ED5\u69D8.md \u00A72.4.
const fixture =
  "\uFEFF# comment\r\n" +
  "[profile base]\r\naws_account_id = 123456789012\r\nrole_name = BaseRole\r\ntarget_region = us-east-1\r\n\r\n" +
  "[child]\r\nrole_arn = arn:aws:iam::123456789012:role/team/ReadOnly\r\nsource_profile = base\r\n" +
  "; a comment of its own line\r\n" +
  'sws_auto_renew = TrUe\r\nvalue = "quoted # value"\r\n' +
  "[target]\r\naws_account_id = 123456789012\r\nrole_name = Admin\r\nsource_profile = base\r\n";

describe("Phase 1 configuration domain", () => {
  it("parses the sanitized Phase 1 fixture file", () => {
    const input = readFileSync(
      resolve(import.meta.dirname, "fixtures/aesr/phase1.ini"),
      "utf8",
    );
    expect(parseIni(input).profiles.map((profile) => profile.name)).toEqual([
      "management",
      "read-only",
      "admin",
    ]);
  });
  it("parses normalized sections, comments, quotes, CRLF, BOM, and unknown keys", () => {
    const parsed = parseIni(fixture);
    expect(parsed.profiles.map((p) => p.name)).toEqual([
      "base",
      "child",
      "target",
    ]);
    // The quotes are part of the value, and so is the `#`: AWS strips neither.
    expect(parsed.profiles[1].values.value).toBe('"quoted # value"');
    expect(parsed.profiles[1].values.sws_auto_renew).toBe("TrUe");
  });
  it("resolves role paths and source identity", () => {
    const graph = resolveConfiguration(parseIni(fixture));
    expect(graph.entryProfileNames).toEqual(["child", "target"]);
    expect(graph.profilesByName.child.roleName).toBe("team/ReadOnly");
    expect(graph.profilesByName.child.sourceIdentityMatcher).toEqual({
      accountRef: "123456789012",
      roleName: "BaseRole",
    });
    expect(graph.profilesByName.child.arwAutoRenew).toBe(true);
  });
  it("fails closed on an invalid auto-renew value", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id=123456789012\nrole_name=Role\nsws_auto_renew=maybe",
      ),
    );
    expect(graph.entryProfileNames).toEqual(["base"]);
    expect(graph.profilesByName.base.arwAutoRenew).toBe(false);
    expect(graph.diagnostics.some((d) => d.code === "INVALID_BOOLEAN")).toBe(
      true,
    );
  });
  it("inherits only target_region and rejects target conflicts and cycles", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id=123456789012\nrole_name=Base\nregion=eu-west-1\ntarget_region=us-west-2\n" +
          "[child]\nsource_profile=base\n" +
          "[conflict]\nrole_arn=arn:aws:iam::123456789012:role/One\naws_account_id=123456789012\nrole_name=Two\n" +
          "[cycle-a]\nsource_profile=cycle-b\naws_account_id=123456789012\nrole_name=A\n" +
          "[cycle-b]\nsource_profile=cycle-a\naws_account_id=123456789012\nrole_name=B\n",
      ),
    );
    expect(graph.profilesByName.child.region).toBe("us-west-2");
    expect(graph.profilesByName.conflict.usable).toBe(false);
    expect(
      graph.profilesByName.conflict.diagnostics.some(
        (d) => d.code === "PROFILE_TARGET_CONFLICT",
      ),
    ).toBe(true);
    expect(graph.profilesByName["cycle-a"].usable).toBe(false);
    expect(graph.profilesByName["cycle-b"].usable).toBe(false);
  });
  it("recovers from duplicate normalized sections and keys, and names the line", () => {
    // The duplicate costs the repeat, not the file. The first value stands and
    // the reader is told which line was folded in — in strict mode as an error,
    // because a file they typed is a file they can fix.
    const sections = parseIni("[profile A]\nrole_name=x\n[ A ]\nrole_name=y");
    expect(sections.profiles.map((p) => p.name)).toEqual(["A"]);
    expect(sections.profiles[0].values.role_name).toBe("x");
    expect(sections.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "A",
        message: "Duplicate section merged into the first occurrence.",
        line: 3,
      },
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "A",
        key: "role_name",
        message: "Duplicate key kept the first value.",
        line: 4,
      },
    ]);

    const keys = parseIni("[a]\nrole_name=x\nROLE_NAME=y");
    expect(keys.profiles[0].values.role_name).toBe("x");
    expect(keys.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "a",
        key: "role_name",
        message: "Duplicate key kept the first value.",
        line: 3,
      },
    ]);
  });
  it("validates versioned messages and rejects extra payload fields", () => {
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "request-1",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: {},
      })?.type,
    ).toBe("GET_ACTIVE_CONFIGURATION");
    expect(
      validateRequest({
        protocolVersion: 2,
        requestId: "request-1",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: {},
      }),
    ).toBeNull();
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "request-1",
        type: "ACTIVATE_MANUAL_CONFIGURATION",
        payload: { rawIni: "[x]", extra: true },
      }),
    ).toBeNull();
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "request-1",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: {},
        extra: true,
      }),
    ).toBeNull();
  });
  it("keeps last known good configuration on failed activation", async () => {
    let stored: ActiveConfiguration | null = null;
    let writes = 0;
    const repository: ConfigurationRepository = {
      read: async () => stored,
      write: async (value) => {
        stored = value;
        writes += 1;
      },
    };
    const service = new ConfigurationService(repository);
    const good = await service.activateManual(
      "[base]\naws_account_id=123456789012\nrole_name=Role",
    );
    const bad = await service.activateManual("[broken]\nrole_name=");
    expect(good.ok).toBe(true);
    expect(bad.ok).toBe(false);
    expect((stored as ActiveConfiguration | null)?.revision).toBe(1);
    expect(writes).toBe(1);
  });

  it("activates a manual configuration that declares no profile", async () => {
    let stored: ActiveConfiguration | null = null;
    const service = new ConfigurationService({
      read: async () => stored,
      write: async (value) => {
        stored = value;
      },
    });
    const text =
      "[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n\n" +
      "[sws-settings]\nconsole_tab_grouping = true\n\n[sws-tag admin]\nlisted = always\n";
    const result = await service.activateManual(text);
    expect(result.ok).toBe(true);
    expect((stored as ActiveConfiguration | null)?.rawIni).toBe(text);

    const garbage = await service.activateManual("[broken\nrole_name=x");
    expect(garbage.ok).toBe(false);
    const provided = await service.activateProvided(text);
    expect(provided.ok).toBe(false);
  });

  it("requires explicit aliases and keeps base target defaults separate from source identity", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_alias=ops\nrole_name=AWSReservedSSO_ReadOnly_0123456789abcdef\ntarget_role_name=ChildRole\ntarget_region=us-west-2\nregion=eu-west-1\n" +
          "[child]\nsource_profile=base\n" +
          "[implicit]\naws_account_id=not an alias\nrole_name=Bad\n",
      ),
    );
    expect(graph.profilesByName.child.roleName).toBe("ChildRole");
    expect(graph.profilesByName.child.region).toBe("us-west-2");
    expect(graph.profilesByName.child.sourceProfileName).toBe("base");
    expect(graph.profilesByName.child.sourceIdentityMatcher?.roleName).toBe(
      "ReadOnly",
    );
    expect(graph.profilesByName.implicit.usable).toBe(false);
    expect(JSON.stringify(graph.diagnostics)).not.toContain("not an alias");
  });

  it("treats source bases as non-switchable", async () => {
    let writes = 0;
    const repository: ConfigurationRepository = {
      read: async () => null,
      write: async () => {
        writes += 1;
      },
    };
    const service = new ConfigurationService(repository);
    const result = await service.activateManual(
      "[base]\naws_account_id=123456789012\nrole_name=Base\n" +
        "[child]\nsource_profile=base\n" +
        "[independent]\naws_account_id=123456789012\nrole_name=Other\n",
    );
    expect(result.ok).toBe(true);
    expect(result.ok && result.active.graph.entryProfileNames).toEqual([
      "independent",
    ]);
    expect(writes).toBe(1);
  });

  // A tampered DERIVED value must not be honoured. It is not honoured because
  // it is never read: the graph is recomputed from the INI, which is the only
  // part of the record that is not derivable from another part.
  //
  // This used to be enforced by comparing the stored record against a freshly
  // derived one and discarding the whole thing on any difference — which also
  // discarded every record written by a build whose resolver said anything
  // differently. Improving one diagnostic MESSAGE deleted the configuration of
  // every user whose file produced it, on the update that shipped it.
  it("ignores a tampered graph instead of returning it", async () => {
    let stored: unknown;
    const area = {
      get: async () => ({ "configuration.active": stored }),
      set: async (value: unknown) => {
        stored = (value as Record<string, unknown>)["configuration.active"];
      },
    } as unknown as chrome.storage.StorageArea;
    const repository = new ChromeStorageConfigurationRepository(area);
    const service = new ConfigurationService(repository);
    const result = await service.activateManual(
      "[base]\naws_account_id=123456789012\nrole_name=Role",
    );
    expect(result.ok).toBe(true);
    expect(await repository.read()).not.toBeNull();
    const candidate = stored as Record<string, unknown>;
    (candidate.graph as Record<string, unknown>).entryProfileNames = [];

    // Not null — the configuration is still there — and not the tampered value.
    const read = await repository.read();
    expect(read).not.toBeNull();
    expect(read?.graph.entryProfileNames).toEqual(["base"]);
  });

  // The update path this repository exists on. A record written by an older
  // build carries whatever that build derived; this one derives its own.
  it("returns a record written by a build whose resolver said something else", async () => {
    let stored: unknown;
    const area = {
      get: async () => ({ "configuration.active": stored }),
      set: async (value: unknown) => {
        stored = (value as Record<string, unknown>)["configuration.active"];
      },
    } as unknown as chrome.storage.StorageArea;
    const repository = new ChromeStorageConfigurationRepository(area);
    const rawIni =
      "[base]\naws_account_id=123456789012\nrole_name=Base\n" +
      "sws_entry=maybe\nsws_elevate_to=missing, independent\n" +
      "[child]\nsource_profile=base\naws_account_id=123456789012\n" +
      "role_name=Child\nsws_entry=false\n" +
      "[independent]\naws_account_id=222222222222\nrole_name=Other\n" +
      "sws_entry=true\n";
    const result = await new ConfigurationService(repository).activateManual(
      rawIni,
    );
    expect(result.ok).toBe(true);
    const candidate = stored as {
      graph: {
        profilesByName: Record<string, Record<string, unknown>>;
        diagnostics: Array<Record<string, unknown>>;
      } & Record<string, unknown>;
      diagnostics: Array<Record<string, unknown>>;
    };
    candidate.graph.mode = "workflow";
    candidate.graph.elevationTargetsBySource = { base: ["independent"] };
    for (const [name, profile] of Object.entries(
      candidate.graph.profilesByName,
    )) {
      profile.arwEntry = name === "independent";
      profile.elevationTargets = name === "base" ? ["independent"] : [];
    }
    const oldDiagnostic = {
      severity: "warning",
      code: "ELEVATION_TARGET_UNRESOLVED",
      message: "Elevation target is unavailable.",
      profile: "base",
      key: "sws_elevate_to",
    };
    candidate.graph.diagnostics.push(oldDiagnostic);
    candidate.diagnostics.push({ ...oldDiagnostic });
    for (const item of candidate.diagnostics) item.message = "Something else.";

    const read = await repository.read();

    expect(read).not.toBeNull();
    expect(read?.graph.entryProfileNames).toEqual(["child", "independent"]);
    expect("mode" in (read?.graph ?? {})).toBe(false);
    expect("elevationTargetsBySource" in (read?.graph ?? {})).toBe(false);
    expect(
      Object.values(read?.graph.profilesByName ?? {}).every(
        (profile) =>
          !("arwEntry" in profile) && !("elevationTargets" in profile),
      ),
    ).toBe(true);
    expect(
      read?.diagnostics.some((item) =>
        [
          "ELEVATION_TARGET_UNRESOLVED",
          "WORKFLOW_HAS_NO_ENTRY",
          "INVALID_BOOLEAN",
        ].includes(item.code),
      ),
    ).toBe(false);
    expect(read?.diagnostics.map((item) => item.message)).not.toContain(
      "Something else.",
    );
  });

  it("validates response shape and exact popup sender boundary", async () => {
    expect(
      validateResponse({
        protocolVersion: 1,
        requestId: "x",
        ok: true,
        active: null,
      }),
    ).toBeTruthy();
    expect(
      validateResponse({
        protocolVersion: 1,
        requestId: "x",
        ok: true,
        active: {},
      }),
    ).toBeNull();
    const previous = (globalThis as Record<string, unknown>).chrome;
    (globalThis as Record<string, unknown>).chrome = { runtime: { id: "ext" } };
    const service = {
      getActive: async () => null,
      activateManual: async () => {
        throw new Error("unexpected");
      },
    } as unknown as ConfigurationService;
    const request = {
      protocolVersion: 1,
      requestId: "x",
      type: "GET_ACTIVE_CONFIGURATION",
      payload: {},
    };
    const trusted = await routeRequest(service, request, {
      id: "ext",
      url: "chrome-extension://ext/popup.html",
    } as chrome.runtime.MessageSender);
    // The manual INI editor lives on the options page now, so options.html is
    // a legitimate configuration sender; it is options_ui with open_in_tab and
    // therefore always reports a tab.
    const options = await routeRequest(service, request, {
      id: "ext",
      url: "chrome-extension://ext/options.html",
      tab: { id: 7 },
    } as chrome.runtime.MessageSender);
    const untrusted = await routeRequest(service, request, {
      id: "ext",
      url: "chrome-extension://ext/sandbox.html",
    } as chrome.runtime.MessageSender);
    expect(trusted.ok).toBe(true);
    expect(options.ok).toBe(true);
    expect(untrusted.ok).toBe(false);
    (globalThis as Record<string, unknown>).chrome = previous;
  });

  it("reports every malformed Phase 1 INI boundary instead of losing the file", () => {
    // A malformed line costs that line. What is left over decides the rest:
    // here only the unterminated header takes the whole file with it, and it
    // does so because nothing is left afterwards, not because the header was
    // bad — a file with no profile at all cannot be activated.
    let threw: unknown = null;
    try {
      parseIni("[broken\nrole_name=x");
    } catch (error) {
      threw = error;
    }
    expect(threw).toBeInstanceOf(IniParseError);
    if (threw instanceof IniParseError) {
      expect(threw.diagnostics).toEqual([
        {
          severity: "error",
          code: "CONFIG_PARSE_FAILED",
          message: "No configuration profiles were found.",
        },
        {
          severity: "error",
          code: "CONFIG_PARSE_RECOVERED",
          message: "Skipped a malformed section header and its contents.",
          line: 1,
        },
      ]);
    }

    // A key line with no separator, and a line whose key is empty: the profile
    // above them survives and each defect is reported with its line number.
    for (const input of ["[ok]\nrole_name x", "[ok]\n= x"]) {
      const parsed = parseIni(input);
      expect(parsed.profiles.map((p) => p.name)).toEqual(["ok"]);
      expect(parsed.profiles[0].values).toEqual({});
      expect(parsed.diagnostics).toEqual([
        {
          severity: "error",
          code: "CONFIG_PARSE_RECOVERED",
          profile: "ok",
          message: "Skipped a malformed line.",
          line: 2,
        },
      ]);
    }

    // NOT malformed, though it was treated as such: an unpaired quote is a
    // value that begins with a quote character. AWS reads it that way, and a
    // parser that rejects the file instead disagrees with the CLI about a file
    // the CLI is perfectly happy with.
    expect(
      parseIni('[ok]\nrole_name="unclosed').profiles[0].values.role_name,
    ).toBe('"unclosed');
  });

  it("preserves exact-case profile identity while normalizing configured prefixes", () => {
    const parsed = parseIni(
      "[profile Alpha]\naws_account_id=123456789012\nrole_name=A\n[ALPHA]\nrole_name=B\n[child]\nsource_profile=Alpha\naws_account_id=123456789012\nrole_name=C",
    );
    expect(parsed.profiles.map((p) => p.name)).toEqual([
      "Alpha",
      "ALPHA",
      "child",
    ]);
    const graph = resolveConfiguration(parsed);
    expect(graph.profilesByName.child.sourceProfileName).toBe("Alpha");
    expect(graph.profilesByName.child.sourceIdentityMatcher?.roleName).toBe(
      "A",
    );
  });

  it("keeps source-only bases valid without making them targets", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_alias=operations\nrole_name=AWSReservedSSO_ReadOnly_0123456789abcdef\n" +
          "[child]\nsource_profile=base\naws_account_id=acct-alias\nrole_name=ReadOnly\n" +
          "[target-default]\nsource_profile=base\naws_account_id=acct-two\nrole_name=Other",
      ),
    );
    expect(graph.profilesByName.base).toMatchObject({
      accountRef: "operations",
      targetRoleName: null,
      usable: false,
    });
    expect(graph.profilesByName.base.sourceIdentityMatcher).toEqual({
      accountRef: "operations",
      roleName: "ReadOnly",
    });
    expect(graph.profilesByName.child.usable).toBe(true);
    expect(graph.entryProfileNames).toEqual(["child", "target-default"]);
  });

  it("requires target-local account identity and ignores invalid display fields for usability", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id=123456789012\ntarget_role_name=Inherited\n" +
          "[missing-account]\nsource_profile=base\n" +
          "[good]\nsource_profile=base\naws_account_id=acct\nrole_name=Role\ncolor=nope\nimage=file:///private/raw",
      ),
    );
    expect(graph.profilesByName["missing-account"].usable).toBe(false);
    expect(graph.profilesByName.good).toMatchObject({
      usable: true,
      color: null,
      image: null,
    });
    expect(
      graph.profilesByName.good.diagnostics.filter(
        (d) => d.code === "INVALID_VALUE",
      ),
    ).toHaveLength(2);
    expect(
      graph.profilesByName.good.diagnostics
        .filter((d) => d.code === "INVALID_VALUE")
        .every((d) => d.severity === "warning"),
    ).toBe(true);
  });

  // The name the assumed session takes is the person's own answer to "who was
  // this", and until it was read here the issuing path had only the last
  // Identity Center sign-in this browser happened to hold — absent on exactly
  // the browser that needs to issue. 実測 2026-09-01.
  it("reads role_session_name, and drops one AWS would refuse", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[named]\naws_account_id=123456789012\nrole_name=Role\n" +
          "role_session_name=someone@example.com\n" +
          "[bad]\naws_account_id=123456789012\nrole_name=Role\n" +
          "role_session_name=not a session name\n" +
          "[silent]\naws_account_id=123456789012\nrole_name=Role\n",
      ),
    );
    expect(graph.profilesByName.named.roleSessionName).toBe(
      "someone@example.com",
    );
    expect(graph.profilesByName.silent.roleSessionName).toBeNull();
    // Dropped rather than sent: STS would refuse the space. The profile stays
    // switchable, so it is a warning and not a reason to hide the profile.
    expect(graph.profilesByName.bad.roleSessionName).toBeNull();
    expect(graph.profilesByName.bad.usable).toBe(true);
    expect(
      graph.profilesByName.bad.diagnostics.filter(
        (d) => d.code === "INVALID_VALUE" && d.severity === "warning",
      ),
    ).toHaveLength(1);
  });

  it("round-trips storage through JSON and rejects tampered active values", async () => {
    let stored: unknown;
    const area = {
      get: async () => ({ "configuration.active": stored }),
      set: async (value: unknown) => {
        stored = JSON.parse(
          JSON.stringify(
            (value as Record<string, unknown>)["configuration.active"],
          ),
        );
      },
    } as unknown as chrome.storage.StorageArea;
    const repository = new ChromeStorageConfigurationRepository(area);
    const service = new ConfigurationService(repository);
    const result = await service.activateManual(
      "[base]\naws_account_id=123456789012\nrole_name=Role",
    );
    expect(result.ok).toBe(true);
    expect(await repository.read()).not.toBeNull();
    const original = stored;
    for (const [field, value] of [
      ["schemaVersion", 2],
      ["revision", 0],
      ["revision", 1.5],
      ["rawIni", "[broken"],
    ] as const) {
      const candidate = JSON.parse(JSON.stringify(original)) as Record<
        string,
        unknown
      >;
      candidate[field] = value;
      stored = candidate;
      expect(await repository.read()).toBeNull();
    }
    // The derived parts are recomputed rather than trusted, so tampering with
    // them changes nothing that reaches a caller.
    const graphTampered = JSON.parse(JSON.stringify(original)) as {
      graph: Record<string, unknown>;
    };
    graphTampered.graph.profilesByName = {};
    stored = graphTampered;
    expect(
      Object.keys((await repository.read())?.graph.profilesByName ?? {}),
    ).toEqual(["base"]);

    const diagnosticTampered = JSON.parse(JSON.stringify(original)) as {
      diagnostics: unknown[];
    };
    diagnosticTampered.diagnostics = [
      { severity: "error", code: "INVALID_VALUE", message: "x" },
    ];
    stored = diagnosticTampered;
    expect(
      (await repository.read())?.diagnostics.map((item) => item.message),
    ).not.toContain("x");
  });

  it("keeps auto-renew exact-profile and false by default", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id=123456789012\nrole_name=Source\nsws_auto_renew= TRUE \n" +
          "[child]\nsource_profile=base\naws_account_id=target-alias\nrole_name=Role\n" +
          "[invalid]\naws_account_id=another-alias\nrole_name=Other\nsws_auto_renew=enabled\n",
      ),
    );
    expect(graph.profilesByName.base.arwAutoRenew).toBe(true);
    expect(graph.profilesByName.child.arwAutoRenew).toBe(false);
    expect(graph.profilesByName.invalid.arwAutoRenew).toBe(false);
    expect(graph.entryProfileNames).toEqual(["child", "invalid"]);
  });

  it("never inherits a target account or a base ordinary region", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id=123456789012\nregion=eu-west-1\ntarget_role_name=Default\n" +
          "[missing-account]\nsource_profile=base\n" +
          "[own]\nsource_profile=base\naws_account_id=own-alias\nregion=ap-northeast-1\n",
      ),
    );
    expect(graph.profilesByName["missing-account"]).toMatchObject({
      accountRef: "",
      roleName: "Default",
      region: null,
      usable: false,
    });
    expect(graph.profilesByName.own).toMatchObject({
      accountRef: "own-alias",
      roleName: "Default",
      region: "ap-northeast-1",
      usable: true,
    });
  });

  it("invalidates missing and cyclic source dependents without affecting unrelated roles", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[missing-child]\nsource_profile=missing\naws_account_id=missing-target\nrole_name=Role\n" +
          "[cycle-a]\nsource_profile=cycle-b\naws_account_id=cycle-a-account\nrole_name=A\n" +
          "[cycle-b]\nsource_profile=cycle-a\naws_account_id=cycle-b-account\nrole_name=B\n" +
          "[cycle-child]\nsource_profile=cycle-a\naws_account_id=cycle-child-account\nrole_name=C\n" +
          "[usable]\naws_account_id=usable-account\nrole_name=Usable\n",
      ),
    );
    expect(graph.profilesByName["missing-child"].usable).toBe(false);
    expect(graph.profilesByName["cycle-child"].usable).toBe(false);
    expect(graph.entryProfileNames).toEqual(["usable"]);
  });

  it("rejects base-only activation and increments successful revisions once", async () => {
    let stored: ActiveConfiguration | null = null;
    let writes = 0;
    const repository: ConfigurationRepository = {
      read: async () => stored,
      write: async (value) => {
        stored = value;
        writes += 1;
      },
    };
    const service = new ConfigurationService(repository);
    const baseOnly = await service.activateManual(
      "[base]\naws_account_alias=source\n" +
        "[broken-child]\nsource_profile=base\nrole_name=Role\n",
    );
    expect(baseOnly.ok).toBe(false);
    expect(writes).toBe(0);
    const first = await service.activateManual(
      "[one]\naws_account_id=one-account\nrole_name=One",
    );
    const second = await service.activateManual(
      "[two]\naws_account_id=two-account\nrole_name=Two",
    );
    expect(first.ok && first.active.revision).toBe(1);
    expect(second.ok && second.active.revision).toBe(2);
    expect(writes).toBe(2);
  });

  it("serializes concurrent activation revisions and retains the last good value on failure", async () => {
    let stored: ActiveConfiguration | null = null;
    const repository: ConfigurationRepository = {
      read: async () => structuredClone(stored),
      write: async (value) => {
        await Promise.resolve();
        stored = structuredClone(value);
      },
    };
    const service = new ConfigurationService(repository);
    const [first, second] = await Promise.all([
      service.activateManual(
        "[one]\naws_account_id=one-account\nrole_name=One",
      ),
      service.activateManual(
        "[two]\naws_account_id=two-account\nrole_name=Two",
      ),
    ]);
    expect(first.ok && second.ok).toBe(true);
    expect(
      [first, second]
        .map((result) => result.ok && result.active.revision)
        .sort(),
    ).toEqual([1, 2]);

    const failed = await service.activateManual("[broken]\nrole_name=");
    expect(failed.ok).toBe(false);
    expect(failed.active?.revision).toBe(2);
    expect((stored as ActiveConfiguration | null)?.revision).toBe(2);
  });

  it("rejects every non-popup sender variant and routing exceptions fail typed", async () => {
    const previous = (globalThis as Record<string, unknown>).chrome;
    (globalThis as Record<string, unknown>).chrome = { runtime: { id: "ext" } };
    const request = {
      protocolVersion: 1,
      requestId: "sender-check",
      type: "GET_ACTIVE_CONFIGURATION",
      payload: {},
    };
    const service = {
      getActive: async () => {
        throw new Error("storage unavailable");
      },
    } as unknown as ConfigurationService;
    for (const sender of [
      { id: "wrong", url: "chrome-extension://ext/popup.html" },
      { id: "ext" },
      { id: "ext", url: "chrome-extension://ext/sandbox.html" },
      {
        id: "ext",
        url: "chrome-extension://ext/popup.html",
        tab: { id: 1 },
      },
    ]) {
      const result = await routeRequest(
        service,
        request,
        sender as chrome.runtime.MessageSender,
      );
      expect(result.ok).toBe(false);
    }
    const routedFailure = await routeRequest(service, request, {
      id: "ext",
      url: "chrome-extension://ext/popup.html",
    } as chrome.runtime.MessageSender);
    expect(routedFailure).toMatchObject({
      ok: false,
      requestId: "sender-check",
    });
    (globalThis as Record<string, unknown>).chrome = previous;
  });

  it("rejects extra request envelope fields and oversized manual input", () => {
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "extra",
        type: "GET_ACTIVE_CONFIGURATION",
        payload: {},
        extra: true,
      }),
    ).toBeNull();
    expect(
      validateRequest({
        protocolVersion: 1,
        requestId: "oversized",
        type: "ACTIVATE_MANUAL_CONFIGURATION",
        payload: { rawIni: "x".repeat(2_000_001) },
      }),
    ).toBeNull();
  });
});

// THE MESSAGE FOR A LINK IN THE MIDDLE WRITTEN THE WAY A LEAF IS.
//
// Rejecting it is deliberate (a source has to say which identity it IS, not
// only which role it assumes), and that is fixed elsewhere. What was wrong was
// what it SAID: "give it role_arn" to a reader whose role_arn is right there.
describe("What a rejected intermediate link says", () => {
  const ini = `
[profile base]
aws_account_id = 111111111111
role_name = BaseRole

[profile middle]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/MiddleRole

[profile leaf]
source_profile = middle
aws_account_id = 333333333333
role_name = LeafRole
`;

  it("names what is missing, not what is already written", () => {
    const graph = resolveConfiguration(parseIni(ini));
    const said = graph.diagnostics
      .filter((d) => d.code === "PROFILE_UNUSABLE" && d.profile === "middle")
      .map((d) => d.message);

    expect(said).toHaveLength(1);
    expect(said[0]).toContain("source_profile");
    expect(said[0]).toContain("aws_account_id");
    expect(said[0]).toContain("target_role_name");
    // The old message. Telling someone to supply the one field they supplied
    // reads as the tool not having looked at the file.
    expect(said[0]).not.toContain("No account and no role");
  });
});
