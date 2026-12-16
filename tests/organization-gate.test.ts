import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import { MANAGED_ORGANIZATION_DOCUMENT_KEY } from "../src/infrastructure/organization-repository";

describe.runIf(!ORGANIZATION_SETTINGS_OPEN)(
  "the managed schema while organization settings are closed",
  () => {
    it("offers no managed property", () => {
      const schema = JSON.parse(
        readFileSync(
          join(__dirname, "..", "public/managed-schema.json"),
          "utf8",
        ),
      ) as { properties: Record<string, unknown> };
      expect(Object.keys(schema.properties)).toEqual([]);
      expect(schema.properties).not.toHaveProperty(
        MANAGED_ORGANIZATION_DOCUMENT_KEY,
      );
    });
  },
);
