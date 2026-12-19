import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import {
  type ProviderEntry,
  withSessionTags,
} from "../src/domain/provider-integration";
import { planProviderSave } from "../src/domain/provider-save-write-back";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const CORP = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
  "sws_tags = home",
  "",
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 123456789012",
  "sso_role_name = ReadOnly",
].join("\n");

const BARE = CORP.replace("sws_tags = home\n", "");

const NO_CORP = "[profile dev]\nregion = us-east-1";

const DUP = `${CORP}\n\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start/\nsso_region = us-east-1`;

const BROKEN = [
  "[sso-session corp]",
  "sso_region = us-east-1",
  "",
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 123456789012",
  "sso_role_name = ReadOnly",
].join("\n");

const NO_PROFILES = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
].join("\n");

const LINKED: S3ProviderEntry = {
  id: "s3-corp00000",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: "corp",
  sessionTags: ["home"],
};

const UNTAGGED = withSessionTags(LINKED, null);

const EMPTY_TAGS = CORP.replace("sws_tags = home", "sws_tags =");

const WITH_S3_KEYS: S3ProviderEntry = {
  ...UNTAGGED,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "roles.ini",
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
};

const LOOP: ProviderEntry = {
  id: "loop-1",
  name: "Local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8080/roles",
};

const sessionNames = (text: string): string[] =>
  parseIni(text, "tolerant", { allowNoProfiles: true })
    .sections.filter((section) => section.type === "sso-session")
    .map((section) => section.name);

