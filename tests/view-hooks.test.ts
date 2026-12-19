import { describe, expect, it } from "vitest";
import {
  isListedName,
  isListedProfiles,
  isPopupViewContextWire,
  listedProfileOf,
  namesOfVisibleReturn,
  normalizeControls,
  rememberedControlStates,
  resolveControlStates,
  visibleNamesAmong,
} from "../src/domain/view-hooks";

const toggle = (overrides: Record<string, unknown> = {}) => ({
  kind: "toggle",
  id: "all",
  label: "All profiles",
  ...overrides,
});

const select = (overrides: Record<string, unknown> = {}) => ({
  kind: "select",
  id: "environment",
  label: "Environment",
  options: [
    { value: "dev", label: "Development" },
    { value: "prod", label: "Production" },
  ],
  ...overrides,
});

const listedProfile = () => ({
  name: "profile-example",
  label: "Profile example",
  accountRef: "210987654321",
  accountName: "Account example",
  roleName: "role-example",
  tags: ["team-example"],
  source: "source-example",
  priority: 2,
  region: "us-east-1",
});

const context = () => ({
  controls: { all: true, environment: "dev" },
  current: { accountId: "210987654321", profileName: "profile-example" },
  sessions: [
    {
      profileName: "profile-example",
      accountId: "210987654321",
      expiresAt: 1234,
    },
  ],
  enterable: ["profile-example"],
  tags: ["dev"],
  order: "name" as const,
  tagRules: [{ tag: "dev", listed: "always" as const }],
});

describe("normalizeControls", () => {
  it("normalizes controls and remains stable on a second pass", () => {
    const toggleInput = toggle({ label: "  Show all  ", extra: true });
    const selectInput = select({
      label: "  Environment  ",
      options: [
        { value: "dev", label: "  Development  ", extra: true },
        { value: "prod", label: "Production" },
      ],
    });
    const input = [toggleInput, selectInput];

    const result = normalizeControls(input);

    expect(result).toEqual({
      ok: true,
      controls: [
        { kind: "toggle", id: "all", label: "Show all", default: false },
        {
          kind: "select",
          id: "environment",
          label: "Environment",
          options: [
            { value: "dev", label: "Development" },
            { value: "prod", label: "Production" },
          ],
          default: "dev",
        },
      ],
    });
    expect(result.ok && result.controls[0]).not.toBe(toggleInput);
    expect(result.ok && result.controls[1]).not.toBe(selectInput);
    expect(
      result.ok && result.controls[1].kind === "select"
        ? result.controls[1].options
        : null,
    ).not.toBe(selectInput.options);
    expect(result.ok ? normalizeControls(result.controls) : null).toEqual(
      result,
    );
  });

  it("counts trimmed labels and values by their specified length rules", () => {
    expect(
      normalizeControls([toggle({ label: `  ${"😀".repeat(40)}  ` })]).ok,
    ).toBe(true);
    expect(normalizeControls([toggle({ label: "   " })])).toEqual({
      ok: false,
      detail: "controls[0].label must be 1 to 40 characters after trimming.",
    });
    expect(
      normalizeControls([
        select({
          options: [
            { value: "😀".repeat(64), label: "A" },
            { value: "b", label: "B" },
          ],
        }),
      ]).ok,
    ).toBe(true);
    expect(
      normalizeControls([
        select({
          options: [
            { value: "😀".repeat(65), label: "A" },
            { value: "b", label: "B" },
          ],
        }),
      ]),
    ).toEqual({
      ok: false,
      detail: "controls[0].options[0].value must be 1 to 64 characters.",
    });
  });

  it("rejects the first invalid control declaration", () => {
    expect(normalizeControls({})).toEqual({
      ok: false,
      detail: "controls has to return an array of controls.",
    });
    const sevenToggles = Array.from({ length: 7 }, (_, index) =>
      toggle({ id: `t${index}` }),
    );
    expect(normalizeControls(sevenToggles)).toEqual({
      ok: false,
      detail: "controls returns more than 6 controls.",
    });
    expect(normalizeControls(sevenToggles.slice(0, 6)).ok).toBe(true);
    expect(normalizeControls([toggle(), toggle({ id: "all" })])).toEqual({
      ok: false,
      detail: "controls[1].id repeats an earlier id.",
    });
    expect(normalizeControls([toggle({ default: "yes" })])).toEqual({
      ok: false,
      detail: "controls[0].default must be a boolean.",
    });
    expect(
      normalizeControls([
        select({
          default: "unknown",
        }),
      ]),
    ).toEqual({
      ok: false,
      detail: "controls[0].default must be one of the option values.",
    });
    expect(
      normalizeControls([
        select({
          options: [
            { value: "dev", label: "Development" },
            { value: "dev", label: "Production" },
          ],
        }),
      ]),
    ).toEqual({
      ok: false,
      detail: "controls[0].options[1].value repeats an earlier value.",
    });
  });
});

