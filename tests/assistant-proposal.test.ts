import { describe, expect, it } from "vitest";

import {
  adoptProposal,
  diffEffectiveConfiguration,
  parseAgentProposal,
  type AdoptResult,
  type ProposalAdopters,
} from "../src/application/assistant-proposal";
import {
  EMPTY_EFFECTIVE_CONFIGURATION,
  type EffectiveConfiguration,
  type EffectiveProfile,
} from "../src/domain/effective-configuration";

const profile = (
  profileName: string,
  overrides: Partial<EffectiveProfile> = {},
): EffectiveProfile => ({
  profileName,
  accountRef: "000000000000",
  roleName: "Reader",
  displayName: null,
  region: null,
  color: null,
  colorOrigin: { kind: "none" },
  priority: null,
  priorityOrigin: { kind: "none" },
  sourceProfileName: "base",
  role: "switchable",
  usable: true,
  arwAutoRenew: false,
  uses: 0,
  tags: [],
  accountName: null,
  origin: { kind: "manual", sourceIds: ["manual"] },
  reasons: [],
  ...overrides,
});

const configuration = (
  profiles: EffectiveProfile[],
): EffectiveConfiguration => ({
  ...EMPTY_EFFECTIVE_CONFIGURATION,
  profiles,
  usableCount: profiles.filter((entry) => entry.usable).length,
});

describe("The difference in the effective configuration", () => {
  it("names the added, removed and changed profiles and the fields that changed", () => {
    const delta = diffEffectiveConfiguration(
      configuration([
        profile("gone"),
        profile("same"),
        profile("recoloured", { color: "336699" }),
        profile("broken"),
        profile("retagged", { tags: ["a"] }),
      ]),
      configuration([
        profile("same", {
          origin: { kind: "provider", sourceIds: ["x"] },
          tags: [],
        }),
        profile("retagged", { tags: ["a", "b"] }),
        profile("recoloured", { color: "cc0000", region: "eu-west-1" }),
        profile("broken", { usable: false, reasons: [] }),
        profile("new"),
      ]),
    );

    expect(delta).toEqual({
      before: { profileCount: 5, usableCount: 5 },
      after: { profileCount: 5, usableCount: 4 },
      added: ["new"],
      removed: ["gone"],
      changed: [
        { profileName: "broken", keys: ["usable"] },
        { profileName: "recoloured", keys: ["region", "color"] },
        { profileName: "retagged", keys: ["tags"] },
      ],
    });
  });

  it("finds nothing between equal configurations", () => {
    const same = configuration([profile("a"), profile("b")]);

    expect(diffEffectiveConfiguration(same, same)).toMatchObject({
      added: [],
      removed: [],
      changed: [],
    });
  });
});

describe("Adopting a proposal", () => {
  const recording = (results: {
    manualIni?: AdoptResult;
    script?: AdoptResult;
  }) => {
    const calls: string[] = [];
    const adopters: ProposalAdopters = {
      manualIni: async (text) => {
        calls.push(`manualIni:${text}`);
        return results.manualIni ?? { ok: true };
      },
      script: async (text) => {
        calls.push(`script:${text}`);
        return results.script ?? { ok: true };
      },
    };
    return { adopters, calls };
  };

  it("adopts the manual configuration before the script", async () => {
    const { adopters, calls } = recording({});

    const outcomes = await adoptProposal(
      { script: "script", manualIni: "ini" },
      adopters,
    );

    expect(calls).toEqual(["manualIni:ini", "script:script"]);
    expect(outcomes).toEqual({
      manualIni: { status: "adopted" },
      script: { status: "adopted" },
    });
  });

  it("does not adopt the script once the manual configuration fails", async () => {
    const { adopters, calls } = recording({
      manualIni: { ok: false, reason: "NO_USABLE_PROFILE" },
    });

    const outcomes = await adoptProposal(
      { manualIni: "ini", script: "script" },
      adopters,
    );

    expect(calls).toEqual(["manualIni:ini"]);
    expect(outcomes).toEqual({
      manualIni: { status: "failed", reason: "NO_USABLE_PROFILE" },
      script: { status: "skipped" },
    });
  });

  it("treats a throwing adopter as a failure", async () => {
    const { calls } = recording({});
    const outcomes = await adoptProposal(
      { manualIni: "ini", script: "script" },
      {
        manualIni: async () => {
          throw new Error("message failed");
        },
        script: async (text) => {
          calls.push(text);
          return { ok: true };
        },
      },
    );

    expect(calls).toEqual([]);
    expect(outcomes.manualIni).toMatchObject({ status: "failed" });
    expect(outcomes.script).toEqual({ status: "skipped" });
  });

  it("adopts a single item on its own", async () => {
    const { adopters, calls } = recording({});

    expect(await adoptProposal({ script: "script" }, adopters)).toEqual({
      script: { status: "adopted" },
    });
    expect(await adoptProposal({ manualIni: "" }, adopters)).toEqual({
      manualIni: { status: "adopted" },
    });
    expect(calls).toEqual(["script:script", "manualIni:"]);
  });

  it("reports a failed script after an adopted manual configuration", async () => {
    const { adopters } = recording({
      script: { ok: false, reason: "SCRIPT_NONDETERMINISTIC" },
    });

    expect(
      await adoptProposal({ manualIni: "ini", script: "s" }, adopters),
    ).toEqual({
      manualIni: { status: "adopted" },
      script: {
        status: "failed",
        reason: "SCRIPT_NONDETERMINISTIC",
      },
    });
  });
});

describe("Reading a proposal", () => {
  it("ignores a settings or providers item the same way as any other unknown key", () => {
    expect(
      parseAgentProposal(
        JSON.stringify({ settings: "{}", providers: "[]", manualIni: "x" }),
      ),
    ).toEqual({ manualIni: "x" });
    expect(
      parseAgentProposal(JSON.stringify({ settings: "{}", providers: "[]" })),
    ).toBeNull();
    expect(parseAgentProposal(JSON.stringify({ bogus: "{}" }))).toBeNull();
  });
});