describe("planProviderSave", () => {
  it("keeps a non-s3 provider without touching the config file", () => {
    expect(planProviderSave(CORP, [LOOP], LOOP, LOOP)).toEqual({
      kind: "keep",
      entry: LOOP,
    });
  });

  it("keeps a linked provider when the config file is blank or unreadable", () => {
    const next = { ...LINKED, enabled: false };
    for (const raw of ["", "  \n", "# only a comment\n"]) {
      expect(planProviderSave(raw, [next], LINKED, next)).toEqual({
        kind: "keep",
        entry: next,
      });
    }
  });

  it("writes a rename into a manual configuration that declares no profile", () => {
    const raw = `# kept\n${NO_PROFILES}\n\n[sws-settings]\ntheme = dark\n`;
    const next = { ...UNTAGGED, name: "main" };
    const result = planProviderSave(raw, [next], UNTAGGED, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("main");
    expect(sessionNames(result.text)).toEqual(["main"]);
    expect(result.text).toContain("# kept");
    expect(result.text).toContain("[sws-settings]\ntheme = dark");
  });

  it("leaves the linked session's sws_tags as it is", () => {
    const next = { ...UNTAGGED, name: "main" };
    const result = planProviderSave(CORP, [next], LINKED, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("main");
    expect(result.entry.sessionTags).toEqual(["home"]);
    expect(result.text.match(/sws_tags = home/g)).toHaveLength(1);
  });

  it("keeps an empty sws_tags line on a linked save", () => {
    const current = { ...LINKED, sessionTags: [] };
    const next = { ...current, name: "main" };
    const result = planProviderSave(EMPTY_TAGS, [next], current, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.entry.sessionTags).toEqual([]);
    expect(result.text).toMatch(/^sws_tags =\s*$/m);
  });

  it("renames the session when the provider is renamed", () => {
    const next = { ...LINKED, name: "main" };
    const result = planProviderSave(CORP, [next], LINKED, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("main");
    expect(result.entry.derivedFrom).toBe("main");
    expect(sessionNames(result.text)).toEqual(["main"]);
    expect(result.text).toContain("[profile dev]");
    expect(result.text).toContain("sso_session = main");
    expect(result.text).not.toContain("[sso-session corp]");
  });

  it("refuses a rename into a name another provider holds", () => {
    const next = { ...LINKED, name: "main" };
    const other: S3ProviderEntry = {
      ...LINKED,
      id: "s3-other0000",
      name: "Main",
      derivedFrom: "main",
    };
    expect(planProviderSave(CORP, [next, other], LINKED, next)).toEqual({
      kind: "refuse",
      reason: "name-taken",
      sessionName: "main",
    });
  });

  it("does not treat the provider's own entry as a name holder", () => {
    const current = { ...LINKED, name: "Corp" };
    const result = planProviderSave(CORP, [LINKED], current, LINKED);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("corp");
  });

  it("refuses a linked provider whose session section is repeated", () => {
    expect(planProviderSave(DUP, [LINKED], LINKED, LINKED)).toEqual({
      kind: "refuse",
      reason: "session-repeated",
      sessionName: "corp",
    });
  });

  it("refuses a linked provider whose session section is not usable", () => {
    expect(planProviderSave(BROKEN, [LINKED], LINKED, LINKED)).toEqual({
      kind: "refuse",
      reason: "session-missing",
      sessionName: "corp",
    });
  });

  it("appends the session again when the linked section was removed", () => {
    const result = planProviderSave(NO_CORP, [LINKED], LINKED, LINKED);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("corp");
    expect(result.entry.derivedFrom).toBe("corp");
    expect("sessionTags" in result.entry).toBe(false);
    expect(sessionNames(result.text)).toEqual(["corp"]);
    expect(result.text).not.toContain("sws_tags");
  });

  it("keeps a removed-section provider unlinked when it cannot be written as a session", () => {
    const next = {
      ...LINKED,
      sources: ["identity-center", "s3"] as S3ProviderEntry["sources"],
    };
    expect(planProviderSave(NO_CORP, [next], LINKED, next)).toEqual({
      kind: "keep",
      entry: { ...UNTAGGED, sources: next.sources, derivedFrom: null },
    });
  });

  it("refuses a removed-section append when another provider holds the name", () => {
    const other: S3ProviderEntry = {
      ...LINKED,
      id: "s3-other0000",
      name: "Other",
      derivedFrom: "corp",
    };
    expect(planProviderSave(NO_CORP, [LINKED, other], LINKED, LINKED)).toEqual({
      kind: "refuse",
      reason: "name-taken",
      sessionName: "corp",
    });
  });

  it("appends a new provider's session when the config file has none", () => {
    const next = { ...LINKED, derivedFrom: null };
    const result = planProviderSave(NO_CORP, [next], null, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("corp");
    expect(result.entry.derivedFrom).toBe("corp");
    expect(sessionNames(result.text)).toEqual(["corp"]);
  });

  it("refuses a new provider whose name cannot be a session name", () => {
    const next = { ...LINKED, name: "a]b", derivedFrom: null };
    expect(planProviderSave(NO_CORP, [next], null, next)).toEqual({
      kind: "refuse",
      reason: "name-unusable",
      sessionName: "a]b",
    });
  });

  it("keeps a new provider made from an existing session without a second section", () => {
    const next = { ...LINKED, derivedFrom: "corp" };
    expect(planProviderSave(CORP, [next], null, next)).toEqual({
      kind: "keep",
      entry: next,
    });
    expect(planProviderSave(NO_CORP, [next], null, next)).toEqual({
      kind: "keep",
      entry: next,
    });
  });

  it("writes no sws_tags into the session of a provider added from it", () => {
    const result = planProviderSave(BARE, [WITH_S3_KEYS], null, WITH_S3_KEYS);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("corp");
    expect(result.entry.derivedFrom).toBe("corp");
    expect("sessionTags" in result.entry).toBe(false);
    const section = parseIni(result.text, "tolerant").sections.find(
      (candidate) => candidate.name === "corp",
    );
    expect(section?.values.sws_s3_url).toBe(
      "s3://example-config-bucket/roles.ini",
    );
    expect(section?.values.sws_tags).toBeUndefined();
    expect(sessionNames(result.text)).toEqual(["corp"]);
    expect(
      parseIni(result.text, "tolerant").profiles.find(
        (profile) => profile.name === "dev",
      )?.values.sso_session,
    ).toBe("corp");
  });

  it("writes into the session of a provider whose name differs from it without renaming the session", () => {
    const next = { ...WITH_S3_KEYS, name: "Corp Main" };
    const result = planProviderSave(BARE, [next], null, next);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    expect(result.sessionName).toBe("corp");
    expect(result.entry.derivedFrom).toBe("corp");
    expect(result.entry.name).toBe("Corp Main");
    expect(sessionNames(result.text)).toEqual(["corp"]);
    expect(result.text).not.toContain("sws_tags");
    expect(result.text).not.toContain("[sso-session Corp Main]");
  });

  it("declares the provider in a bare session it was added from", () => {
    const result = planProviderSave(BARE, [UNTAGGED], null, UNTAGGED);
    expect(result).toMatchObject({ kind: "write", sessionName: "corp" });
    expect(result.kind === "write" && result.text).toContain(
      "sso_region = us-east-1\nsws_sources = identity-center\n",
    );
  });

  it("gives a provider added from a session that section's sws_tags", () => {
    expect(planProviderSave(CORP, [UNTAGGED], null, UNTAGGED)).toEqual({
      kind: "keep",
      entry: LINKED,
    });
    expect(planProviderSave(EMPTY_TAGS, [UNTAGGED], null, UNTAGGED)).toEqual({
      kind: "keep",
      entry: { ...LINKED, sessionTags: [] },
    });
  });

  it("writes the S3 keys and sources of a provider added from an existing session into that section", () => {
    const result = planProviderSave(CORP, [WITH_S3_KEYS], null, WITH_S3_KEYS);
    expect(result.kind).toBe("write");
    if (result.kind !== "write") return;
    const section = parseIni(result.text, "tolerant").sections.find(
      (candidate) => candidate.name === "corp",
    );
    expect(section?.values.sws_s3_url).toBe(
      "s3://example-config-bucket/roles.ini",
    );
    expect(section?.values.sws_s3_region).toBe("us-east-1");
    expect(section?.values.sws_s3_account_id).toBe("210987654321");
    expect(section?.values.sws_s3_role_name).toBe("ExampleRole");
    expect(section?.values.sws_tags).toBe("home");
    expect(result.entry.sessionTags).toEqual(["home"]);
    expect(result.text.match(/sws_tags = home/g)).toHaveLength(1);
    expect(sessionNames(result.text)).toEqual(["corp"]);
  });

  it("refuses a provider added from a session section that is repeated", () => {
    expect(planProviderSave(DUP, [UNTAGGED], null, UNTAGGED)).toEqual({
      kind: "refuse",
      reason: "session-repeated",
      sessionName: "corp",
    });
  });

  it("keeps a provider whose session section is not in the config file", () => {
    expect(planProviderSave(NO_CORP, [UNTAGGED], null, UNTAGGED)).toEqual({
      kind: "keep",
      entry: UNTAGGED,
    });
  });
});
