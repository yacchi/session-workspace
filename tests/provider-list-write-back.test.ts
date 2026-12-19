import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import {
  type ProviderEntry,
  withSessionTags,
} from "../src/domain/provider-integration";
import { writeProviderListBack } from "../src/domain/provider-list-write-back";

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

const fresh = (
  id: string,
  name: string,
  startUrl = "https://example.awsapps.com/start",
): S3ProviderEntry => ({
  id,
  name,
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
});

const loopback = (id: string, name: string): ProviderEntry => ({
  id,
  name,
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8080",
});

const sessionsNamed = (text: string, name: string) =>
  parseIni(text, "tolerant").sections.filter(
    (section) => section.type === "sso-session" && section.name === name,
  );

describe("writeProviderListBack", () => {
  it("writes nothing for a blank config file", () => {
    expect(writeProviderListBack("", [LINKED], [])).toEqual({
      ok: true,
      text: null,
      providers: [],
      sessions: [],
    });
  });

  it("removes the sso-session from a manual configuration that declares no profile", () => {
    const raw = `# kept\n${CORP.split("\n\n")[0]}\n\n[sws-settings]\ntheme = dark\n`;
    const result = writeProviderListBack(raw, [LINKED], []);
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["corp"]);
    expect(result.text).toContain("# kept");
    expect(result.text).toContain("[sws-settings]\ntheme = dark");
    expect(result.text).not.toContain("[sso-session corp]");
  });

  it("removes the sso-session of a provider the list dropped and keeps its profile", () => {
    const result = writeProviderListBack(CORP, [LINKED], []);
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["corp"]);
    expect(result.providers).toEqual([]);
    expect(sessionsNamed(result.text ?? "", "corp")).toHaveLength(0);
    const profile = parseIni(result.text ?? "", "tolerant").profiles.find(
      (candidate) => candidate.name === "dev",
    );
    expect(profile?.values.sso_session).toBe("corp");
  });

  it("leaves the linked sso-session's sws_tags as it is", () => {
    const result = writeProviderListBack(
      CORP,
      [LINKED],
      [withSessionTags({ ...LINKED, name: "main" }, null)],
    );
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["main"]);
    expect(result.text).toContain("[sso-session main]");
    expect(result.providers[0]).toMatchObject({
      derivedFrom: "main",
      sessionTags: ["home"],
    });
    const [section] = sessionsNamed(result.text ?? "", "main");
    expect(section.values.sws_tags).toBe("home");
  });

  it("gives a provider adopted from an sso-session that section's sws_tags", () => {
    expect(
      writeProviderListBack(CORP, [], [withSessionTags(LINKED, null)]),
    ).toEqual({ ok: true, text: null, providers: [LINKED], sessions: [] });
  });

  it("writes no sws_tags when adopting a provider into an sso-session", () => {
    const adopted = {
      ...withSessionTags(LINKED, null),
      sources: ["identity-center", "s3"] as S3ProviderEntry["sources"],
      region: "us-east-1",
      bucket: "example-config-bucket",
      key: "roles.ini",
      fetchIdentity: {
        accountId: "210987654321",
        rolePatterns: ["ExampleRole"],
      },
    };
    const result = writeProviderListBack(BARE, [], [adopted]);
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["corp"]);
    expect(result.providers[0]).toMatchObject({ derivedFrom: "corp" });
    expect("sessionTags" in result.providers[0]).toBe(false);
    const sections = sessionsNamed(result.text ?? "", "corp");
    expect(sections).toHaveLength(1);
    expect(sections[0].values.sws_s3_url).toBe(
      "s3://example-config-bucket/roles.ini",
    );
    expect(sections[0].values.sws_tags).toBeUndefined();
  });

  it("returns no text when the list is unchanged", () => {
    expect(writeProviderListBack(CORP, [LINKED], [LINKED])).toEqual({
      ok: true,
      text: null,
      providers: [LINKED],
      sessions: [],
    });
  });

  it("adds a section for a new provider ahead of a linked one and keeps the order of the list", () => {
    const staging = fresh("s3-new00000", "Staging");
    const result = writeProviderListBack(CORP, [LINKED], [staging, LINKED]);
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["Staging"]);
    expect(result.providers.map((provider) => provider.id)).toEqual([
      "s3-new00000",
      "s3-corp00000",
    ]);
    expect(result.providers[0]).toMatchObject({ derivedFrom: "Staging" });
    expect(sessionsNamed(result.text ?? "", "Staging")).toHaveLength(1);
  });

  it("removes the old section before appending a provider that takes its name", () => {
    const result = writeProviderListBack(
      CORP,
      [LINKED],
      [fresh("s3-new00000", "corp", "https://other.awsapps.com/start")],
    );
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["corp", "corp"]);
    const sections = sessionsNamed(result.text ?? "", "corp");
    expect(sections).toHaveLength(1);
    expect(sections[0].values.sso_start_url).toContain("other.awsapps.com");
  });

  it("removes the section of a linked provider that is no longer an s3 provider", () => {
    const result = writeProviderListBack(
      CORP,
      [LINKED],
      [loopback("s3-corp00000", "corp")],
    );
    if (!result.ok) throw new Error("expected ok");
    expect(result.sessions).toEqual(["corp"]);
    expect(sessionsNamed(result.text ?? "", "corp")).toHaveLength(0);
    expect(result.providers).toEqual([loopback("s3-corp00000", "corp")]);
  });

  it("leaves an unlinked provider the list did not change without a section", () => {
    const other = fresh("s3-other0000", "Other");
    const list = [LINKED, other];
    expect(writeProviderListBack(CORP, list, list)).toEqual({
      ok: true,
      text: null,
      providers: list,
      sessions: [],
    });
  });

  it("refuses two new providers with the same name at the second one", () => {
    expect(
      writeProviderListBack(
        CORP,
        [],
        [
          fresh("s3-a00000000", "dup", "https://dup.awsapps.com/start"),
          fresh("s3-b00000000", "dup", "https://dup.awsapps.com/start"),
        ],
      ),
    ).toEqual({ ok: false, reason: "name-taken", sessionName: "dup" });
  });

  it("refuses a provider name the config file cannot hold", () => {
    expect(
      writeProviderListBack(CORP, [], [fresh("s3-bad000000", "a]b")]),
    ).toEqual({ ok: false, reason: "name-unusable", sessionName: "a]b" });
  });

  it("refuses removal when the linked sso-session is repeated", () => {
    const repeated = `${CORP}\n\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n`;
    expect(writeProviderListBack(repeated, [LINKED], [])).toEqual({
      ok: false,
      reason: "session-repeated",
      sessionName: "corp",
    });
  });

  it("returns no text when the linked sso-session is already gone", () => {
    const profileOnly = CORP.slice(CORP.indexOf("[profile dev]"));
    expect(writeProviderListBack(profileOnly, [LINKED], [])).toEqual({
      ok: true,
      text: null,
      providers: [],
      sessions: [],
    });
  });

  it("does not mutate its inputs", () => {
    const before = [LINKED];
    const after = [
      fresh("s3-new00000", "Staging"),
      { ...LINKED, name: "main" },
    ];
    const beforeCopy = structuredClone(before);
    const afterCopy = structuredClone(after);
    writeProviderListBack(CORP, before, after);
    expect(before).toEqual(beforeCopy);
    expect(after).toEqual(afterCopy);
  });
});
