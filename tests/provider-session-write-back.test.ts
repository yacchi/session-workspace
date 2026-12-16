import { describe, expect, it } from "vitest";

import {
  sessionWriteBackable,
  writeProviderEditBack,
} from "../src/domain/provider-session-write-back";
import type { ProviderEntry } from "../src/domain/provider-integration";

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
