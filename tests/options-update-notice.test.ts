import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createUpdateNoticeSection,
  updateNoticeCopy,
} from "../src/application/update-notice";
import { PENDING_UPDATE_KEY } from "../src/infrastructure/pending-update-repository";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

type ChangeListener = (
  changes: Record<string, { newValue?: unknown }>,
  area: string,
) => void;

const session: Record<string, unknown> = {};
let changeListeners: ChangeListener[] = [];
const runtime = {
  getManifest: () => ({ version: "0.4.3" }),
  requestUpdateCheck: vi.fn(),
  reload: vi.fn(),
};

const copy = updateNoticeCopy("en");

const buttonOf = (element: FakeElement): FakeElement =>
  element.children.find((child) => child.tagName === "button") as FakeElement;
const statusOf = (element: FakeElement): FakeElement =>
  element.children.find(
    (child) => child.attributes.get("role") === "status",
  ) as FakeElement;

const mount = async (): Promise<FakeElement> => {
  const section = createUpdateNoticeSection({
    document: globalThis.document,
    locale: () => "en",
  });
  await section.load();
  return section.element as unknown as FakeElement;
};

const sendPendingUpdate = (version: string): void => {
  for (const listener of changeListeners)
    listener({ [PENDING_UPDATE_KEY]: { newValue: version } }, "session");
};

beforeEach(() => {
  installFakeDocument();
  for (const key of Object.keys(session)) delete session[key];
  changeListeners = [];
  runtime.requestUpdateCheck.mockReset();
  runtime.reload.mockReset();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime,
      storage: {
        session: {
          get: async (key: string) =>
            key in session ? { [key]: session[key] } : {},
        },
        onChanged: {
          addListener: (listener: ChangeListener) => {
            changeListeners.push(listener);
          },
        },
      },
    },
  });
});

afterEach(() => {
  removeFakeDocument();
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("options update notice without a pending update", () => {
  it("does not check for updates unless the button is pressed", async () => {
    await mount();

    expect(runtime.requestUpdateCheck).not.toHaveBeenCalled();
  });

  it("checks once per press and shows the throttled outcome", async () => {
    runtime.requestUpdateCheck.mockResolvedValue({ status: "throttled" });
    const element = await mount();

    buttonOf(element).dispatch("click");

    await vi.waitFor(() =>
      expect(statusOf(element).textContent).toBe(copy.throttled),
    );
    expect(runtime.requestUpdateCheck).toHaveBeenCalledTimes(1);
    expect(buttonOf(element).disabled).toBe(false);
  });

  it("shows that the check could not be made when it is rejected", async () => {
    runtime.requestUpdateCheck.mockRejectedValue(new Error("unavailable"));
    const element = await mount();

    buttonOf(element).dispatch("click");

    await vi.waitFor(() =>
      expect(statusOf(element).textContent).toBe(copy.failed),
    );
    expect(buttonOf(element).disabled).toBe(false);
  });
});

describe("options update notice with a pending update", () => {
  it("shows the update that arrives while the page is open, and reloads on Update", async () => {
    const element = await mount();

    sendPendingUpdate("0.4.4");

    expect(buttonOf(element).textContent).toBe(copy.update);
    expect(runtime.requestUpdateCheck).not.toHaveBeenCalled();

    buttonOf(element).dispatch("click");

    expect(runtime.reload).toHaveBeenCalledTimes(1);
  });

  it("hides the check result when the update arrives before the check answers", async () => {
    let answer: (result: { status: string }) => void = () => undefined;
    runtime.requestUpdateCheck.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const element = await mount();
    buttonOf(element).dispatch("click");
    sendPendingUpdate("0.4.4");

    answer({ status: "update_available" });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(statusOf(element).hidden).toBe(true);
    expect(buttonOf(element).textContent).toBe(copy.update);
    expect(buttonOf(element).disabled).toBe(false);
  });

  it("ignores a stale pending version", async () => {
    const element = await mount();

    sendPendingUpdate("0.4.3");

    expect(buttonOf(element).textContent).toBe(copy.check);
  });
});
