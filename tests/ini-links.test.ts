import { describe, expect, it, vi } from "vitest";

import {
  createIniLinks,
  type IniLinksPorts,
} from "../src/application/ini-links";
import type { ProviderEntry } from "../src/domain/provider-integration";
import type { TagRule } from "../src/domain/ui-settings";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const PROFILE_TEXT = [
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 111111111111",
  "sso_role_name = Admin",
  "",
].join("\n");

const SESSION_TEXT = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "",
  PROFILE_TEXT,
].join("\n");

const TAG_TEXT = ["[sws-tag Prod]", "listed = always", "", PROFILE_TEXT].join(
  "\n",
);

const corpProvider = (): S3Entry => ({
  id: "s3-corp",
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
});

const prodRule: TagRule = { tag: "prod", listed: "always" };

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const portsOf = (overrides: Partial<IniLinksPorts> = {}): IniLinksPorts => ({
  readIni: async () => SESSION_TEXT,
  providers: () => [corpProvider()],
  tagRules: async () => [],
  changed: vi.fn(),
  ...overrides,
});

describe("ini links", () => {
  it("links nothing before a refresh and does not signal a change", () => {
    const ports = portsOf();
    const links = createIniLinks(ports);
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(false);
    expect(ports.changed).not.toHaveBeenCalled();
  });

  it("links a session that a provider is derived from after a refresh", async () => {
    const ports = portsOf();
    const links = createIniLinks(ports);
    await links.refresh();
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(true);
    expect(links.isLinked({ type: "sso-session", name: "other" })).toBe(false);
    expect(links.isLinked({ type: "sws-tag", name: "corp" })).toBe(false);
    expect(ports.changed).toHaveBeenCalledTimes(1);
  });

  it("links a tag rule whose tag matches the section name without case", async () => {
    const links = createIniLinks(
      portsOf({
        readIni: async () => TAG_TEXT,
        providers: () => [],
        tagRules: async () => [prodRule],
      }),
    );
    await links.refresh();
    expect(links.isLinked({ type: "sws-tag", name: "prod" })).toBe(true);
  });

  it.each([null, "", "  \n"])(
    "links nothing when the saved config file is %j, even with a derived provider and a tag rule",
    async (saved) => {
      const ports = portsOf({
        readIni: async () => saved,
        tagRules: async () => [prodRule],
      });
      const links = createIniLinks(ports);
      await links.refresh();
      expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(false);
      expect(links.isLinked({ type: "sws-tag", name: "prod" })).toBe(false);
      expect(ports.changed).toHaveBeenCalledTimes(1);
    },
  );

  it("keeps the newer refresh when the older one resolves last", async () => {
    const first = deferred<string | null>();
    let calls = 0;
    const ports = portsOf({
      readIni: () => {
        calls += 1;
        return calls === 1 ? first.promise : Promise.resolve(SESSION_TEXT);
      },
    });
    const links = createIniLinks(ports);
    const older = links.refresh();
    const newer = links.refresh();
    await newer;
    first.resolve(null);
    await older;
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(true);
    expect(ports.changed).toHaveBeenCalledTimes(1);
  });

  it("drops the older refresh when it resolves first", async () => {
    const first = deferred<string | null>();
    const second = deferred<string | null>();
    let calls = 0;
    const ports = portsOf({
      readIni: () => {
        calls += 1;
        return calls === 1 ? first.promise : second.promise;
      },
    });
    const links = createIniLinks(ports);
    const older = links.refresh();
    const newer = links.refresh();
    first.resolve(SESSION_TEXT);
    await older;
    expect(ports.changed).not.toHaveBeenCalled();
    second.resolve(null);
    await newer;
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(false);
    expect(ports.changed).toHaveBeenCalledTimes(1);
  });

  it("empties the set and resolves when readIni rejects", async () => {
    let fail = false;
    const ports = portsOf({
      readIni: async () => {
        if (fail) throw new Error("storage unavailable");
        return SESSION_TEXT;
      },
    });
    const links = createIniLinks(ports);
    await links.refresh();
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(true);
    fail = true;
    await expect(links.refresh()).resolves.toBeUndefined();
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(false);
    expect(ports.changed).toHaveBeenCalledTimes(2);
  });

  it("empties the set and resolves when tagRules rejects", async () => {
    let fail = false;
    const ports = portsOf({
      readIni: async () => TAG_TEXT,
      providers: () => [],
      tagRules: async () => {
        if (fail) throw new Error("storage unavailable");
        return [prodRule];
      },
    });
    const links = createIniLinks(ports);
    await links.refresh();
    expect(links.isLinked({ type: "sws-tag", name: "prod" })).toBe(true);
    fail = true;
    await expect(links.refresh()).resolves.toBeUndefined();
    expect(links.isLinked({ type: "sws-tag", name: "prod" })).toBe(false);
    expect(ports.changed).toHaveBeenCalledTimes(2);
  });

  it("empties the set and resolves when providers throws", async () => {
    let fail = false;
    const ports = portsOf({
      providers: () => {
        if (fail) throw new Error("corrupt providers");
        return [corpProvider()];
      },
    });
    const links = createIniLinks(ports);
    await links.refresh();
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(true);
    fail = true;
    await expect(links.refresh()).resolves.toBeUndefined();
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(false);
    expect(ports.changed).toHaveBeenCalledTimes(2);
  });

  it("answers a detached isLinked with the set refreshed after it was taken", async () => {
    const links = createIniLinks(portsOf());
    const { isLinked } = links;
    expect(isLinked({ type: "sso-session", name: "corp" })).toBe(false);
    await links.refresh();
    expect(isLinked({ type: "sso-session", name: "corp" })).toBe(true);
  });

  it("takes the turn synchronously so refreshes started in one tick do not both count as latest", async () => {
    const first = deferred<string | null>();
    const second = deferred<string | null>();
    let calls = 0;
    const ports = portsOf({
      readIni: () => {
        calls += 1;
        return calls === 1 ? first.promise : second.promise;
      },
    });
    const links = createIniLinks(ports);
    const older = links.refresh();
    const newer = links.refresh();
    second.resolve(SESSION_TEXT);
    first.resolve(null);
    await Promise.all([older, newer]);
    expect(links.isLinked({ type: "sso-session", name: "corp" })).toBe(true);
    expect(ports.changed).toHaveBeenCalledTimes(1);
  });
});
