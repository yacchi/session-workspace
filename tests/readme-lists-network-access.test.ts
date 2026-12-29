import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");

const manifest = JSON.parse(
  readFileSync(join(ROOT, "public/manifest.json"), "utf8"),
) as {
  permissions: string[];
  host_permissions: string[];
  optional_host_permissions: string[];
  externally_connectable: { matches: string[] };
  content_security_policy: { extension_pages: string };
};

const connectSources = manifest.content_security_policy.extension_pages
  .split(";")
  .map((directive) => directive.trim())
  .find((directive) => directive.startsWith("connect-src "))!
  .split(" ")
  .slice(1);

const section = (file: string, heading: string): string => {
  const text = readFileSync(join(ROOT, file), "utf8");
  const start = text.indexOf(`\n## ${heading}\n`);
  expect(start).toBeGreaterThan(-1);
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end === -1 ? undefined : end);
};

describe.each([
  ["README.md", "Network access and permissions"],
  ["README.ja.md", "通信先と権限"],
  ["README.zh-CN.md", "网络访问与权限"],
])("%s", (file, heading) => {
  const text = section(file, heading);

  it.each([
    ...manifest.permissions,
    ...manifest.host_permissions,
    ...manifest.optional_host_permissions,
    ...manifest.externally_connectable.matches,
    ...connectSources,
  ])("names %s", (entry) => {
    expect(text).toContain(`\`${entry}\``);
  });
});
