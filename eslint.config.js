import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      ".playwright/**",
      ".playwright-cli/**",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx}"],
  },
  {
    files: ["public/**/*.js"],
    languageOptions: {
      globals: { document: "readonly", localStorage: "readonly" },
    },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        console: "readonly",
        fetch: "readonly",
        process: "readonly",
        setTimeout: "readonly",
        URL: "readonly",
        WebSocket: "readonly",
      },
    },
  },
  {
    files: ["examples/**/*.js"],
    languageOptions: {
      globals: {
        arw: "readonly",
        console: "readonly",
        crypto: "readonly",
        TextEncoder: "readonly",
        TextDecoder: "readonly",
      },
    },
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { varsIgnorePattern: "^(?:pipeline|parseSource)$" },
      ],
    },
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/infrastructure/storage-areas.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "MemberExpression[object.object.name='chrome'][object.property.name='storage'][property.name='sync']",
          message:
            "chrome.storage.sync may only be reached through chromeSyncArea() in src/infrastructure/storage-areas.ts.",
        },
      ],
    },
  },
);
