#!/usr/bin/env node
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  openSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from "node:fs";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";

export const EXCLUDED_ROOT = "_metadata";
export const STORE_ADDED_MANIFEST_KEYS = ["key", "update_url"];

const sha256Of = (data) => createHash("sha256").update(data).digest("hex");

const byPath = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const walk = (root, relative, out) => {
  const here = relative === "" ? root : join(root, relative);
  for (const entry of readdirSync(here, { withFileTypes: true })) {
    const path =
      relative === "" ? entry.name : `${relative}${sep}${entry.name}`;
    if (relative === "" && entry.name === EXCLUDED_ROOT) continue;
    if (entry.isDirectory()) walk(root, path, out);
    else out.push(path.split(sep).join("/"));
  }
};

const canonicalJson = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.keys(value)
      .sort(byPath)
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  if (typeof value === "number") {
    if (
      !Number.isFinite(value) ||
      (Number.isInteger(value) && !Number.isSafeInteger(value))
    )
      throw new Error("Number outside the exact range");
  }
  return JSON.stringify(value);
};

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const PNG_SAMPLES = { 0: 1, 2: 3, 4: 2, 6: 4 };

const pixelsOfPng = (data) => {
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  let header = null;
  const parts = [];
  for (let at = 8; at + 8 <= data.length; ) {
    const length = data.readUInt32BE(at);
    const type = data.toString("latin1", at + 4, at + 8);
    const body = data.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") header = body;
    if (type === "IDAT") parts.push(body);
    at += 12 + length;
  }
  if (!header) return null;
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const depth = header[8];
  const colorType = header[9];
  const samples = PNG_SAMPLES[colorType];
  if (depth !== 8 || samples === undefined || header[12] !== 0) return null;
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * samples;
  if (raw.length !== height * (stride + 1)) return null;
  const out = Buffer.alloc(height * stride);
  for (let row = 0; row < height; row++) {
    const filter = raw[row * (stride + 1)];
    for (let column = 0; column < stride; column++) {
      const value = raw[row * (stride + 1) + 1 + column];
      const left = column >= samples ? out[row * stride + column - samples] : 0;
      const up = row > 0 ? out[(row - 1) * stride + column] : 0;
      const upLeft =
        row > 0 && column >= samples
          ? out[(row - 1) * stride + column - samples]
          : 0;
      let predicted;
      if (filter === 0) predicted = 0;
      else if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const toLeft = Math.abs(estimate - left);
        const toUp = Math.abs(estimate - up);
        const toUpLeft = Math.abs(estimate - upLeft);
        predicted =
          toLeft <= toUp && toLeft <= toUpLeft
            ? left
            : toUp <= toUpLeft
              ? up
              : upLeft;
      } else return null;
      out[row * stride + column] = (value + predicted) & 255;
    }
  }
  return `${width}x${height}:${colorType}:${sha256Of(out)}`;
};

export const normalizedHash = (path, data) => {
  try {
    if (path.endsWith(".png")) {
      const pixels = pixelsOfPng(data);
      return pixels === null ? null : sha256Of(pixels);
    }
    if (path.endsWith(".json")) {
      const value = JSON.parse(data.toString("utf8"));
      if (path === "manifest.json")
        for (const key of STORE_ADDED_MANIFEST_KEYS) delete value[key];
      return sha256Of(canonicalJson(value));
    }
  } catch {
    return null;
  }
  return null;
};

export const hashTree = (root) => {
  const paths = [];
  walk(root, "", paths);
  paths.sort(byPath);
  return paths.map((path) => {
    const full = join(root, ...path.split("/"));
    let fd;
    try {
      fd = openSync(full, constants.O_RDONLY | constants.O_NOFOLLOW);
    } catch {
      return { path, sha256: "not-a-regular-file", normalized: null };
    }
    let data;
    try {
      if (!fstatSync(fd).isFile())
        return { path, sha256: "not-a-regular-file", normalized: null };
      data = readFileSync(fd);
    } finally {
      closeSync(fd);
    }
    return {
      path,
      sha256: sha256Of(data),
      normalized: normalizedHash(path, data),
    };
  });
};

export const formatNormalized = (entries) =>
  formatHashes(
    entries
      .filter((entry) => entry.normalized !== null)
      .map((entry) => ({ path: entry.path, sha256: entry.normalized })),
  );

export const formatHashes = (entries) =>
  entries
    .map((entry) => {
      if (!/^[0-9a-f]{64}$/.test(entry.sha256))
        throw new Error(`Not a regular file: ${entry.path}`);
      return entry;
    })
    .map((entry) => `${entry.sha256}  ${entry.path}\n`)
    .join("");

export const parseHashes = (text) => {
  const entries = [];
  for (const line of text.split("\n")) {
    if (line === "") continue;
    const match = /^([0-9a-f]{64}) [ *](.+)$/.exec(line);
    if (!match) throw new Error(`Not a hash line: ${line}`);
    entries.push({ sha256: match[1], path: match[2] });
  }
  return entries;
};

export const compareHashes = (expected, actual, expectedNormalized = []) => {
  const have = new Map(actual.map((entry) => [entry.path, entry]));
  const want = new Map(expected.map((entry) => [entry.path, entry.sha256]));
  const wantNormalized = new Map(
    expectedNormalized.map((entry) => [entry.path, entry.sha256]),
  );
  const matched = [];
  const equivalent = [];
  const mismatched = [];
  const missing = [];
  for (const [path, sha256] of want) {
    const found = have.get(path);
    if (found === undefined) missing.push(path);
    else if (found.sha256 === sha256) matched.push(path);
    else if (
      found.normalized !== null &&
      found.normalized === wantNormalized.get(path)
    )
      equivalent.push(path);
    else mismatched.push(path);
  }
  const extra = [...have.keys()].filter((path) => !want.has(path));
  return {
    matched: matched.sort(byPath),
    equivalent: equivalent.sort(byPath),
    mismatched: mismatched.sort(byPath),
    missing: missing.sort(byPath),
    extra: extra.sort(byPath),
  };
};

export const isEntryPoint = (moduleUrl) => {
  const script = process.argv[1];
  return (
    script !== undefined &&
    existsSync(script) &&
    moduleUrl === pathToFileURL(realpathSync(script)).href
  );
};

if (isEntryPoint(import.meta.url)) {
  const [dir, flag] = process.argv.slice(2);
  if (!dir || process.argv.length > 4 || (flag && flag !== "--normalized")) {
    console.error("Usage: file-hashes.mjs <extension-dir> [--normalized]");
    process.exit(2);
  }
  const entries = hashTree(dir);
  process.stdout.write(
    flag ? formatNormalized(entries) : formatHashes(entries),
  );
}
