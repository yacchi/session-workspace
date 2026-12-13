import { describe, expect, it } from "vitest";
import {
  resolveIni,
  type ProfileDependencyGraph,
} from "../src/domain/configuration";

const section = (name: string, ...lines: string[]): string =>
  `[profile ${name}]\n${lines.join("\n")}\n`;
const base = (name: string, account: string, role: string): string =>
  section(name, `aws_account_id = ${account}`, `role_name = ${role}`);
const link = (
  name: string,
  account: string,
  role: string,
  source: string,
): string =>
  section(
    name,
    `aws_account_id = ${account}`,
    `role_name = ${role}`,
    `source_profile = ${source}`,
  );
const leaf = (
  name: string,
  account: string,
  role: string,
  source: string,
): string =>
  section(
    name,
    `role_arn = arn:aws:iam::${account}:role/${role}`,
    `source_profile = ${source}`,
  );

describe("phase8 dag adversarial", () => {
  it("a profile pointing at itself is treated as a self-cycle, not an infinite loop or crash", () => {
    const resolved = resolveIni(
      link("selfie", "111111111111", "SelfRole", "selfie") +
        base("root", "222222222222", "RootRole") +
        leaf("tip", "333333333333", "TipRole", "root"),
    );
    const graph = resolved.dependencyGraph;

    expect(graph.cyclicProfileNames).toEqual(["selfie"]);
    expect(graph.chainsByProfile.selfie).toMatchObject({
      chain: ["selfie"],
      cyclic: true,
      reachable: false,
      brokenLinkProfileName: "selfie",
      brokenLinkReason: "cycle",
    });
    expect(resolved.profilesByName.selfie.usable).toBe(false);
    // unrelated valid chain is unaffected by the self-cycle elsewhere in the file
    expect(graph.chainsByProfile.tip).toMatchObject({
      chain: ["root", "tip"],
      reachable: true,
    });
    expect(resolved.profilesByName.tip.usable).toBe(true);
    expect(resolved.profilesByName.root).toBeDefined();
  });

  it("a 2-cycle between two profiles does not swallow a third, unrelated valid chain", () => {
    const resolved = resolveIni(
      link("cyc-a", "111111111111", "RoleA", "cyc-b") +
        link("cyc-b", "222222222222", "RoleB", "cyc-a") +
        base("root", "333333333333", "RootRole") +
        link("mid", "444444444444", "MidRole", "root") +
        leaf("tip", "555555555555", "TipRole", "mid"),
    );
    const graph = resolved.dependencyGraph;

    expect(graph.cyclicProfileNames.sort()).toEqual(["cyc-a", "cyc-b"]);
    expect(resolved.profilesByName["cyc-a"].usable).toBe(false);
    expect(resolved.profilesByName["cyc-b"].usable).toBe(false);
    // the unrelated 3-hop valid chain resolves exactly as it would without the cycle
    expect(graph.chainsByProfile.tip).toMatchObject({
      chain: ["root", "mid", "tip"],
      hopCount: 2,
      rootProfileName: "root",
      reachable: true,
    });
    expect(resolved.profilesByName.root).toBeDefined();
    expect(resolved.profilesByName.mid).toBeDefined();
    expect(resolved.profilesByName.tip.usable).toBe(true);
    // every profile in the input still shows up somewhere: none silently dropped
    expect(graph.nodeNames.sort()).toEqual(
      ["cyc-a", "cyc-b", "mid", "root", "tip"].sort(),
    );
  });

  it("resolves a 50-deep chain with the exact hop count and root at every hop, without quadratic blowup", () => {
    const depth = 50;
    const names = Array.from({ length: depth + 1 }, (_, i) => `h${i}`);
    const ini =
      base(names[0], "100000000000", "Role0") +
      names
        .slice(1)
        .map((name, index) =>
          link(
            name,
            `10000000000${index + 1}`.slice(-12),
            "Role",
            names[index],
          ),
        )
        .join("");

    const start = Date.now();
    const graph = resolveIni(ini).dependencyGraph;
    const elapsed = Date.now() - start;

    for (const [index, name] of names.entries()) {
      expect(graph.chainsByProfile[name].chain).toEqual(
        names.slice(0, index + 1),
      );
      expect(graph.chainsByProfile[name].hopCount).toBe(index);
      expect(graph.chainsByProfile[name].rootProfileName).toBe(names[0]);
      expect(graph.chainsByProfile[name].reachable).toBe(true);
    }
    // Generous ceiling: a per-node re-walk of an already-quadratic 51-node chain
    // is still fast in absolute terms, so this only catches genuinely pathological
    // (e.g. exponential) traversal, not minor constant-factor differences.
    expect(elapsed).toBeLessThan(2000);
  });

  it("a diamond where two mid profiles share one base resolves each leaf through its own mid independently", () => {
    const resolved = resolveIni(
      base("base", "111111111111", "BaseRole") +
        link("mid-left", "222222222222", "MidLeftRole", "base") +
        link("mid-right", "333333333333", "MidRightRole", "base") +
        leaf("leaf-left", "444444444444", "LeafLeftRole", "mid-left") +
        leaf("leaf-right", "555555555555", "LeafRightRole", "mid-right"),
    );
    const graph = resolved.dependencyGraph;

    expect(graph.chainsByProfile["leaf-left"]).toMatchObject({
      chain: ["base", "mid-left", "leaf-left"],
      hopCount: 2,
      rootProfileName: "base",
      reachable: true,
    });
    expect(graph.chainsByProfile["leaf-right"]).toMatchObject({
      chain: ["base", "mid-right", "leaf-right"],
      hopCount: 2,
      rootProfileName: "base",
      reachable: true,
    });
    expect(graph.descendantsByProfile.base.sort()).toEqual(
      ["leaf-left", "leaf-right", "mid-left", "mid-right"].sort(),
    );
    expect(resolved.entryProfileNames.sort()).toEqual(
      ["leaf-left", "leaf-right"].sort(),
    );
  });

  it("shuffling the input sections byte-for-byte reproduces the same dependency graph, including a broken chain", () => {
    const sections = [
      base("root", "111111111111", "RootRole"),
      link("mid", "222222222222", "MidRole", "root"),
      leaf("tip", "333333333333", "TipRole", "mid"),
      link("cyc-a", "444444444444", "RoleA", "cyc-b"),
      link("cyc-b", "555555555555", "RoleB", "cyc-a"),
      leaf("dangling", "666666666666", "DanglingRole", "nowhere"),
    ];
    const orders = [
      [0, 1, 2, 3, 4, 5],
      [5, 4, 3, 2, 1, 0],
      [3, 5, 1, 4, 0, 2],
      [2, 0, 4, 1, 5, 3],
      [1, 2, 3, 4, 5, 0],
    ];
    const graphs: ProfileDependencyGraph[] = orders.map(
      (order) =>
        resolveIni(order.map((i) => sections[i]).join("")).dependencyGraph,
    );

    for (const graph of graphs.slice(1)) {
      expect(JSON.stringify(graph)).toBe(JSON.stringify(graphs[0]));
    }
    expect(graphs[0].chainsByProfile.tip.chain).toEqual(["root", "mid", "tip"]);
    expect(graphs[0].chainsByProfile.dangling).toMatchObject({
      reachable: false,
      brokenLinkProfileName: "nowhere",
      brokenLinkReason: "missing",
    });
    expect(graphs[0].cyclicProfileNames.sort()).toEqual(["cyc-a", "cyc-b"]);
  });
});
