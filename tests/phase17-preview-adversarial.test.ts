import { describe, expect, it } from "vitest";

import { createEffectiveProfileTable } from "../src/application/effective-configuration-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  ScriptPreview,
  type ScriptPreviewInput,
} from "../src/application/script-preview";
import { resolveIni } from "../src/domain/configuration";
import {
  buildEffectiveConfiguration,
  profileNamesOfIni,
  type EffectiveContribution,
} from "../src/domain/effective-configuration";
import type { ScriptSource } from "../src/domain/script";
import type {
  ScriptAdapterResult,
  ScriptExecutor,
} from "../src/infrastructure/sandbox-script-adapter";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const textOf = (element: FakeElement): string =>
  [
    element.textContent ?? "",
    ...element.children.map((child) => textOf(child)),
  ].join(" ");

// A fake sandbox executor whose answer can be scripted per call, and which
// records every call it received so a test can assert exactly how many
// executions happened and with what.
class ScriptedExecutor implements ScriptExecutor {
  readonly runs: Array<{
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }> = [];

  constructor(
    private readonly answer: (
      call: number,
    ) => Promise<ScriptAdapterResult> | ScriptAdapterResult,
  ) {}

  validateSyntax(): Promise<ScriptAdapterResult> {
    throw new Error("a preview never validates on its own");
  }

  inspect(): Promise<ScriptAdapterResult> {
    throw new Error("a preview never inspects");
  }

  async run(input: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  }): Promise<ScriptAdapterResult> {
    this.runs.push(input);
    return this.answer(this.runs.length);
  }
}

const BASE_INI = `
[profile shared-base]
aws_account_id = 000000000000
role_name = Bootstrap
`;

const ALPHA_INI = `
[profile shared-base]
aws_account_id = 000000000000
role_name = Bootstrap

[profile contested]
source_profile = shared-base
role_arn = arn:aws:iam::111111111111:role/Alpha
`;

const BETA_INI = `
[profile shared-base]
aws_account_id = 000000000000
role_name = Bootstrap

[profile contested]
source_profile = shared-base
role_arn = arn:aws:iam::222222222222:role/Beta
`;

const previewInput = (): ScriptPreviewInput => ({
  sources: [
    {
      providerId: "s3-alpha",
      providerName: "Test provider",
      kind: "s3" as const,
      identity: { region: "us-east-1", bucket: "alpha", key: "config.json" },
      revision: "etag-1",
      text: '{"roles":[]}',
      profiles: null,
    },
    {
      providerId: "s3-beta",
      providerName: "Test provider",
      kind: "s3" as const,
      identity: { region: "us-east-1", bucket: "beta", key: "config.json" },
      revision: "etag-1",
      text: '{"roles":[]}',
      profiles: null,
    },
  ],
  previousIni: BASE_INI,
});

describe("preview adversarial: conflicting sources naming the same profile", () => {
  it("reports both contributing sources when two providers publish the same profile name, instead of picking a winner", () => {
    const contributions: EffectiveContribution[] = [
      {
        sourceId: "s3-alpha",
        kind: "provider",
        profileNames: profileNamesOfIni(ALPHA_INI),
      },
      {
        sourceId: "s3-beta",
        kind: "provider",
        profileNames: profileNamesOfIni(BETA_INI),
      },
    ];
    // Whichever role_arn survived in the merged text, origin must not claim a
    // single winner because there is no way to know which input produced it.
    const merged = `${BASE_INI}
[profile contested]
source_profile = shared-base
role_arn = arn:aws:iam::222222222222:role/Beta
`;
    const result = buildEffectiveConfiguration({
      graph: resolveIni(merged, "tolerant"),
      contributions,
    });
    const contested = result.profiles.find(
      (profile) => profile.profileName === "contested",
    );

    expect(contested?.origin).toEqual({
      kind: "multiple",
      sourceIds: ["s3-alpha", "s3-beta"],
    });
  });
});

