import { describe, expect, it } from "vitest";

import {
  planProviderSessionAppend,
  removeProviderSession,
  sessionWriteBackable,
  writeProviderEditBack,
} from "../src/domain/provider-session-write-back";
import {
  type ProviderEntry,
  withSessionTags,
} from "../src/domain/provider-integration";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const PROFILE_LINES = [
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
];

const BASE = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
  "sws_tags = home",
  "",
  ...PROFILE_LINES,
].join("\n");

const CURRENT: S3ProviderEntry = {
  id: "s3-entry000",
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

const S3_CURRENT: S3ProviderEntry = {
  ...CURRENT,
  sources: ["identity-center", "s3"],
  bucket: "example-config-bucket",
  key: "users/roles.ini",
  region: "us-east-1",
  fetchIdentity: { kind: "profile", profileName: "dev" },
};

const S3_TEXT = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
  "sws_tags = home",
  "sws_s3_url = s3://example-config-bucket/users/roles.ini",
  "sws_s3_region = us-east-1",
  "sws_s3_profile = dev",
  "",
  ...PROFILE_LINES,
].join("\n");

const UNTAGGED = BASE.replace("sws_tags = home\n", "");
const EMPTY_TAGS = BASE.replace("sws_tags = home", "sws_tags =");

describe("writing a linked provider's edit back to the manual configuration", () => {
  it("returns the text unchanged when nothing was edited", () => {
    expect(writeProviderEditBack(BASE, CURRENT, CURRENT)).toEqual({
      ok: true,
      text: BASE,
      entry: CURRENT,
    });
  });

  it("keeps an equal start URL with its trailing slash byte for byte", () => {
    const result = writeProviderEditBack(BASE, CURRENT, { ...CURRENT });
    expect(result.ok && result.text).toBe(BASE);
  });

  it.each([
    ["sws_tags = home", ["home"]],
    ["sws_tags = home,work", ["home", "work"]],
    ["sws_tags =", []],
    ["sws_tags = Bad!", []],
    ["sws_tags = home,Bad!", ["home"]],
  ])("takes the session tags from the section's %s line", (line, tags) => {
    const raw = BASE.replace("sws_tags = home", line);
    const result = writeProviderEditBack(raw, CURRENT, CURRENT);
    expect(result).toEqual({
      ok: true,
      text: raw,
      entry: { ...CURRENT, sessionTags: tags },
    });
    const renamed = writeProviderEditBack(raw, CURRENT, {
      ...CURRENT,
      name: "main",
    });
    expect(renamed).toEqual({
      ok: true,
      text: raw
        .replace("[sso-session corp]", "[sso-session main]")
        .replace("sso_session = corp", "sso_session = main"),
      entry: {
        ...CURRENT,
        name: "main",
        derivedFrom: "main",
        sessionTags: tags,
      },
    });
  });

  it("leaves a session without a tags line without session tags", () => {
    const untagged = withSessionTags(CURRENT, null);
    const result = writeProviderEditBack(UNTAGGED, CURRENT, CURRENT);
    expect(result).toEqual({ ok: true, text: UNTAGGED, entry: untagged });
    expect(result.ok && "sessionTags" in result.entry).toBe(false);
    const renamed = writeProviderEditBack(UNTAGGED, CURRENT, {
      ...CURRENT,
      name: "main",
    });
    expect(renamed).toEqual({
      ok: true,
      text: UNTAGGED.replace(
        "[sso-session corp]",
        "[sso-session main]",
      ).replace("sso_session = corp", "sso_session = main"),
      entry: withSessionTags(
        { ...CURRENT, name: "main", derivedFrom: "main" },
        null,
      ),
    });
  });

  it("keeps an empty tags line when an edit writes other keys", () => {
    expect(writeProviderEditBack(EMPTY_TAGS, CURRENT, S3_CURRENT)).toEqual({
      ok: true,
      text: S3_TEXT.replace("sws_tags = home", "sws_tags ="),
      entry: { ...S3_CURRENT, derivedFrom: "corp", sessionTags: [] },
    });
  });

  it("accepts an edited entry without session tags and takes the section's", () => {
    expect(
      writeProviderEditBack(BASE, CURRENT, withSessionTags(CURRENT, null)),
    ).toEqual({ ok: true, text: BASE, entry: CURRENT });
  });

  it("ignores stale session tags on the edited entry", () => {
    expect(
      writeProviderEditBack(BASE, CURRENT, {
        ...CURRENT,
        sessionTags: ["old"],
      }),
    ).toEqual({ ok: true, text: BASE, entry: CURRENT });
  });

  it("never writes the edited entry's session tags into the text", () => {
    const result = writeProviderEditBack(UNTAGGED, CURRENT, {
      ...CURRENT,
      sessionTags: ["work"],
    });
    expect(result).toEqual({
      ok: true,
      text: UNTAGGED,
      entry: withSessionTags(CURRENT, null),
    });
    expect(result.ok && "sessionTags" in result.entry).toBe(false);
  });

  it("renames the session and its profile reference when the name changes", () => {
    const text = [
      "[sso-session main]",
      "sso_start_url = https://example.awsapps.com/start/",
      "sso_region = us-east-1",
      "sws_tags = home",
      "",
      "[profile dev]",
      "sso_session = main",
      "sso_account_id = 210987654321",
      "sso_role_name = ReadOnly",
    ].join("\n");
    const edited = { ...CURRENT, name: "main" };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text,
      entry: { ...edited, derivedFrom: "main" },
    });
  });

  it("keeps the session name when the entry name differed from it before this edit", () => {
    const current = { ...CURRENT, name: "Production" };
    const edited = { ...current };
    expect(writeProviderEditBack(BASE, current, edited)).toEqual({
      ok: true,
      text: BASE,
      entry: { ...current, derivedFrom: "corp" },
    });
  });

  it("adds the S3 keys after the tags line without a sources line when both sources are kept", () => {
    const edited = S3_CURRENT;
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text: S3_TEXT,
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("writes the sources line before the S3 keys when only S3 is a source", () => {
    const edited = { ...S3_CURRENT, sources: ["s3" as const] };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text: S3_TEXT.replace("sws_s3_url", "sws_sources = s3\nsws_s3_url"),
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("leaves the S3 keys alone when the S3 source is unchanged", () => {
    expect(writeProviderEditBack(S3_TEXT, S3_CURRENT, S3_CURRENT)).toEqual({
      ok: true,
      text: S3_TEXT,
      entry: { ...S3_CURRENT, derivedFrom: "corp" },
    });
  });

  it("writes a sources line that keeps identity-center when S3 is unchecked", () => {
    const edited = { ...S3_CURRENT, sources: ["identity-center" as const] };
    expect(writeProviderEditBack(S3_TEXT, S3_CURRENT, edited)).toEqual({
      ok: true,
      text: S3_TEXT.replace(
        "sws_s3_profile = dev\n",
        "sws_s3_profile = dev\nsws_sources = identity-center\n",
      ),
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("rewrites both deployment lines when the start URL and region change", () => {
    const edited = {
      ...CURRENT,
      awsDeployment: {
        kind: "identity-center" as const,
        startUrl: "https://other.awsapps.com/start",
        oidcRegion: "us-west-2",
      },
    };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text: BASE.replace(
        "sso_start_url = https://example.awsapps.com/start/",
        "sso_start_url = https://other.awsapps.com/start",
      ).replace("sso_region = us-east-1", "sso_region = us-west-2"),
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("refuses an S3 profile the text cannot resolve", () => {
    const edited = {
      ...S3_CURRENT,
      fetchIdentity: { kind: "profile" as const, profileName: "nowhere" },
    };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: false,
      reason: "not-expressible",
      sessionName: "corp",
    });
  });

  it.each([
    [
      "an assignment identity",
      {
        kind: "assignment" as const,
        accountId: "210987654321",
        roleName: "ReadOnly",
      },
    ],
    ["no identity", null],
  ])("refuses an S3 source with %s", (_, fetchIdentity) => {
    const edited = { ...S3_CURRENT, fetchIdentity };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: false,
      reason: "not-expressible",
      sessionName: "corp",
    });
  });

  it("refuses a profile name with a trailing space", () => {
    const edited = {
      ...S3_CURRENT,
      fetchIdentity: { kind: "profile" as const, profileName: "dev " },
    };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: false,
      reason: "not-expressible",
      sessionName: "corp",
    });
  });

  it("reports a provider with no session it was derived from as missing its current name", () => {
    const current = { ...CURRENT, derivedFrom: null };
    expect(writeProviderEditBack(BASE, current, current)).toEqual({
      ok: false,
      reason: "session-missing",
      sessionName: "corp",
    });
  });

  it("reports a session that is not in the text as missing", () => {
    const current = { ...CURRENT, name: "gone", derivedFrom: "gone" };
    expect(writeProviderEditBack(BASE, current, current)).toEqual({
      ok: false,
      reason: "session-missing",
      sessionName: "gone",
    });
  });

  it.each([
    ["a blank text", "  \n"],
    [
      "a text without a profile",
      [
        "[sso-session corp]",
        "sso_start_url = https://example.awsapps.com/start/",
        "sso_region = us-east-1",
      ].join("\n"),
    ],
  ])("reports %s as unreadable", (_, raw) => {
    expect(writeProviderEditBack(raw, CURRENT, CURRENT)).toEqual({
      ok: false,
      reason: "unreadable",
      sessionName: "corp",
    });
  });

  it("reports an unusable new name under that name", () => {
    const edited = { ...CURRENT, name: "a]b" };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: false,
      reason: "name-unusable",
      sessionName: "a]b",
    });
  });

  it("reports a new name that another session already has under that name", () => {
    const raw = [
      BASE,
      "",
      "[sso-session main]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
    ].join("\n");
    const edited = { ...CURRENT, name: "main" };
    expect(writeProviderEditBack(raw, CURRENT, edited)).toEqual({
      ok: false,
      reason: "name-taken",
      sessionName: "main",
    });
  });

  it("reports a repeated session header as repeated", () => {
    const raw = [
      BASE,
      "",
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
    ].join("\n");
    expect(writeProviderEditBack(raw, CURRENT, CURRENT)).toEqual({
      ok: false,
      reason: "session-repeated",
      sessionName: "corp",
    });
  });
});

