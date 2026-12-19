import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

const git = (...args: string[]): string | null => {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim();
  } catch {
    return null;
  }
};
const vcsRevision = git("rev-parse", "--short", "HEAD");
const vcsModified =
  vcsRevision === null ? null : git("status", "--porcelain") !== "";

const ICON_SOURCE = "assets/icon.svg";
const ICON_SIZES = [16, 32, 48, 128] as const;
const ICON_STORE_ART = 96;

const iconPlugin = (): Plugin => ({
  name: "arw-icons",
  buildStart() {
    this.addWatchFile(ICON_SOURCE);
  },
  generateBundle() {
    const svg = readFileSync(ICON_SOURCE, "utf8");
    const box = /viewBox="0 0 (\d+(?:\.\d+)?) \1"/.exec(svg);
    if (!box)
      throw new Error(`${ICON_SOURCE} must have a square viewBox at 0 0`);
    const side = Number(box[1]);
    for (const size of ICON_SIZES) {
      const art = size === 128 ? ICON_STORE_ART : size;
      const span = (side * size) / art;
      const margin = (span - side) / 2;
      const framed = svg.replace(
        box[0],
        `viewBox="${-margin} ${-margin} ${span} ${span}"`,
      );
      const png = new Resvg(framed, {
        fitTo: { mode: "width", value: size },
      })
        .render()
        .asPng();
      this.emitFile({
        type: "asset",
        fileName: `icons/icon-${size}.png`,
        source: png,
      });
    }
  },
});

export default defineConfig({
  plugins: [iconPlugin()],
  test: {
    maxWorkers: "50%",
  },
  define: {
    __ARW_DEV_SURFACE__: JSON.stringify(process.env.ARW_DEV_SURFACE === "1"),
    __ARW_VCS_REVISION__: JSON.stringify(vcsRevision),
    __ARW_VCS_MODIFIED__: JSON.stringify(vcsModified),
    __ARW_PRODUCT_REVISION__: JSON.stringify(
      process.env.ARW_DEV_SURFACE === "1"
        ? `dev-${Date.now()}`
        : (
            JSON.parse(readFileSync("public/manifest.json", "utf8")) as {
              version: string;
            }
          ).version,
    ),
  },
  build: {
    emptyOutDir: true,
    modulePreload: false,
    rollupOptions: {
      input: {
        popup: "popup.html",
        options: "options.html",
        "approval-notice": "approval-notice.html",
        "identity-center-callback": "identity-center-callback.html",
        setup: "setup.html",
        "session-details": "session-details.html",
        "service-worker": "src/background/service-worker.ts",
        offscreen: "src/offscreen.ts",
        "sandbox-host": "src/sandbox/sandbox-host.ts",
      },
      output: {
        assetFileNames: "assets/[name][extname]",
        chunkFileNames: "[name].js",
        entryFileNames: "[name].js",
      },
    },
  },
});
