import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { buildEffectiveConfiguration } from "../src/domain/effective-configuration";
import { parseIni } from "../src/domain/ini";
import { applyTagRules } from "../src/domain/tag-rules";
import type { TagRule } from "../src/domain/ui-settings";

const INI = [
  "[profile painted]",
  "aws_account_id=000000000000",
  "role_name=admin",
  "color=#112233",
  "sws_priority=5",
  "sws_tags=admin,customer-config",
  "",
  "[profile plain]",
  "aws_account_id=000000000000",
  "role_name=readonly",
  "sws_tags=customer-config,admin",
  "",
  "[profile untagged]",
  "aws_account_id=000000000000",
  "role_name=poweruser",
].join("\n");

const graphOf = (ini: string = INI) =>
  resolveConfiguration(parseIni(ini, "tolerant"));

const rule = (tag: string, extra: Partial<TagRule> = {}): TagRule => ({
  tag,
  listed: "always",
  ...extra,
});

describe("applying tag rules to the resolved profiles", () => {
  it("keeps a profile's own color and sws_priority over any rule", () => {
    const applied = applyTagRules(graphOf(), [
      rule("admin", { color: "#aaaaaa", priority: 100 }),
    ]);
    expect(applied.profilesByName.painted).toMatchObject({
      color: "#112233",
      colorTag: null,
      arwPriority: 5,
      priorityTag: null,
    });
  });

  it("takes the color and priority of the first matching rule in list order, not tag order", () => {
    const applied = applyTagRules(graphOf(), [
      rule("customer-config", { color: "#00aa00", priority: -3 }),
      rule("admin", { color: "#aa0000", priority: 9 }),
    ]);
    expect(applied.profilesByName.plain).toMatchObject({
      color: "#00aa00",
      colorTag: "customer-config",
      arwPriority: -3,
      priorityTag: "customer-config",
    });
  });

  it("decides color and priority independently, skipping a rule that lacks the value", () => {
    const applied = applyTagRules(graphOf(), [
      rule("customer-config", { priority: 7 }),
      rule("admin", { color: "#aa0000" }),
    ]);
    expect(applied.profilesByName.plain).toMatchObject({
      color: "#aa0000",
      colorTag: "admin",
      arwPriority: 7,
      priorityTag: "customer-config",
    });
  });

  it("leaves a profile with no matching tag without a value or a source tag", () => {
    const applied = applyTagRules(graphOf(), [
      rule("admin", { color: "#aa0000", priority: 1 }),
    ]);
    expect(applied.profilesByName.untagged).toMatchObject({
      color: null,
      colorTag: null,
      arwPriority: null,
      priorityTag: null,
    });
  });

  it("does not change the graph it is given", () => {
    const graph = graphOf();
    const before = structuredClone(graph);
    applyTagRules(graph, [rule("admin", { color: "#aa0000", priority: 1 })]);
    expect(graph).toEqual(before);
  });

  it("recomputes from the profile's own values when applied again with other rules", () => {
    const once = applyTagRules(graphOf(), [
      rule("admin", { color: "#aa0000", priority: 1 }),
    ]);
    const again = applyTagRules(once, [rule("customer-config")]);
    expect(again.profilesByName.plain).toMatchObject({
      color: null,
      colorTag: null,
      arwPriority: null,
      priorityTag: null,
    });
    expect(applyTagRules(once, [])).toEqual(graphOf());
    const graph = graphOf();
    expect(applyTagRules(graph, [])).toBe(graph);
  });
});

class MemoryRepository implements ConfigurationRepository {
  writes = 0;
  private value: ActiveConfiguration | null = null;
  async read(): Promise<ActiveConfiguration | null> {
    return this.value && structuredClone(this.value);
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.writes += 1;
    this.value = structuredClone(value);
  }
}

describe("the configuration service with tag rules", () => {
  it("returns the colors of the current rules from an activation and from every read, without writing again", async () => {
    const repository = new MemoryRepository();
    let rules: readonly TagRule[] = [rule("admin", { color: "#aa0000" })];
    const service = new ConfigurationService(repository, async () => rules);

    const activated = await service.activateManual(INI);
    expect(activated.ok).toBe(true);
    expect(
      activated.ok && activated.active.graph.profilesByName.plain.color,
    ).toBe("#aa0000");

    rules = [rule("admin", { color: "#0000aa", priority: 4 })];
    const active = await service.getActive();
    expect(active?.graph.profilesByName.plain).toMatchObject({
      color: "#0000aa",
      colorTag: "admin",
      arwPriority: 4,
    });
    expect(repository.writes).toBe(1);
  });

  it("reads as if there were no rules when the reader fails", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository, async () => {
      throw new Error("unreadable");
    });
    await service.activateManual(INI);
    expect((await service.getActive())?.graph.profilesByName.plain.color).toBe(
      null,
    );
  });
});

describe("the origin of color and priority in the effective configuration", () => {
  it("says whether each value is the profile's own, a tag's, or absent", () => {
    const view = buildEffectiveConfiguration({
      graph: applyTagRules(graphOf(), [
        rule("admin", { color: "#aa0000" }),
        rule("customer-config", { priority: 2 }),
      ]),
    });
    const byName = Object.fromEntries(
      view.profiles.map((profile) => [profile.profileName, profile]),
    );
    expect(byName.painted).toMatchObject({
      colorOrigin: { kind: "own" },
      priority: 5,
      priorityOrigin: { kind: "own" },
    });
    expect(byName.plain).toMatchObject({
      color: "#aa0000",
      colorOrigin: { kind: "tag", tag: "admin" },
      priority: 2,
      priorityOrigin: { kind: "tag", tag: "customer-config" },
    });
    expect(byName.untagged).toMatchObject({
      colorOrigin: { kind: "none" },
      priority: null,
      priorityOrigin: { kind: "none" },
    });
  });
});
