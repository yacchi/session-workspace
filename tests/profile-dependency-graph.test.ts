import { describe, expect, it } from "vitest";
import {
  hasUsableSwitchableProfile,
  resolveIni,
  type ProfileChain,
  type ProfileDependencyGraph,
} from "../src/domain/configuration";

const section = (name: string, ...lines: string[]): string =>
  `[profile ${name}]\n${lines.join("\n")}\n`;
const base = (name: string, account: string, role: string): string =>
  section(name, `aws_account_id = ${account}`, `role_name = ${role}`);
// A profile that is assumed from another one and is itself assumed from: it
// needs an account of its own to serve as the next link in the chain.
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
const chainOf = (graph: ProfileDependencyGraph, name: string): ProfileChain =>
  graph.chainsByProfile[name];

describe("profile dependency graph", () => {
  it("records the full chain, hop count, and root for every hop of a chain", () => {
    const graph = resolveIni(
      base("root", "111111111111", "RootRole") +
        link("mid", "222222222222", "MidRole", "root") +
        leaf("tip", "333333333333", "TipRole", "mid"),
    ).dependencyGraph;

    expect(graph.nodeNames).toEqual(["mid", "root", "tip"]);
    expect(graph.edges).toEqual([
      { profileName: "mid", sourceProfileName: "root" },
      { profileName: "tip", sourceProfileName: "mid" },
    ]);
    expect(chainOf(graph, "root")).toEqual({
      profileName: "root",
      chain: ["root"],
      hopCount: 0,
      rootProfileName: "root",
      reachable: true,
      brokenLinkProfileName: null,
      brokenLinkReason: null,
      cyclic: false,
    });
    expect(chainOf(graph, "mid").chain).toEqual(["root", "mid"]);
    expect(chainOf(graph, "mid").hopCount).toBe(1);
    expect(chainOf(graph, "tip").chain).toEqual(["root", "mid", "tip"]);
    expect(chainOf(graph, "tip").hopCount).toBe(2);
    expect(chainOf(graph, "tip").rootProfileName).toBe("root");
    expect(chainOf(graph, "tip").reachable).toBe(true);
    expect(graph.descendantsByProfile).toEqual({
      root: ["mid", "tip"],
      mid: ["tip"],
      tip: [],
    });
  });
  it("resolves a chain far longer than the two hops anything consumes today", () => {
    const names = ["h0", "h1", "h2", "h3", "h4", "h5"];
    const graph = resolveIni(
      base("h0", "100000000000", "Role0") +
        names
          .slice(1)
          .map((name, index) =>
            link(name, `10000000000${index + 1}`, "Role", names[index]),
          )
          .join(""),
    ).dependencyGraph;

    for (const [index, name] of names.entries()) {
      expect(chainOf(graph, name).chain).toEqual(names.slice(0, index + 1));
      expect(chainOf(graph, name).hopCount).toBe(index);
      expect(chainOf(graph, name).rootProfileName).toBe("h0");
      expect(chainOf(graph, name).reachable).toBe(true);
    }
  });
  it("names the missing hop that makes everything below it unreachable", () => {
    const resolved = resolveIni(
      link("mid", "222222222222", "MidRole", "absent") +
        leaf("tip", "333333333333", "TipRole", "mid"),
    );
    const graph = resolved.dependencyGraph;

    expect(chainOf(graph, "mid")).toMatchObject({
      chain: ["mid"],
      reachable: false,
      brokenLinkProfileName: "absent",
      brokenLinkReason: "missing",
    });
    expect(chainOf(graph, "tip")).toMatchObject({
      chain: ["mid", "tip"],
      hopCount: 1,
      reachable: false,
      brokenLinkProfileName: "absent",
      brokenLinkReason: "missing",
    });
    expect(
      resolved.diagnostics.some(
        (d) => d.code === "PROFILE_REFERENCE_MISSING" && d.profile === "mid",
      ),
    ).toBe(true);
    expect(resolved.profilesByName.tip.usable).toBe(false);
  });
  it("names the unusable middle hop while the hops above it stay reachable", () => {
    // The middle profile is assumed from the root but carries no account of its
    // own, so it cannot serve as the credential source for the profile below.
    const resolved = resolveIni(
      base("root", "111111111111", "RootRole") +
        leaf("mid", "222222222222", "MidRole", "root") +
        leaf("tip", "333333333333", "TipRole", "mid"),
    );
    const graph = resolved.dependencyGraph;

    expect(chainOf(graph, "root").reachable).toBe(true);
    expect(chainOf(graph, "mid")).toMatchObject({
      chain: ["root", "mid"],
      reachable: true,
    });
    expect(chainOf(graph, "tip")).toMatchObject({
      chain: ["root", "mid", "tip"],
      hopCount: 2,
      rootProfileName: "root",
      reachable: false,
      brokenLinkProfileName: "mid",
      brokenLinkReason: "unusable",
    });
    expect(
      resolved.diagnostics.some(
        (d) =>
          d.code === "PROFILE_UNUSABLE" &&
          d.profile === "tip" &&
          d.key === "source_profile",
      ),
    ).toBe(true);
  });
  it("records a reference cycle, keeps the structure acyclic, and resolves the rest", () => {
    const resolved = resolveIni(
      link("loop-a", "111111111111", "RoleA", "loop-b") +
        link("loop-b", "222222222222", "RoleB", "loop-a") +
        leaf("below", "333333333333", "Below", "loop-a") +
        base("root", "444444444444", "RootRole") +
        leaf("tip", "555555555555", "TipRole", "root"),
    );
    const graph = resolved.dependencyGraph;

    expect(graph.cyclicProfileNames).toEqual(["loop-a", "loop-b"]);
    expect(graph.edges).toEqual([
      { profileName: "below", sourceProfileName: "loop-a" },
      { profileName: "tip", sourceProfileName: "root" },
    ]);
    expect(chainOf(graph, "loop-a")).toMatchObject({
      chain: ["loop-a"],
      cyclic: true,
      reachable: false,
      brokenLinkProfileName: "loop-a",
      brokenLinkReason: "cycle",
    });
    expect(chainOf(graph, "below")).toMatchObject({
      chain: ["loop-a", "below"],
      reachable: false,
      brokenLinkProfileName: "loop-a",
      brokenLinkReason: "cycle",
    });
    const cycleDiagnostics = resolved.diagnostics.filter(
      (d) => d.code === "PROFILE_REFERENCE_CYCLE",
    );
    expect(cycleDiagnostics.length).toBe(1);
    expect(["loop-a", "loop-b"]).toContain(cycleDiagnostics[0].profile);
    expect(resolved.profilesByName["loop-a"].usable).toBe(false);
    expect(resolved.profilesByName["loop-b"].usable).toBe(false);
    expect(chainOf(graph, "tip").reachable).toBe(true);
    expect(resolved.profilesByName.tip.usable).toBe(true);
    expect(hasUsableSwitchableProfile(resolved)).toBe(true);
  });
  it("resolves two profiles that share one base independently", () => {
    const resolved = resolveIni(
      base("shared", "111111111111", "SharedRole") +
        leaf("left", "222222222222", "LeftRole", "shared") +
        leaf("right", "333333333333", "RightRole", "shared"),
    );
    const graph = resolved.dependencyGraph;

    expect(graph.descendantsByProfile.shared).toEqual(["left", "right"]);
    for (const name of ["left", "right"]) {
      expect(chainOf(graph, name).chain).toEqual(["shared", name]);
      expect(chainOf(graph, name).hopCount).toBe(1);
      expect(chainOf(graph, name).reachable).toBe(true);
      expect(resolved.profilesByName[name].usable).toBe(true);
    }
    expect(resolved.entryProfileNames).toEqual(["left", "right"]);
  });
  // OFFERED, because there is something to enter. `dual` names a role to move
  // to, so entering it is a thing that can happen — and `usable` is already
  // the test for that. Subtracting "is somebody's source" on top of it was a
  // second judgement about the same question, and it hid the profile a reader
  // most often wants: an Identity Center assignment is enterable and is
  // usually the base everything else chains from (reported 2026-08-24).
  it("is offered when it is usable in its own right", () => {
    const resolved = resolveIni(
      section(
        "dual",
        "aws_account_id = 111111111111",
        "role_name = DualRole",
        "target_role_name = Elevated",
      ) + leaf("tip", "222222222222", "TipRole", "dual"),
    );

    expect(resolved.profilesByName.dual.usable).toBe(true);
    expect(resolved.entryProfileNames).toEqual(["dual", "tip"]);
    expect(hasUsableSwitchableProfile(resolved)).toBe(true);
    expect(chainOf(resolved.dependencyGraph, "dual")).toMatchObject({
      chain: ["dual"],
      hopCount: 0,
      reachable: true,
    });
    expect(resolved.dependencyGraph.descendantsByProfile.dual).toEqual(["tip"]);
  });
  it("maps the real AWS CLI SSO config onto one base with three reachable roles", () => {
    const resolved = resolveIni(
      `[sso-session team]
sso_start_url = https://example.awsapps.com/start
sso_region = ap-northeast-1

[profile default]
sso_session = team
sso_account_id = 210987654321
sso_role_name = WorkspaceUser
region = ap-northeast-1
` +
        leaf("admin", "111111111111", "AdministratorAccess", "default") +
        leaf("power", "222222222222", "PowerUserAccess", "default") +
        leaf("route53", "333333333333", "Route53FullAccess", "default"),
    );
    const graph = resolved.dependencyGraph;

    // The base is offered too: it is an Identity Center assignment, and one is
    // entered by asking for its permission set rather than by assuming a role.
    // Leaving it out was leaving out the profile this configuration is built
    // around.
    expect(resolved.entryProfileNames).toEqual([
      "default",
      "admin",
      "power",
      "route53",
    ]);
    expect(graph.descendantsByProfile.default).toEqual([
      "admin",
      "power",
      "route53",
    ]);
    for (const name of ["admin", "power", "route53"]) {
      expect(chainOf(graph, name).chain).toEqual(["default", name]);
      expect(chainOf(graph, name).reachable).toBe(true);
      expect(resolved.profilesByName[name].usable).toBe(true);
    }
    expect(graph.cyclicProfileNames).toEqual([]);
    expect(hasUsableSwitchableProfile(resolved)).toBe(true);
  });
  it("produces the same structure however the sections are ordered", () => {
    const sections = [
      base("root", "111111111111", "RootRole"),
      link("mid", "222222222222", "MidRole", "root"),
      leaf("tip", "333333333333", "TipRole", "mid"),
      leaf("other", "444444444444", "OtherRole", "root"),
      link("orphan", "555555555555", "OrphanRole", "absent"),
    ];
    const orders = [
      [0, 1, 2, 3, 4],
      [4, 3, 2, 1, 0],
      [2, 0, 4, 1, 3],
      [3, 4, 1, 0, 2],
    ];
    const structures = orders.map(
      (order) =>
        resolveIni(order.map((index) => sections[index]).join(""))
          .dependencyGraph,
    );

    for (const structure of structures.slice(1))
      expect(structure).toEqual(structures[0]);
    expect(structures[0].chainsByProfile.tip.chain).toEqual([
      "root",
      "mid",
      "tip",
    ]);
    expect(structures[0].chainsByProfile.orphan.brokenLinkReason).toBe(
      "missing",
    );
  });
});
