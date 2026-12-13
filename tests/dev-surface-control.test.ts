import { describe, expect, it } from "vitest";

import { createDevSurface } from "../src/application/dev-surface";
import type { DevRecordings } from "../src/background/dev-recordings";

// SCRIPTING FROM A PAGE, because the popup needs a screen somebody is looking
// at. `chrome.action.openPopup()` wants a focused window and a locked screen
// has none — measured 2026-08-24, ten refusals in a row.
//
// What this surface may NOT do is name the scenarios. What the services
// answer is measured where they can be measured; a menu of them here would be
// a copy in a repository with no way to check it, and the copy would go stale
// silently. So it takes a script and writes it, and knows nothing else.

const fakeDocument = () => {
  const make = (tag: string) => {
    const listeners: Record<string, () => void> = {};
    const node: Record<string, unknown> = {
      tag,
      id: "",
      value: "",
      rows: 0,
      textContent: null,
      disabled: false,
      listeners,
      children: [] as unknown[],
      setAttribute() {},
      addEventListener(type: string, listener: () => void) {
        listeners[type] = listener;
      },
      append(...nodes: unknown[]) {
        (node.children as unknown[]).push(...nodes);
      },
    };
    return node;
  };
  const created: Array<Record<string, unknown>> = [];
  return {
    created,
    document: {
      createElement: (tag: string) => {
        const node = make(tag);
        created.push(node);
        return node as never;
      },
    } as unknown as Document,
  };
};

const mount = () => {
  const written: Array<DevRecordings | null> = [];
  const fake = fakeDocument();
  createDevSurface({
    document: fake.document,
    setRecordings: async (recordings) => {
      written.push(recordings);
    },
    startDirectSwitch: async () => ({ ok: true }),
  });
  const box = fake.created.find((node) => node.tag === "textarea")!;
  const apply = fake.created.find(
    (node) => node.id === "dev-surface-apply-recordings",
  )!;
  const press = async (text: string) => {
    box.value = text;
    (apply.listeners as Record<string, () => void>).click();
    // The handler writes inside a floating promise, which is what a DOM event
    // listener can do. A couple of turns is enough to let it settle.
    await Promise.resolve();
    await Promise.resolve();
  };
  const status = () =>
    fake.created.find((node) => node.id === "dev-surface-status")!
      .textContent as string;
  return { written, press, status };
};

const RECORDING = [
  {
    urlIncludes: "/v1/list",
    status: 404,
    contentType: "text/html",
    body: "<p>",
  },
];

describe("Pasting a script into the development surface", () => {
  it("writes the recordings where the worker reads them", async () => {
    const { written, press } = mount();

    await press(JSON.stringify(RECORDING));

    expect(written).toEqual([RECORDING]);
  });

  // Empty CLEARS. A surface that could only choose between pretences would
  // make every unscripted development run a browser talking to nobody.
  it("clears the script when the box is empty", async () => {
    const { written, press } = mount();

    await press("   ");

    expect(written).toEqual([null]);
  });

  it("writes nothing when the box does not hold JSON", async () => {
    const { written, press, status } = mount();

    await press("{not json");

    expect(written).toEqual([]);
    expect(status()).toContain("not JSON");
  });

  // A script is a LIST. A single recording pasted by mistake would be stored,
  // refused by the worker, and look from here as though it had been applied.
  it("writes nothing when the JSON is not a list", async () => {
    const { written, press, status } = mount();

    await press(JSON.stringify(RECORDING[0]));

    expect(written).toEqual([]);
    expect(status()).toContain("LIST");
  });
});
