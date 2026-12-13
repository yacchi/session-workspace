import { describe, expect, it } from "vitest";

import { readSourceProfiles } from "../src/domain/script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const run = (functionSource: string, text: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce: "parse-name-test-nonce",
    type: "RUN_SCRIPT",
    payload: {
      functionSource,
      sources: [
        {
          providerId: "manual",
          providerName: "manual",
          revision: "r1",
          kind: "manual",
          text,
          profiles: readSourceProfiles(text).profiles,
        },
      ],
      previousIni: "",
    },
  });

const outputOf = (result: Awaited<ReturnType<typeof run>>) =>
  (result.payload as { kind: string; output?: string }).output ?? "";

describe("arw.parseName inside a script", () => {
  it("hands the script the parsed name, frozen, and null for other input", async () => {
    const result = await run(
      `const pipeline = [
        (profiles) => profiles.map((profile) => {
          const name = arw.parseName("  AWSReservedSSO_Data_Admin_0123456789abcdef ");
          let mutated = "no";
          try {
            name.roleName = "changed";
            mutated = name.roleName === "changed" ? "yes" : "no";
          } catch (error) {
            mutated = "threw";
          }
          return {
            ...profile,
            values: {
              set: name.permissionSet,
              frozen: String(Object.isFrozen(name)),
              mutated,
              none: String(arw.parseName(42) === null),
            },
          };
        }),
      ];`,
      "[x]\nregion = us-east-1\n",
    );
    const output = outputOf(result);
    expect(output).toContain("set = Data_Admin");
    expect(output).toContain("frozen = true");
    expect(output).not.toContain("mutated = yes");
    expect(output).toContain("none = true");
  });
});
