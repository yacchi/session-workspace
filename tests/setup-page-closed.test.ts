import { afterEach, describe, expect, it, vi } from "vitest";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

describe.runIf(!ORGANIZATION_SETTINGS_OPEN)(
  "the setup page while organization settings are closed",
  () => {
    afterEach(() => {
      Reflect.deleteProperty(globalThis, "chrome");
      Reflect.deleteProperty(globalThis, "window");
      Reflect.deleteProperty(globalThis, "location");
      removeFakeDocument();
      vi.resetModules();
    });

    it("loads without reading the theme, the locale, storage, the window or the setup code", async () => {
      installFakeDocument();
      const main = new FakeElement("main");
      (
        document as unknown as { querySelector: () => FakeElement }
      ).querySelector = () => main;

      const calls: string[] = [];
      const recorder = (path: string): unknown =>
        new Proxy(() => undefined, {
          get: (_target, prop) =>
            prop === "then" ? undefined : recorder(`${path}.${String(prop)}`),
          apply: () => {
            calls.push(path);
            return Promise.resolve({});
          },
        });
      Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: recorder("chrome"),
      });

      const win = {
        top: undefined as unknown,
        close: () => calls.push("window.close"),
        addEventListener: () => calls.push("window.addEventListener"),
        removeEventListener: () => calls.push("window.removeEventListener"),
        matchMedia: () => {
          calls.push("window.matchMedia");
          return {
            matches: false,
            addEventListener: () => undefined,
            addListener: () => undefined,
          };
        },
      };
      win.top = win;
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: win,
      });
      Object.defineProperty(globalThis, "location", {
        configurable: true,
        value: { hash: "#" + "a".repeat(40) },
      });

      vi.resetModules();
      await import("../src/setup");
      await new Promise((done) => setTimeout(done, 0));

      expect(main.children.length).toBe(0);
      expect(calls).toEqual([]);
    });
  },
);
