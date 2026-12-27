import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { popupCopy } from "../src/application/popup-localization";
import { createPopupMultiSession } from "../src/application/popup-multi-session";
import type { SessionResponse } from "../src/shared/messages";
import {
  type FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = popupCopy("en");
const answer = (multiSessionOff: boolean): SessionResponse => ({
  protocolVersion: 2,
  requestId: "r",
  ok: true,
  workspace: null,
  multiSessionOff,
});

const mount = (enable: () => Promise<SessionResponse>) => {
  let presses = 0;
  const notice = createPopupMultiSession({
    document: globalThis.document,
    locale: () => "en",
    enable: () => {
      presses += 1;
      return enable();
    },
  });
  const element = notice.element as unknown as FakeElement;
  const [label, button] = element.children;
  return { notice, element, label, button, presses: () => presses };
};

describe("the popup says multi-session is off", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  it("shows only when it is off, and asks for nothing until pressed", () => {
    const at = mount(async () => answer(false));
    expect(at.element.hidden).toBe(true);

    at.notice.show(true);

    expect(at.element.hidden).toBe(false);
    expect(at.label.textContent).toBe(copy.multiSessionOff);
    expect(at.presses()).toBe(0);
  });

  it("goes away once it is on", async () => {
    const at = mount(async () => answer(false));
    at.notice.show(true);

    at.button.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));

    expect(at.presses()).toBe(1);
    expect(at.element.hidden).toBe(true);
  });

  it.each([
    ["it is still off", async () => answer(true)],
    [
      "the worker does not answer",
      async (): Promise<SessionResponse> => {
        throw new Error("no answer");
      },
    ],
  ])("points to the AWS menu when %s", async (_, enable) => {
    const at = mount(enable);
    at.notice.show(true);

    at.button.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));

    expect(at.element.hidden).toBe(false);
    expect(at.label.textContent).toBe(copy.nativeEnableFallback);
    expect(at.button.disabled).toBe(false);
  });
});
