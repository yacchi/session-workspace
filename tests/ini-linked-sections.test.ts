import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  isLinkedSection,
  iniLinkedSetOf,
  NO_LINKED_SECTIONS,
} from "../src/domain/ini-linked-sections";
import { parseIni } from "../src/domain/ini";
import type { ProviderEntry } from "../src/domain/provider-integration";
import type { TagRule } from "../src/domain/ui-settings";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const typedOf = (overrides: Partial<S3Entry> = {}): S3Entry => ({
  id: "s3-typed",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "us-east-1",
  bucket: "example-bucket",
  key: "settings.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
  ...overrides,
});

const loopback: ProviderEntry = {
  id: "loopback-1",
  name: "local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:9001",
};

const project: ProviderEntry = {
  id: "project-1",
  name: "proj",
  kind: "project",
  enabled: true,
};

const rule = (tag: string): TagRule => ({ tag, listed: "always" });

const T1 = [
  "[sso-session corp]",
  "sso_region = us-east-1",
  "sso_start_url = https://example.awsapps.com/start",
  "",
  "[sso-session other]",
  "sso_region = us-east-1",
  "",
  "[sws-tag Prod]",
  "listed = always",
  "",
  "[sws-tag dev]",
  "listed = search",
  "",
  "[sws-settings]",
  "theme = dark",
  "",
  "[services corp]",
  "[profile dev]",
  "sso_session = corp",
].join("\n");

const applied = (text: string) => parseIni(text, "tolerant");

const withProfile = (text: string) =>
  `${text}\n[profile dev]\nregion = us-east-1`;

const readable = (text: string) => {
  try {
    return applied(text);
  } catch {
    return null;
  }
};

describe("iniLinkedSetOf", () => {
  it("links nothing while the config file is disabled", () => {
    const linked = iniLinkedSetOf({
      applied: null,
      providers: [typedOf({ derivedFrom: "corp" })],
      tagRules: [rule("prod")],
    });
    expect(linked).toBe(NO_LINKED_SECTIONS);
    expect(linked.ssoSessions.size).toBe(0);
    expect(linked.tags.size).toBe(0);
    expect(linked.settings).toBe(false);
  });

  it("links a sso-session only when a provider is derived from it", () => {
    const linked = iniLinkedSetOf({
      applied: applied(T1),
      providers: [
        typedOf({ derivedFrom: "corp" }),
        typedOf({ id: "s3-plain", name: "other", derivedFrom: null }),
      ],
      tagRules: [rule("prod")],
    });
    expect([...linked.ssoSessions]).toEqual(["corp"]);
    expect([...linked.tags]).toEqual(["prod"]);
    expect(linked.settings).toBe(true);
  });

  it("does not link a sso-session that the config file no longer has", () => {
    const linked = iniLinkedSetOf({
      applied: applied(T1),
      providers: [typedOf({ derivedFrom: "gone" })],
      tagRules: [],
    });
    expect(linked.ssoSessions.size).toBe(0);
    expect(linked.tags.size).toBe(0);
  });

  it("lower-cases the rule side of a tag match", () => {
    const linked = iniLinkedSetOf({
      applied: applied(T1),
      providers: [],
      tagRules: [rule("PROD")],
    });
    expect([...linked.tags]).toEqual(["prod"]);
  });

  it("does not link a settings section that holds only unknown keys", () => {
    const linked = iniLinkedSetOf({
      applied: applied(withProfile("[sws-settings]\nunknown_key = 1")),
      providers: [],
      tagRules: [],
    });
    expect(linked.settings).toBe(false);
  });

  it("links a settings section that holds a console enhancement key", () => {
    const linked = iniLinkedSetOf({
      applied: applied(
        withProfile("[sws-settings]\nconsole_header_tint = true"),
      ),
      providers: [],
      tagRules: [],
    });
    expect(linked.settings).toBe(true);
  });

  it("links a settings section whose known key has a bad value", () => {
    const linked = iniLinkedSetOf({
      applied: applied(withProfile("[sws-settings]\ntheme = not-a-theme")),
      providers: [],
      tagRules: [],
    });
    expect(linked.settings).toBe(true);
  });

  it("does not link a sso-session for a loopback or project provider", () => {
    const linked = iniLinkedSetOf({
      applied: applied(T1),
      providers: [loopback, project],
      tagRules: [],
    });
    expect(linked.ssoSessions.size).toBe(0);
  });

  it("does not link a sws-tag without a tag rule of that tag", () => {
    const linked = iniLinkedSetOf({
      applied: applied(T1),
      providers: [],
      tagRules: [rule("other")],
    });
    expect(linked.tags.size).toBe(0);
  });
});

describe("isLinkedSection", () => {
  const linked = iniLinkedSetOf({
    applied: applied(T1),
    providers: [typedOf({ derivedFrom: "corp" })],
    tagRules: [rule("prod")],
  });

  it("matches sso-session names exactly", () => {
    expect(isLinkedSection(linked, { type: "sso-session", name: "corp" })).toBe(
      true,
    );
    expect(isLinkedSection(linked, { type: "sso-session", name: "Corp" })).toBe(
      false,
    );
    expect(
      isLinkedSection(linked, { type: "sso-session", name: "other" }),
    ).toBe(false);
  });

  it("matches sws-tag names without case", () => {
    expect(isLinkedSection(linked, { type: "sws-tag", name: "PROD" })).toBe(
      true,
    );
    expect(isLinkedSection(linked, { type: "sws-tag", name: "dev" })).toBe(
      false,
    );
  });

  it("follows the settings flag for sws-settings", () => {
    expect(isLinkedSection(linked, { type: "sws-settings", name: "" })).toBe(
      true,
    );
  });

  it("never links services sections or profiles", () => {
    expect(isLinkedSection(linked, { type: "services", name: "corp" })).toBe(
      false,
    );
    expect(isLinkedSection(linked, { type: null, name: "dev" })).toBe(false);
  });

  it("links nothing with NO_LINKED_SECTIONS", () => {
    const sections = [
      { type: "sso-session", name: "corp" },
      { type: "sws-tag", name: "PROD" },
      { type: "sws-settings", name: "" },
      { type: "services", name: "corp" },
      { type: null, name: "dev" },
    ] as const;
    for (const section of sections)
      expect(isLinkedSection(NO_LINKED_SECTIONS, section)).toBe(false);
  });
});

describe("iniLinkedSetOf totality", () => {
  it("never throws for arbitrary config text and derivedFrom names", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.option(fc.string(), { nil: null }),
        (text, derivedFrom) => {
          expect(() =>
            iniLinkedSetOf({
              applied: readable(text),
              providers: [typedOf({ derivedFrom })],
              tagRules: [rule(text)],
            }),
          ).not.toThrow();
        },
      ),
    );
  });
});
