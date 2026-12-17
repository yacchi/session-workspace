import { describe, expect, it } from "vitest";

import {
  planProviderSessionAppend,
  removeProviderSession,
  sessionWriteBackable,
  writeMissingSessionTags,
  writeProviderEditBack,
} from "../src/domain/provider-session-write-back";
import {
  withProviderEntryTags,
  type ProviderEntry,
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
  tags: ["home"],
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
const NO_TAGS = withProviderEntryTags(CURRENT, []);
const TAGGED: S3ProviderEntry = { ...CURRENT, tags: ["corp"] };
const NO_PROFILE_SECTION = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
].join("\n");

describe("writing a linked provider's edit back to the manual configuration", () => {
  it("rewrites the tags line when tags are added", () => {
    const text = BASE.replace("sws_tags = home", "sws_tags = home,work");
    const edited = { ...CURRENT, tags: ["home", "work"] };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text,
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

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

  it("rewrites tags whose order changed", () => {
    const raw = BASE.replace("sws_tags = home", "sws_tags = home,work");
    const edited = { ...CURRENT, tags: ["work", "home"] };
    expect(writeProviderEditBack(raw, CURRENT, edited)).toEqual({
      ok: true,
      text: raw.replace("sws_tags = home,work", "sws_tags = work,home"),
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("removes the tags line when the tags are emptied", () => {
    const text = [
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start/",
      "sso_region = us-east-1",
      "",
      ...PROFILE_LINES,
    ].join("\n");
    const edited = { ...CURRENT, tags: [] };
    expect(writeProviderEditBack(BASE, CURRENT, edited)).toEqual({
      ok: true,
      text,
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it("keeps an empty tags line when the tags stay empty", () => {
    expect(writeProviderEditBack(EMPTY_TAGS, NO_TAGS, NO_TAGS)).toEqual({
      ok: true,
      text: EMPTY_TAGS,
      entry: NO_TAGS,
    });
  });

  it("removes an invalid tags line when the tags are emptied", () => {
    const raw = BASE.replace("sws_tags = home", "sws_tags = Bad!");
    expect(writeProviderEditBack(raw, NO_TAGS, NO_TAGS)).toEqual({
      ok: true,
      text: UNTAGGED,
      entry: NO_TAGS,
    });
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
    const edited = { ...current, tags: ["home", "work"] };
    expect(writeProviderEditBack(BASE, current, edited)).toEqual({
      ok: true,
      text: BASE.replace("sws_tags = home", "sws_tags = home,work"),
      entry: { ...edited, derivedFrom: "corp" },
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

describe("writing a missing tags line into a linked session", () => {
  it("adds the provider's tags line to a session that has none", () => {
    expect(writeMissingSessionTags(UNTAGGED, TAGGED)).toEqual({
      ok: true,
      text: BASE.replace("sws_tags = home", "sws_tags = corp"),
      entry: TAGGED,
    });
  });

  it("joins several tags with commas in the added line", () => {
    const edited = { ...CURRENT, tags: ["corp", "home"] };
    expect(writeMissingSessionTags(UNTAGGED, edited)).toEqual({
      ok: true,
      text: BASE.replace("sws_tags = home", "sws_tags = corp,home"),
      entry: edited,
    });
  });

  it("keeps a comment in the session byte for byte when adding the tags line", () => {
    const raw = UNTAGGED.replace(
      "[sso-session corp]\n",
      "[sso-session corp]\n# shared login\n",
    );
    expect(writeMissingSessionTags(raw, TAGGED)).toEqual({
      ok: true,
      text: BASE.replace(
        "[sso-session corp]\n",
        "[sso-session corp]\n# shared login\n",
      ).replace("sws_tags = home", "sws_tags = corp"),
      entry: TAGGED,
    });
  });

  it("writes into the session the entry was derived from when the entry was renamed", () => {
    const edited = { ...TAGGED, name: "Production", tags: ["production"] };
    expect(writeMissingSessionTags(UNTAGGED, edited)).toEqual({
      ok: true,
      text: BASE.replace("sws_tags = home", "sws_tags = production"),
      entry: { ...edited, derivedFrom: "corp" },
    });
  });

  it.each([
    ["an entry that is not linked", UNTAGGED, { ...TAGGED, derivedFrom: null }],
    ["an entry without tags", UNTAGGED, withProviderEntryTags(TAGGED, [])],
    ["an empty text", "", TAGGED],
    ["a blank text", "  \n", TAGGED],
    ["a text without a profile", NO_PROFILE_SECTION, TAGGED],
    [
      "a session the text does not have",
      UNTAGGED,
      { ...TAGGED, derivedFrom: "other" },
    ],
    ["a session that already has a tags line", BASE, TAGGED],
    ["a session with an empty tags line", EMPTY_TAGS, TAGGED],
    [
      "a session with an invalid tags line",
      BASE.replace("sws_tags = home", "sws_tags = Bad!"),
      TAGGED,
    ],
  ])("does not write tags for %s", (_, raw, entry) => {
    expect(writeMissingSessionTags(raw, entry)).toBeNull();
  });

  it("reports a repeated session header as repeated", () => {
    const raw = [
      UNTAGGED,
      "",
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
    ].join("\n");
    expect(writeMissingSessionTags(raw, TAGGED)).toEqual({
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
  it("appends an identity center session with its tags", () => {
    const text = [
      PROFILE_TEXT,
      "",
      "[sso-session corp]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
      "sws_tags = home",
      "",
    ].join("\n");
    expect(planProviderSessionAppend(PROFILE_TEXT, [NEW], NEW)).toEqual({
      kind: "append",
      sessionName: "corp",
      entry: { ...NEW, derivedFrom: "corp" },
      text,
    });
  });

  it("appends an S3 source with its profile", () => {
    const result = planProviderSessionAppend(PROFILE_TEXT, [NEW_S3], NEW_S3);
    expect(result).toMatchObject({
      kind: "append",
      sessionName: "corp",
      entry: { ...NEW_S3, derivedFrom: "corp" },
    });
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
