import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  symlinkSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { deflateSync } from "node:zlib";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const hashes = join(root, "scripts/file-hashes.mjs");
const verify = join(root, "scripts/verify-installed.mjs");

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (data: Buffer): number => {
  let c = 0xffffffff;
  for (const byte of data) c = crcTable[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, body: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
};
const png = (rows: number[][], filter: 0 | 1): Buffer => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(rows[0].length / 4, 0);
  header.writeUInt32BE(rows.length, 4);
  header[8] = 8;
  header[9] = 6;
  const lines = rows.map((row) => {
    const coded = row.map((value, at) =>
      filter === 1 ? (value - (at >= 4 ? row[at - 4] : 0)) & 255 : value,
    );
    return Buffer.from([filter, ...coded]);
  });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(lines))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};
const pixels = [
  [1, 2, 3, 255, 4, 5, 6, 255],
  [7, 8, 9, 255, 10, 11, 12, 128],
];

let built: string;
let installed: string;
let lists: string;

const put = (base: string, path: string, data: string | Buffer): void => {
  mkdirSync(dirname(join(base, path)), { recursive: true });
  writeFileSync(join(base, path), data);
};
const run = (script: string, ...args: string[]) =>
  spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
const writeLists = (): string => {
  writeFileSync(join(lists, "FILES.sha256"), run(hashes, built).stdout);
  writeFileSync(
    join(lists, "FILES.normalized.sha256"),
    run(hashes, built, "--normalized").stdout,
  );
  return join(lists, "FILES.sha256");
};

beforeEach(() => {
  const base = mkdtempSync(join(tmpdir(), "verify-installed-"));
  built = join(base, "built");
  installed = join(base, "installed");
  lists = join(base, "lists");
  mkdirSync(lists);
  for (const dir of [built, installed]) {
    put(dir, "popup.js", "console.log(1);\n");
    put(dir, "help/a.html", "<p>a</p>\n");
  }
  put(built, "manifest.json", '{\n  "name": "x",\n  "version": "1.0.0"\n}\n');
  put(
    installed,
    "manifest.json",
    '{"version":"1.0.0","name":"x","key":"k","update_url":"u"}',
  );
  put(built, "icon.png", png(pixels, 0));
  put(installed, "icon.png", png(pixels, 1));
  put(installed, "_metadata/verified_contents.json", "{}");
});

afterEach(() => {
  rmSync(dirname(built), { recursive: true, force: true });
});

describe("verify-installed", () => {
  it("lists files sorted with paths relative to the root and no _metadata", () => {
    put(built, "_metadata/x.json", "{}");
    const lines = run(hashes, built).stdout.trim().split("\n");
    expect(lines.map((line) => line.slice(66))).toEqual([
      "help/a.html",
      "icon.png",
      "manifest.json",
      "popup.js",
    ]);
    expect(lines[0]).toMatch(/^[0-9a-f]{64} {2}help\/a\.html$/);
  });

  it("accepts a store copy whose JSON, manifest keys and PNG encoding differ", () => {
    const result = run(verify, installed, writeLists());
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("EQUIVALENT icon.png");
    expect(result.stdout).toContain("EQUIVALENT manifest.json");
    expect(result.stdout).toContain("2 identical, 2 equivalent");
  });

  it("reports a changed file", () => {
    const list = writeLists();
    put(installed, "popup.js", "console.log(2);\n");
    const result = run(verify, installed, list);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MISMATCH  popup.js");
  });

  it("does not excuse a changed manifest value or changed pixels", () => {
    const list = writeLists();
    put(installed, "manifest.json", '{"version":"1.0.1","name":"x","key":"k"}');
    put(
      installed,
      "icon.png",
      png([[...pixels[0]], [7, 8, 9, 255, 10, 11, 12, 129]], 1),
    );
    const result = run(verify, installed, list);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MISMATCH  manifest.json");
    expect(result.stdout).toContain("MISMATCH  icon.png");
  });

  it("does not excuse a changed key other than the two the store adds", () => {
    const list = writeLists();
    put(
      installed,
      "manifest.json",
      '{"version":"1.0.0","name":"x","key":"k","permissions":["tabs"]}',
    );
    expect(run(verify, installed, list).stdout).toContain(
      "MISMATCH  manifest.json",
    );
  });

  it("reports missing and extra files", () => {
    const list = writeLists();
    rmSync(join(installed, "help/a.html"));
    put(installed, "extra.js", "x");
    const result = run(verify, installed, list);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MISSING   help/a.html");
    expect(result.stdout).toContain("EXTRA     extra.js");
  });

  it("needs the normalized list to excuse a re-encoded file", () => {
    const list = writeLists();
    rmSync(join(lists, "FILES.normalized.sha256"));
    const result = run(verify, installed, list);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MISMATCH  icon.png");
  });

  it("reports a symlink as extra and rejects numbers outside the exact range", () => {
    const list = writeLists();
    symlinkSync("/etc/hosts", join(installed, "link.js"));
    const linked = run(verify, installed, list);
    expect(linked.status).toBe(1);
    expect(linked.stdout).toContain("EXTRA     link.js");
    put(built, "d.json", '{"x":null}');
    put(installed, "d.json", '{"x":1e400}');
    const again = writeLists();
    rmSync(join(installed, "link.js"));
    expect(run(verify, installed, again).stdout).toContain("MISMATCH  d.json");
  });

  it("refuses a list that is not hash lines", () => {
    writeFileSync(join(lists, "FILES.sha256"), "not a hash\n");
    expect(run(verify, installed, join(lists, "FILES.sha256")).status).not.toBe(
      0,
    );
  });

  it("still compares when the scripts are reached through a symbolic link", () => {
    const linked = join(dirname(built), "linked");
    symlinkSync(join(root, "scripts"), linked);
    const list = writeLists();
    put(installed, "popup.js", "changed\n");

    expect(run(join(linked, "file-hashes.mjs"), built).stdout).toBe(
      run(hashes, built).stdout,
    );
    const result = run(join(linked, "verify-installed.mjs"), installed, list);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("MISMATCH  popup.js");
  });

  it("agrees with shasum on the listing", () => {
    const check = spawnSync(
      "shasum",
      ["-a", "256", "-c", join(lists, "FILES.sha256")],
      {
        cwd: built,
        encoding: "utf8",
      },
    );
    writeLists();
    const again = spawnSync(
      "shasum",
      ["-a", "256", "-c", join(lists, "FILES.sha256")],
      {
        cwd: built,
        encoding: "utf8",
      },
    );
    expect(check.status).not.toBe(0);
    expect(again.status).toBe(0);
  });
});
