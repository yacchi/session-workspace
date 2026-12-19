import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const install = (top: "self" | "other") => {
  installFakeDocument();
  const main = new FakeElement("main");
  (document as unknown as { querySelector: () => FakeElement }).querySelector =
    () => main;

  const calls: string[] = [];
  const recorder = (path: string): unknown =>
    new Proxy(() => undefined, {
      get: (_target, prop) =>
        prop === "then" ? undefined : recorder(`${path}.${String(prop)}`),
      apply: () => {
        calls.push(path);
        return new Promise(() => undefined);
      },
    });
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: recorder("chrome"),
  });

  const matchMedia = () => {
    calls.push("matchMedia");
    return {
      matches: false,
      addEventListener: () => undefined,
      addListener: () => undefined,
    };
  };
  Object.defineProperty(globalThis, "matchMedia", {
    configurable: true,
    value: matchMedia,
  });

  const win = {
    top: undefined as unknown,
    close: () => calls.push("window.close"),
    addEventListener: () => calls.push("window.addEventListener"),
    removeEventListener: () => calls.push("window.removeEventListener"),
    matchMedia,
  };
  win.top = top === "self" ? win : {};
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: win,
  });
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { hash: "#" + "a".repeat(40) },
  });

  return { calls, main };
};

describe("the setup page", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "location");
    Reflect.deleteProperty(globalThis, "matchMedia");
    removeFakeDocument();
    vi.resetModules();
  });

  it("renders nothing and calls nothing inside a frame", async () => {
    const { calls, main } = install("other");

    vi.resetModules();
    await import("../src/setup");
    await new Promise((done) => setTimeout(done, 0));

    expect(main.children.length).toBe(0);
    expect(calls).toEqual([]);
  });

  it("starts at top level", async () => {
    const { calls } = install("self");

    vi.resetModules();
    await import("../src/setup");

    expect(calls[0]).toBe("matchMedia");
  });
});