describe("deciding whether a linked provider can be written back", () => {
  it("accepts a text whose session can take an edit", () => {
    expect(sessionWriteBackable(BASE, "corp")).toBe(true);
  });

  it.each([
    ["no text", null, "corp"],
    ["an empty text", "", "corp"],
    ["a blank text", "  \n", "corp"],
    [
      "a text without a profile",
      "[sso-session corp]\nsso_start_url = https://example.awsapps.com/start/\nsso_region = us-east-1",
      "corp",
    ],
    ["a session the text does not have", BASE, "other"],
    [
      "a repeated session header",
      [
        BASE,
        "",
        "[sso-session corp]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
      ].join("\n"),
      "corp",
    ],
  ])("refuses %s", (_, raw, sessionName) => {
    expect(sessionWriteBackable(raw, sessionName)).toBe(false);
  });
});

const PROFILE_TEXT = PROFILE_LINES.join("\n");
const NEW: S3ProviderEntry = {
  ...CURRENT,
  id: "s3-entry001",
  derivedFrom: null,
};
const NEW_S3: S3ProviderEntry = {
  ...S3_CURRENT,
  id: "s3-entry001",
  derivedFrom: null,
};

describe("appending a provider's session to the config file", () => {
  it("appends an identity center session without a tags line", () => {
    const text = [
      PROFILE_TEXT,
      "",
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
      "",
    ].join("\n");
    expect(planProviderSessionAppend(PROFILE_TEXT, [NEW], NEW)).toEqual({
      kind: "append",
      sessionName: "corp",
      entry: withSessionTags({ ...NEW, derivedFrom: "corp" }, null),
      text,
    });
  });

  it("appends an S3 source with its profile", () => {
    const result = planProviderSessionAppend(PROFILE_TEXT, [NEW_S3], NEW_S3);
    expect(result).toMatchObject({
      kind: "append",
      sessionName: "corp",
      entry: withSessionTags({ ...NEW_S3, derivedFrom: "corp" }, null),
    });
    expect(result.kind === "append" && "sessionTags" in result.entry).toBe(
      false,
    );
    expect(result.kind === "append" && result.text).toContain(
      "sws_s3_profile = dev",
    );
  });

  it("skips an S3 source that has no profile to read through", () => {
    const assignment = {
      ...NEW_S3,
      fetchIdentity: {
        kind: "assignment" as const,
        accountId: "123456789012",
        roleName: "ReadOnly",
      },
    };
    expect(
      planProviderSessionAppend(PROFILE_TEXT, [assignment], assignment),
    ).toEqual({ kind: "skip" });
    const none = { ...NEW_S3, fetchIdentity: null };
    expect(planProviderSessionAppend(PROFILE_TEXT, [none], none)).toEqual({
      kind: "skip",
    });
  });

  it("refuses an S3 profile the config file does not have", () => {
    const missing = {
      ...NEW_S3,
      fetchIdentity: { kind: "profile" as const, profileName: "missing" },
    };
    expect(planProviderSessionAppend(PROFILE_TEXT, [missing], missing)).toEqual(
      { kind: "refuse", reason: "not-expressible", sessionName: "corp" },
    );
  });

  it("skips a same-named session of the same identity center", () => {
    expect(planProviderSessionAppend(BASE, [NEW], NEW)).toEqual({
      kind: "skip",
    });
  });

  it("refuses a name another provider holds, with or without the section", () => {
    expect(planProviderSessionAppend(BASE, [CURRENT, NEW], NEW)).toEqual({
      kind: "refuse",
      reason: "name-taken",
      sessionName: "corp",
    });
    expect(
      planProviderSessionAppend(PROFILE_TEXT, [CURRENT, NEW], NEW),
    ).toEqual({ kind: "refuse", reason: "name-taken", sessionName: "corp" });
  });

  it("refuses a same-named session of another identity center", () => {
    const other = {
      ...NEW,
      awsDeployment: {
        ...NEW.awsDeployment,
        startUrl: "https://other.awsapps.com/start",
      },
    };
    expect(planProviderSessionAppend(BASE, [other], other)).toEqual({
      kind: "refuse",
      reason: "name-taken",
      sessionName: "corp",
    });
  });

  it("never writes a second section when the existing one has an unusable start URL", () => {
    const raw = [
      "[sso-session corp]",
      "sso_start_url = not-a-url",
      "sso_region = us-east-1",
      "",
      ...PROFILE_LINES,
    ].join("\n");
    expect(planProviderSessionAppend(raw, [NEW], NEW)).toEqual({
      kind: "refuse",
      reason: "name-taken",
      sessionName: "corp",
    });
  });

  it("refuses a name that cannot be written as a section name", () => {
    const name = { ...NEW, name: "a]b" };
    expect(planProviderSessionAppend(PROFILE_TEXT, [name], name)).toEqual({
      kind: "refuse",
      reason: "name-unusable",
      sessionName: "a]b",
    });
  });

  it("skips a name that the config file already links under another name", () => {
    const raw = [
      "[sso-session work]",
      "sso_start_url = https://example.awsapps.com/start/",
      "sso_region = us-east-1",
      "sws_tags = home",
      "",
      "[profile dev]",
      "sso_session = work",
      "sso_account_id = 210987654321",
      "sso_role_name = ReadOnly",
    ].join("\n");
    expect(planProviderSessionAppend(raw, [NEW], NEW)).toEqual({
      kind: "skip",
    });
  });

  it("skips blank, unreadable and non-appendable entries", () => {
    const loopback = {
      id: "loop-entry001",
      name: "local",
      kind: "loopback" as const,
      enabled: true,
      endpoint: "http://127.0.0.1:8080",
    } as unknown as ProviderEntry;
    const linked = { ...NEW, derivedFrom: "corp" };
    expect(planProviderSessionAppend("  \n", [NEW], NEW)).toEqual({
      kind: "skip",
    });
    expect(planProviderSessionAppend(PROFILE_TEXT, [], loopback)).toEqual({
      kind: "skip",
    });
    expect(planProviderSessionAppend(PROFILE_TEXT, [linked], linked)).toEqual({
      kind: "skip",
    });
  });
});

describe("removing a provider's session from the config file", () => {
  it("takes out the session section and keeps the profile lines", () => {
    expect(removeProviderSession(BASE, "corp")).toEqual({
      ok: true,
      text: PROFILE_TEXT,
    });
  });

  it("reports nothing to remove when the section is absent", () => {
    expect(removeProviderSession(BASE, "other")).toEqual({
      ok: true,
      text: null,
    });
    expect(removeProviderSession("  \n", "corp")).toEqual({
      ok: true,
      text: null,
    });
    expect(removeProviderSession(PROFILE_TEXT, "corp")).toEqual({
      ok: true,
      text: null,
    });
  });

  it("refuses a session written twice", () => {
    const raw =
      BASE +
      "\n\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n";
    expect(removeProviderSession(raw, "corp")).toEqual({
      ok: false,
      reason: "session-repeated",
      sessionName: "corp",
    });
  });
});
