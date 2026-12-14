import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");
const ROOT = join(__dirname, "..");
const PAGE_ENTRIES = [
  "popup",
  "options",
  "session-details",
  "approval-notice",
  "identity-center-callback",
  "setup",
];
const NON_PAGE_INPUTS = ["service-worker", "offscreen", "sandbox-host"];
const AUTH_STORAGE_KEYS = [
  "configuration.provider.auth",
  "configuration.provider.identityCenter",
  "configuration.provider.accessTokens",
];
const MAY_NAME_AUTH_STORAGE_KEYS = ["domain/sync-storage.ts"];
const SYNC_ONLY_WHOLE_AREA_READ = [
  "infrastructure/storage-areas.ts",
  "infrastructure/chunked-sync-store.ts",
];
const WHOLE_AREA_READ =
  /\.get\(\s*(?:null|undefined)?\s*\)|(?<!permissions)\.getAll\(\s*\)|\bgetKeys\b/;
const CREDENTIAL_STORAGE = [
  "infrastructure/provider-auth-runtime-repository.ts",
  "infrastructure/identity-center-authorization-store.ts",
];
const CREDENTIAL_FIELDS =
  /opaqueToken|proofKey|clientSecret|codeVerifier|secretAccessKey|sessionToken|refreshToken/;

const IMPORT =
  /(?:\bimport(?!\s+type\b)|\bexport(?!\s+type\b))\s[^;]*?\sfrom\s*["'](\.[^"']+)["']|\bimport\s*["'](\.[^"']+)["']|\bimport\(\s*["'](\.[^"']+)["']\s*\)/g;

const resolveModule = (from: string, specifier: string): string | null => {
  const base = normalize(join(dirname(from), specifier.replace(/\?.*$/, "")));
  for (const candidate of [`${base}.ts`, join(base, "index.ts"), base])
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  return null;
};

const closureOf = (entry: string): Map<string, string> => {
  const seen = new Map<string, string>();
  const pending = [join(SRC, `${entry}.ts`)];
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    const source = readFileSync(file, "utf8");
    seen.set(file, source);
    for (const match of source.matchAll(IMPORT)) {
      const specifier = match[1] ?? match[2] ?? match[3];
      const next = resolveModule(file, specifier);
      if (next === null)
        throw new Error(
          `${relative(SRC, file)} imports ${specifier}, which does not resolve`,
        );
      if (next.endsWith(".ts")) pending.push(next);
    }
  }
  return seen;
};

describe("what the extension pages can load", () => {
  it.each(PAGE_ENTRIES)(
    "%s does not import the modules that store credentials",
    (entry) => {
      const reached = [...closureOf(entry).keys()].map((file) =>
        relative(SRC, file),
      );
      expect(
        reached.filter((file) => CREDENTIAL_STORAGE.includes(file)),
      ).toEqual([]);
    },
  );

  it.each(PAGE_ENTRIES)(
    "%s loads no infrastructure or application module that names a credential field",
    (entry) => {
      const offenders = [...closureOf(entry)]
        .filter(([file]) =>
          /^(infrastructure|application)\//.test(relative(SRC, file)),
        )
        .filter(([, source]) => CREDENTIAL_FIELDS.test(source))
        .map(([file]) => relative(SRC, file));
      expect(offenders).toEqual([]);
    },
  );

  it.each(PAGE_ENTRIES)(
    "%s never names where the authorization is stored",
    (entry) => {
      const offenders = [...closureOf(entry)]
        .filter(
          ([file]) => !MAY_NAME_AUTH_STORAGE_KEYS.includes(relative(SRC, file)),
        )
        .filter(([, source]) =>
          AUTH_STORAGE_KEYS.some((key) => source.includes(key)),
        )
        .map(([file]) => relative(SRC, file));
      expect(offenders).toEqual([]);
    },
  );

  it.each(PAGE_ENTRIES)("%s never reads a whole storage area", (entry) => {
    const offenders = [...closureOf(entry)]
      .filter(
        ([file]) => !SYNC_ONLY_WHOLE_AREA_READ.includes(relative(SRC, file)),
      )
      .filter(([, source]) => WHOLE_AREA_READ.test(source))
      .map(([file]) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it("keeps the whole-area read to the sync backend, which cannot hold a session", () => {
    const source = readFileSync(
      join(SRC, SYNC_ONLY_WHOLE_AREA_READ[0]),
      "utf8",
    );
    expect(source.match(/\.get\(\s*null\s*\)/g)).toHaveLength(1);
    expect(source).toContain("getAll: () => area.get(null)");
    expect(source).toContain("chrome.storage.sync");
    expect(
      readFileSync(join(SRC, "infrastructure/chunked-sync-store.ts"), "utf8"),
    ).toContain("private readonly area: SyncCapableArea");
  });

  it("still flags every whole-area read but the permission listing", () => {
    for (const read of [
      "area.getAll()",
      "chrome.storage.local.getAll( )",
      "chrome.storage.session.get(null)",
      "area.get()",
      "area.get(undefined)",
      "area.getKeys()",
    ])
      expect(WHOLE_AREA_READ.test(read), read).toBe(true);
    expect(WHOLE_AREA_READ.test("chrome.permissions.getAll()")).toBe(false);
  });

  it("lists every page the build has", () => {
    const config = readFileSync(join(ROOT, "vite.config.ts"), "utf8");
    const block = config.match(/input:\s*\{([^}]*)\}/)?.[1] ?? "";
    const inputs = [
      ...block.matchAll(/["']?([\w-]+)["']?:\s*["']([^"']+)["']/g),
    ];
    const pages = inputs
      .filter(([, , path]) => path.endsWith(".html"))
      .map(([, name]) => name);
    expect(pages.sort()).toEqual([...PAGE_ENTRIES].sort());
    expect(
      inputs.filter(([, , path]) => !path.endsWith(".html")).map(([, n]) => n),
    ).toEqual(NON_PAGE_INPUTS);
    for (const [, name, path] of inputs.filter(([, , p]) =>
      p.endsWith(".html"),
    ))
      expect(readFileSync(join(ROOT, path), "utf8")).toContain(
        `src="/src/${name}.ts"`,
      );
  });

  it("still names modules that exist, and still follows imports", () => {
    for (const file of CREDENTIAL_STORAGE)
      expect(existsSync(join(SRC, file))).toBe(true);
    const reached = [...closureOf("options").keys()].map((file) =>
      relative(SRC, file),
    );
    expect(reached).toContain("domain/configuration-provider.ts");
    expect(reached.length).toBeGreaterThan(50);
  });
});
