import { describe, expect, it, vi } from "vitest";

import {
  cacheTagRules,
  type TagRulesReader,
} from "../src/application/configuration-service";
import {
  watchTagRules,
  type UiSettingsChangeEvents,
} from "../src/infrastructure/ui-settings-repository";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type TagRuleSettings,
} from "../src/domain/ui-settings";

const s = (
  rules: readonly TagRule[],
  preferTagColor = false,
): TagRuleSettings => ({
  ...DEFAULT_UI_SETTINGS,
  tagRules: rules,
  preferTagColor,
});

const admin: TagRule = { tag: "admin", listed: "always", color: "#aa0000" };
const readonly: TagRule = { tag: "readonly", listed: "search" };

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const fakeEvents = () => {
  let listener:
    | Parameters<UiSettingsChangeEvents["addListener"]>[0]
    | undefined;
  const events: UiSettingsChangeEvents = {
    addListener: vi.fn((next) => {
      listener = next;
    }),
  };
  return {
    events,
    fire: (
      changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
      area: string,
    ) => listener?.(changes, area),
  };
};

describe("cacheTagRules", () => {
  it("shares one pending call between concurrent reads", async () => {
    const pending = deferred<TagRuleSettings>();
    const reader = vi.fn<TagRulesReader>(() => pending.promise);
    const { read } = cacheTagRules(reader);
    const first = read();
    const second = read();
    pending.resolve(s([admin]));
    await expect(first).resolves.toEqual(s([admin]));
    await expect(second).resolves.toEqual(s([admin]));
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("keeps a resolved empty result and does not call the reader again", async () => {
    const reader = vi.fn<TagRulesReader>(async () => s([]));
    const cache = cacheTagRules(reader);
    await cache.read();
    await expect(cache.read()).resolves.toEqual(s([]));
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("serves settings given to set without calling the reader", async () => {
    const reader = vi.fn<TagRulesReader>(async () => s([admin]));
    const cache = cacheTagRules(reader);
    cache.set(s([readonly]));
    await expect(cache.read()).resolves.toEqual(s([readonly]));
    expect(reader).not.toHaveBeenCalled();
  });

  it("does not cache a rejected read", async () => {
    const reader = vi
      .fn<TagRulesReader>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(s([admin]));
    const cache = cacheTagRules(reader);
    await expect(cache.read()).rejects.toThrow("boom");
    await expect(cache.read()).resolves.toEqual(s([admin]));
    expect(reader).toHaveBeenCalledTimes(2);
  });

  it("keeps settings set while a read was pending", async () => {
    const pending = deferred<TagRuleSettings>();
    const reader = vi.fn<TagRulesReader>(() => pending.promise);
    const cache = cacheTagRules(reader);
    const first = cache.read();
    cache.set(s([readonly]));
    pending.resolve(s([admin]));
    await expect(first).resolves.toEqual(s([admin]));
    await expect(cache.read()).resolves.toEqual(s([readonly]));
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("works when read is passed on unbound", async () => {
    const cache = cacheTagRules(async () => s([admin]));
    const { read } = cache;
    await expect(read()).resolves.toEqual(s([admin]));
  });
});

describe("watchTagRules", () => {
  it("registers exactly one listener", () => {
    const { events } = fakeEvents();
    watchTagRules(vi.fn(), events);
    expect(events.addListener).toHaveBeenCalledTimes(1);
  });

  it("ignores changes to the sync area and its chunk keys", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire({ "settings.ui": { oldValue: s([]), newValue: s([admin]) } }, "sync");
    fire(
      { "sync.item.settings.ui.0": { oldValue: s([]), newValue: s([admin]) } },
      "sync",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("ignores local changes to other keys", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire({ "configuration.active": { oldValue: {}, newValue: {} } }, "local");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not notify when a settings change leaves the tag rules equal", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire(
      {
        "settings.ui": {
          oldValue: s([admin]),
          newValue: { ...s([admin]), theme: "dark" },
        },
      },
      "local",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("notifies with the new settings when the tag rules change", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire({ "settings.ui": { oldValue: s([]), newValue: s([admin]) } }, "local");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      tagRules: [admin],
      preferTagColor: false,
    });
  });

  it("notifies once when only preferTagColor changes", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire(
      {
        "settings.ui": {
          oldValue: s([admin], false),
          newValue: s([admin], true),
        },
      },
      "local",
    );
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      tagRules: [admin],
      preferTagColor: true,
    });
  });

  it("notifies with no rules when the settings key is removed", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire({ "settings.ui": { oldValue: s([admin]) } }, "local");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      tagRules: [],
      preferTagColor: false,
    });
  });

  it("notifies with no rules when the new value is malformed", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire(
      { "settings.ui": { oldValue: s([admin]), newValue: "garbage" } },
      "local",
    );
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      tagRules: [],
      preferTagColor: false,
    });
  });

  it("drops preferTagColor when the new value is malformed", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire(
      {
        "settings.ui": {
          oldValue: { ...s([admin]), preferTagColor: true },
          newValue: "garbage",
        },
      },
      "local",
    );
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0][0]).toEqual({
      tagRules: [],
      preferTagColor: false,
    });
  });

  it("does not notify when the new value has no usable rules and there were none before", () => {
    const onChange = vi.fn();
    const { events, fire } = fakeEvents();
    watchTagRules(onChange, events);
    fire({ "settings.ui": { newValue: { tagRules: 5 } } }, "local");
    expect(onChange).not.toHaveBeenCalled();
  });
});