describe("rememberedControlStates", () => {
  it("keeps valid states in order without changing the input", () => {
    const input = { b: "x", a: false };
    const copy = { ...input };

    const result = rememberedControlStates(input);

    expect(result).toEqual(input);
    expect(Object.keys(result)).toEqual(["b", "a"]);
    expect(result).not.toBe(input);
    expect(input).toEqual(copy);
  });

  it("filters invalid state keys and values", () => {
    expect(
      rememberedControlStates({ "1a": true, "a b": true, ok: true }),
    ).toEqual({ ok: true });
    expect(rememberedControlStates({ a: 1, b: null, c: {}, d: ["x"] })).toEqual(
      {},
    );
    expect(
      rememberedControlStates({
        a: "😀".repeat(64),
        b: "😀".repeat(65),
        c: "",
      }),
    ).toEqual({ a: "😀".repeat(64) });
    expect(
      rememberedControlStates({
        ["a".repeat(32)]: true,
        ["a".repeat(33)]: true,
      }),
    ).toEqual({ ["a".repeat(32)]: true });
  });

  it("protects the result object from prototype keys", () => {
    const result = rememberedControlStates(
      JSON.parse('{"__proto__":true,"ok":true}'),
    );

    expect(result).toEqual({ ok: true });
    expect(Object.hasOwn(result, "__proto__")).toBe(false);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);

    const constructorResult = rememberedControlStates({ constructor: true });
    expect(Object.hasOwn(constructorResult, "constructor")).toBe(true);
    expect(constructorResult.constructor).toBe(true);
  });

  it("returns an empty object for unsupported stored values", () => {
    for (const value of [null, undefined, [], [true], "all", 7]) {
      expect(rememberedControlStates(value)).toEqual({});
    }
  });
});

describe("view hook data validation", () => {
  it("resolves only stored values that still fit each control", () => {
    const controls = normalizeControls([toggle(), select()]);
    if (!controls.ok) throw new Error("controls should normalize");

    expect(
      resolveControlStates(controls.controls, {
        all: true,
        environment: "unknown",
      }),
    ).toEqual({ all: true, environment: "dev" });
    expect(resolveControlStates(controls.controls, [])).toEqual({
      all: false,
      environment: "dev",
    });
    expect(resolveControlStates(controls.controls, null)).toEqual({
      all: false,
      environment: "dev",
    });
  });

  it("validates exact profile and context wire shapes", () => {
    const profile = listedProfile();
    expect(isListedProfiles([profile])).toBe(true);
    expect(isListedProfiles([{ ...profile, extra: true }])).toBe(false);
    expect(isListedProfiles([{ ...profile, tags: ["ok", 1] }])).toBe(false);
    expect(isListedProfiles([{ ...profile, priority: Number.NaN }])).toBe(
      false,
    );

    expect(isPopupViewContextWire(context())).toBe(true);
    expect(
      isPopupViewContextWire({
        ...context(),
        sessions: [{ ...context().sessions[0], extra: true }],
      }),
    ).toBe(false);
    expect(isPopupViewContextWire({ ...context(), current: undefined })).toBe(
      false,
    );
    expect(
      isPopupViewContextWire({
        ...context(),
        controls: { all: 1 },
      }),
    ).toBe(false);
  });
});

describe("profile and visible-name helpers", () => {
  it("copies profile tags when making a listed profile", () => {
    const profile = {
      profileName: "profile-example",
      accountRef: "210987654321",
      roleName: "role-example",
      displayName: "  Display example  ",
      tags: ["team-example"],
      accountName: "Account example",
      arwSource: "source-example",
      arwPriority: 2,
      region: "us-east-1",
    } as Parameters<typeof listedProfileOf>[0];

    const listed = listedProfileOf(profile);
    listed.tags.push("new-tag");

    expect(listed).toEqual({
      name: "profile-example",
      label: "Display example",
      accountRef: "210987654321",
      accountName: "Account example",
      roleName: "role-example",
      tags: ["team-example", "new-tag"],
      source: "source-example",
      priority: 2,
      region: "us-east-1",
    });
    expect(profile.tags).toEqual(["team-example"]);
  });

  it("keeps listed names within the UTF-16 length limit", () => {
    expect(isListedName("")).toBe(false);
    expect(isListedName("a".repeat(512))).toBe(true);
    expect(isListedName("a".repeat(513))).toBe(false);
    expect(isListedName("😀".repeat(256))).toBe(true);
    expect(isListedName("😀".repeat(257))).toBe(false);
    expect(isListedName(7)).toBe(false);
  });

  it("reads visible names from names or profile-shaped entries", () => {
    expect(
      namesOfVisibleReturn(["a", { name: "b", label: "ignored" }, "a"]),
    ).toEqual(["a", "b", "a"]);
    expect(namesOfVisibleReturn([""])).toBeNull();
    expect(namesOfVisibleReturn([{}])).toBeNull();
    expect(namesOfVisibleReturn([{ name: 1 }])).toBeNull();
    expect(namesOfVisibleReturn([null])).toBeNull();
    expect(namesOfVisibleReturn("a")).toBeNull();
    expect(namesOfVisibleReturn([])).toEqual([]);
  });

  it("keeps known visible names in requested order without repeats", () => {
    expect(visibleNamesAmong(["c", "a", "x", "c"], ["a", "b", "c"])).toEqual([
      "c",
      "a",
    ]);
  });
});
