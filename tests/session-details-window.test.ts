import { describe, expect, it } from "vitest";

import {
  createSessionDetailsOpener,
  type SessionDetailsWindowApi,
} from "../src/application/session-details-window";

// THE SETTINGS PAGE'S "SESSION DETAILS" BUTTON, AND ONE WINDOW BEHIND IT.
//
// Two windows would hold two sets of tokens for the same sessions and two
// answers that can disagree, so a second press brings the first one forward.

const URL = "chrome-extension://test-extension/session-details.html";

const browser = () => {
  const windows: Array<{ id: number; url: string; type: string }> = [];
  const focused: number[] = [];
  const api: SessionDetailsWindowApi = {
    findTab: async (url) => {
      const found = windows.find((window) => window.url === url);
      return found ? { windowId: found.id } : null;
    },
    focus: async (windowId) => {
      focused.push(windowId);
    },
    create: async (options) => {
      // Opening takes a moment, which is when a second press can land.
      await Promise.resolve();
      windows.push({
        id: 100 + windows.length,
        url: options.url,
        type: options.type,
      });
    },
  };
  return { api, windows, focused };
};

describe("the session details window", () => {
  it("opens one popup window on the first press", async () => {
    const b = browser();
    const open = createSessionDetailsOpener(b.api, URL);

    await open();

    expect(b.windows).toEqual([{ id: 100, url: URL, type: "popup" }]);
    expect(b.focused).toEqual([]);
  });

  it("brings the open one forward on the second press", async () => {
    const b = browser();
    const open = createSessionDetailsOpener(b.api, URL);

    await open();
    await open();

    expect(b.windows).toHaveLength(1);
    expect(b.focused).toEqual([100]);
  });

  // Found by its URL rather than remembered: the settings page may have been
  // reloaded since it opened the window.
  it("finds a window a reloaded settings page opened", async () => {
    const b = browser();
    await createSessionDetailsOpener(b.api, URL)();

    await createSessionDetailsOpener(b.api, URL)();

    expect(b.windows).toHaveLength(1);
    expect(b.focused).toEqual([100]);
  });

  it("opens no second window for a press made while the first is opening", async () => {
    const b = browser();
    const open = createSessionDetailsOpener(b.api, URL);

    await Promise.all([open(), open()]);

    expect(b.windows).toHaveLength(1);
  });
});