describe("preview adversarial: concurrency with a real fetch", () => {
  it("does not let a preview run block on, or get confused by, a fetch that is in flight", async () => {
    // The "real fetch" is modelled as a slow read of the payload the preview
    // consumes: a provider sync that has started writing but has not settled.
    // The preview must read whatever is currently there and run exactly once,
    // never waiting on or merging with the in-flight write.
    let fetchInFlight = true;
    const executor = new ScriptedExecutor(() => ({
      ok: true,
      kind: "output",
      output: BASE_INI,
    }));
    const preview = new ScriptPreview(executor, {
      read: async () => {
        // A read that happens to land while a fetch is still in flight must
        // still return promptly with the last-settled payload, not hang
        // waiting for the fetch, and must not be re-entered.
        expect(fetchInFlight).toBe(true);
        return previewInput();
      },
    });

    const runPromise = preview.run("(sources) => sources[0].text");
    // Simulate the in-flight fetch settling only after the preview's read
    // already happened.
    fetchInFlight = false;
    const result = await runPromise;

    expect(result.ok).toBe(true);
    expect(executor.runs).toHaveLength(1);
    // Exactly the sources the preview's own read produced, not something the
    // concurrent fetch overwrote mid-run.
    expect(executor.runs[0].sources).toEqual(previewInput().sources);
  });
});

describe("preview adversarial: a script that times out", () => {
  it("surfaces SCRIPT_TIMEOUT as the reason rather than a silent hang or a generic failure", async () => {
    const executor = new ScriptedExecutor(() => ({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    }));
    const preview = new ScriptPreview(executor, {
      read: () => Promise.resolve(previewInput()),
    });

    const result = await preview.run("(sources) => { while (true) {} }");

    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_TIMEOUT",
      detail: null,
    });
    // A timeout is still a single execution: the preview must not retry the
    // hung script through a second call.
    expect(executor.runs).toHaveLength(1);
  });
});

describe("preview adversarial: an effective view with zero usable profiles", () => {
  it("still reports the count and the reason, rather than reading like an empty or broken table", () => {
    installFakeDocument();
    try {
      const allBroken = `
[profile only-profile]
source_profile = nowhere
role_arn = arn:aws:iam::111111111111:role/Broken
`;
      const view = buildEffectiveConfiguration({
        graph: resolveIni(allBroken, "tolerant"),
        revision: 3,
      });

      expect(view.usableCount).toBe(0);
      expect(view.unusableCount).toBe(1);
      expect(view.switchable).toBe(false);

      const rendered = createEffectiveProfileTable({
        locale: "en",
        idPrefix: "zero-usable",
        sourceLabel: (id) => id,
      });
      rendered.render(view);
      const root = asFake(rendered.element);
      const rows = findById(root, "zero-usable-rows");
      const warning = findById(root, "zero-usable-warning");

      expect(rows?.children).toHaveLength(1);
      expect(textOf(rows!.children[0])).toContain("Not usable");
      expect(textOf(rows!.children[0])).toContain("PROFILE_REFERENCE_MISSING");
      // The "nothing here is switchable" warning must be visible, not just
      // implied by an empty-looking table.
      expect(warning?.textContent).toBe(
        providerCopy("en").effectiveNotSwitchable,
      );
    } finally {
      removeFakeDocument();
    }
  });
});

describe("preview adversarial: a profile whose colour is absent", () => {
  it("renders an explicit no-colour marker instead of an empty or invalid swatch", () => {
    installFakeDocument();
    try {
      const noColorIni = `
[profile shared-base]
aws_account_id = 000000000000
role_name = Bootstrap

[profile colourless]
source_profile = shared-base
role_arn = arn:aws:iam::111111111111:role/Colourless
`;
      const view = buildEffectiveConfiguration({
        graph: resolveIni(noColorIni, "tolerant"),
      });
      const profile = view.profiles.find((p) => p.profileName === "colourless");
      expect(profile?.color).toBeNull();

      const rendered = createEffectiveProfileTable({
        locale: "en",
        idPrefix: "no-colour",
        sourceLabel: (id) => id,
      });
      rendered.render(view);
      const root = asFake(rendered.element);
      const rows = findById(root, "no-colour-rows")!;
      const colourlessRow = rows.children.find((row) =>
        textOf(row).includes("colourless"),
      )!;

      // No swatch element rendered for a colourless profile.
      const swatch = colourlessRow.children.find((cell) =>
        cell.children.some((child) => child.className === "effective-swatch"),
      );
      expect(swatch).toBeUndefined();
      expect(textOf(colourlessRow)).toContain(
        providerCopy("en").effectiveNoColor,
      );
    } finally {
      removeFakeDocument();
    }
  });
});
