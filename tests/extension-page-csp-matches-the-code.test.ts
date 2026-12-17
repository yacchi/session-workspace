import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src");

const policy = (name: "extension_pages" | "sandbox"): string =>
  (
    JSON.parse(readFileSync(join(ROOT, "public/manifest.json"), "utf8")) as {
      content_security_policy: Record<string, string>;
    }
  ).content_security_policy[name];

const sources = (directory: string): string[] =>
  readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return sources(path);
    return path.endsWith(".ts") ? [path] : [];
  });

const filesMatching = (pattern: RegExp, excluded: RegExp): string[] =>
  sources(SRC)
    .map((file) => relative(SRC, file))
    .filter((file) => !excluded.test(file))
    .filter((file) => pattern.test(readFileSync(join(SRC, file), "utf8")))
    .sort();

describe("the extension page CSP against what the code does", () => {
  const connect = policy("extension_pages")
    .split(";")
    .map((directive) => directive.trim())
    .find((directive) => directive.startsWith("connect-src "));

  it("admits only AWS hosts and the loopback for connections", () => {
    expect(connect?.split(" ").slice(1)).toEqual([
      "'self'",
      "https://*.amazonaws.com",
      "https://console.aws.amazon.com",
      "https://*.console.aws.amazon.com",
      "https://signin.aws.amazon.com",
      "https://*.signin.aws.amazon.com",
      "https://*.app.aws",
      "http://127.0.0.1:*",
    ]);
  });

  it("is told about every place that opens a connection", () => {
    expect(
      filesMatching(/\bfetch\(/, /^(content|sandbox)\//).filter(
        (file) =>
          !/^application\/(connection-configuration-provider|identity-center-assignments-source|project-listing-source)\.ts$/.test(
            file,
          ),
      ),
    ).toEqual([
      "application/loopback-configuration-provider.ts",
      "application/provider-ui.ts",
      "application/s3-configuration-provider.ts",
      "application/script-agent-session.ts",
      "background/console-protocols.ts",
      "background/message-router.ts",
      "background/provider-runtime-controller.ts",
      "infrastructure/assume-role-gateway.ts",
      "infrastructure/connected-accounts.ts",
      "infrastructure/console-session-listing.ts",
      "infrastructure/identity-center-portal-transport.ts",
      "infrastructure/identity-center-transport.ts",
      "infrastructure/organization-bucket-reader.ts",
    ]);
  });

  it("uses no other way to open a connection", () => {
    expect(
      filesMatching(
        /new WebSocket\(|new EventSource\(|XMLHttpRequest|sendBeacon\(|new WebTransport\(|RTCPeerConnection/,
        /^$/,
      ),
    ).toEqual([]);
  });

  it("writes no markup or script from a string in the pages and the worker", () => {
    expect(
      filesMatching(
        /\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write\(|\.srcdoc\b|createContextualFragment|new Function\(|\beval\(|DOMParser|setHTMLUnsafe|parseHTMLUnsafe|new Worker\(|new SharedWorker\(|createElement\(\s*["']script["']/,
        /^(sandbox|content)\//,
      ),
    ).toEqual([]);
  });

  it("requires Trusted Types for scripts and admits no policy", () => {
    expect(policy("extension_pages")).toContain(
      "require-trusted-types-for 'script'; trusted-types 'none'",
    );
    expect(filesMatching(/trustedTypes|createPolicy\(/, /^$/)).toEqual([]);
  });

  it("closes what a page does not draw with: default, form and image sources", () => {
    const directives = policy("extension_pages")
      .split(";")
      .map((directive) => directive.trim());
    expect(directives).toContain("default-src 'self'");
    expect(directives).toContain("form-action 'none'");
    expect(directives).toContain("img-src 'self' data:");
    for (const directive of ["style-src", "font-src", "media-src"])
      expect(directives.some((d) => d.startsWith(directive))).toBe(false);
  });

  it("draws with nothing the policy keeps closed", () => {
    const pages = readdirSync(ROOT)
      .filter((name) => name.endsWith(".html"))
      .map((name) => readFileSync(join(ROOT, name), "utf8"));
    const styles = readdirSync(SRC)
      .filter((name) => name.endsWith(".css"))
      .map((name) => readFileSync(join(SRC, name), "utf8"));
    for (const page of pages) {
      expect(page).not.toMatch(/\sstyle\s*=|<style|<img\s|<svg|@import/i);
      expect(page).not.toMatch(/\son[a-z]+\s*=/i);
    }
    for (const sheet of styles) {
      expect(sheet).not.toMatch(/@font-face|@import\s+(?:url\()?["']?https?:/);
      const urls = [...sheet.matchAll(/url\(\s*["']?([^"')]*)/g)].map(
        ([, url]) => url.slice(0, 15),
      );
      for (const url of urls) expect(url).toBe("data:image/svg+");
    }
    expect(
      filesMatching(
        /setAttribute\(\s*["']style["']|\.cssText\b|createElement\(\s*["']style["']|new Image\(|createElement\(\s*["'](?:audio|video|link)["']/,
        /^(sandbox|content)\//,
      ),
    ).toEqual([]);
  });

  it("loads images only from the help animations, from its own origin", () => {
    const file = "application/options-detail.ts";
    expect(
      filesMatching(/createElement\(\s*["']img["']/, /^(sandbox|content)\//),
    ).toEqual([file]);
    const source = readFileSync(join(SRC, file), "utf8");
    const paths = [
      ...source.matchAll(
        /setAttribute\(\s*["'](?:src|srcset)["']\s*,\s*([^)]+)\)/g,
      ),
    ].map(([, path]) => path);
    expect(paths).toHaveLength(2);
    for (const path of paths) expect(path).toMatch(/^[`"']\/help\//);
    expect(source).not.toMatch(/\.(?:src|srcset)\s*=/);
  });
});
