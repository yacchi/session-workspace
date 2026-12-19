#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import { compareHashes, hashTree, parseHashes } from "./file-hashes.mjs";

export const NORMALIZED_LIST = "FILES.normalized.sha256";

export const verify = (directory, listFile) => {
  const normalizedFile = join(dirname(listFile), NORMALIZED_LIST);
  const result = compareHashes(
    parseHashes(readFileSync(listFile, "utf8")),
    hashTree(directory),
    existsSync(normalizedFile)
      ? parseHashes(readFileSync(normalizedFile, "utf8"))
      : [],
  );
  const ok =
    result.mismatched.length === 0 &&
    result.missing.length === 0 &&
    result.extra.length === 0;
  return { ...result, ok };
};

export const report = (result) => {
  const lines = [];
  for (const path of result.equivalent) lines.push(`EQUIVALENT ${path}`);
  for (const path of result.mismatched) lines.push(`MISMATCH  ${path}`);
  for (const path of result.missing) lines.push(`MISSING   ${path}`);
  for (const path of result.extra) lines.push(`EXTRA     ${path}`);
  lines.push(
    `${result.matched.length} identical, ${result.equivalent.length} equivalent, ${result.mismatched.length} mismatched, ${result.missing.length} missing, ${result.extra.length} extra`,
  );
  lines.push(result.ok ? "OK" : "DIFFERENT");
  return lines.join("\n") + "\n";
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.length !== 4) {
    console.error("Usage: verify-installed.mjs <extension-dir> <FILES.sha256>");
    process.exit(2);
  }
  const result = verify(process.argv[2], process.argv[3]);
  process.stdout.write(report(result));
  process.exit(result.ok ? 0 : 1);
}
