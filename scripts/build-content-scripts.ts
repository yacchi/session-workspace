#!/usr/bin/env node
import { build } from "vite";

const entries = {
  "console-content-script": "src/content/console/console-content-script.ts",
  "switch-role-content-script":
    "src/content/signin/switch-role-content-script.ts",
  "session-chooser-content-script":
    "src/content/signin/session-chooser-content-script.ts",
};

const run = async (): Promise<void> => {
  for (const [name, input] of Object.entries(entries)) {
    await build({
      configFile: false,
      logLevel: "warn",
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input,
          output: {
            format: "iife",
            entryFileNames: `${name}.js`,
            assetFileNames: "assets/[name][extname]",
            inlineDynamicImports: true,
          },
        },
      },
    });
  }
};

run().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
