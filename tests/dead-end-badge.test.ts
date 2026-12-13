import { beforeEach, describe, expect, it, vi } from "vitest";

import { readSettingsLocale } from "../src/application/settings-locale";
import {
  type BadgeAction,
  clearShownDeadEndBadge,
  reflectAllDeadEndBadges,
  reflectDeadEndBadge,
} from "../src/background/dead-end-badge";

vi.mock("../src/application/settings-locale", () => ({
  readSettingsLocale: vi.fn(async () => "en" as const),
}));

const REDIRECT =
  "https://210987654321.ap-northeast-1.console.aws.amazon.com/systems-manager?region=ap-northeast-1";
const DEAD_END = `https://signin.aws.amazon.com/oauth?account=210987654321&redirect_uri=${encodeURIComponent(REDIRECT)}`;
const SLOT_SELECTOR =
  "https://signin.aws.amazon.com/sessions/selector?login_hint=210987654321-abcd1234";
const PLAIN = "https://ap-northeast-1.console.aws.amazon.com/ec2/home";

const fakeAction = (): BadgeAction & {
  getBadgeText: ReturnType<typeof vi.fn>;
  setBadgeText: ReturnType<typeof vi.fn>;
  setBadgeBackgroundColor: ReturnType<typeof vi.fn>;
  setTitle: ReturnType<typeof vi.fn>;
} => ({
  getBadgeText: vi.fn(async () => ""),
  setBadgeText: vi.fn(async () => undefined),
  setBadgeBackgroundColor: vi.fn(async () => undefined),
  setTitle: vi.fn(async () => undefined),
});

beforeEach(() => {
  vi.mocked(readSettingsLocale).mockResolvedValue("en");
});

describe("reflectDeadEndBadge", () => {
  it("colours and marks a dead end for that tab", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, DEAD_END);
    expect(action.setBadgeBackgroundColor).toHaveBeenCalledWith(
      expect.objectContaining({ tabId: 7 }),
    );
    expect(action.setBadgeText).toHaveBeenCalledWith({
      tabId: 7,
      text: "→",
    });
  });

  it("titles a dead end in English when the locale is en", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, DEAD_END);
    expect(action.setTitle).toHaveBeenCalledWith({
      tabId: 7,
      title: "Choose a role to open this link",
    });
  });

  it("titles a dead end in Japanese when the locale is ja", async () => {
    vi.mocked(readSettingsLocale).mockResolvedValue("ja");
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, DEAD_END);
    expect(action.setTitle).toHaveBeenCalledWith({
      tabId: 7,
      title: "このリンクを開くロールを選べます",
    });
  });

  it("clears the badge for a tab that is not a dead end", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, PLAIN);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 7, text: "" });
    expect(action.setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it("resets the title when the tab leaves the dead end", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, PLAIN);
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 7, title: "" });
  });

  it("clears the badge when the tab has no url", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, undefined);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 7, text: "" });
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 7, title: "" });
  });

  it("clears the badge and title for a slot-hint selector", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 7, SLOT_SELECTOR);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 7, text: "" });
    expect(action.setBadgeBackgroundColor).not.toHaveBeenCalled();
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 7, title: "" });
  });

  it("always addresses the badge and title to the given tab", async () => {
    const action = fakeAction();
    await reflectDeadEndBadge(action, 42, DEAD_END);
    await reflectDeadEndBadge(action, 42, PLAIN);
    for (const [details] of action.setBadgeText.mock.calls) {
      expect(details).toHaveProperty("tabId", 42);
    }
    for (const [details] of action.setBadgeBackgroundColor.mock.calls) {
      expect(details).toHaveProperty("tabId", 42);
    }
    for (const [details] of action.setTitle.mock.calls) {
      expect(details).toHaveProperty("tabId", 42);
    }
  });

  it("swallows a rejection from the action API", async () => {
    const reject = async (): Promise<void> => {
      throw new Error("No tab with id: 7.");
    };
    const action: BadgeAction = {
      getBadgeText: vi.fn(async (): Promise<string> => {
        throw new Error("No tab with id: 7.");
      }),
      setBadgeText: vi.fn(reject),
      setBadgeBackgroundColor: vi.fn(reject),
      setTitle: vi.fn(reject),
    };
    await expect(reflectDeadEndBadge(action, 7, DEAD_END)).resolves.toBe(
      undefined,
    );
    await expect(reflectDeadEndBadge(action, 7, PLAIN)).resolves.toBe(
      undefined,
    );
  });
});

describe("clearShownDeadEndBadge", () => {
  it("clears a shown badge and its title", async () => {
    const action = fakeAction();
    action.getBadgeText.mockResolvedValue("→");
    await clearShownDeadEndBadge(action, 7);
    expect(action.getBadgeText).toHaveBeenCalledTimes(1);
    expect(action.getBadgeText).toHaveBeenCalledWith({ tabId: 7 });
    expect(action.setBadgeText).toHaveBeenCalledTimes(1);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 7, text: "" });
    expect(action.setTitle).toHaveBeenCalledTimes(1);
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 7, title: "" });
    expect(action.setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it("makes no set call when there is no badge to clear", async () => {
    const action = fakeAction();
    action.getBadgeText.mockResolvedValue("");
    await clearShownDeadEndBadge(action, 7);
    expect(action.setBadgeText).not.toHaveBeenCalled();
    expect(action.setTitle).not.toHaveBeenCalled();
    expect(action.setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it("resolves without throwing when reading the badge fails", async () => {
    const action = fakeAction();
    action.getBadgeText.mockRejectedValue(new Error("No tab with id: 7."));
    await expect(clearShownDeadEndBadge(action, 7)).resolves.toBe(undefined);
    expect(action.setBadgeText).not.toHaveBeenCalled();
    expect(action.setTitle).not.toHaveBeenCalled();
    expect(action.setBadgeBackgroundColor).not.toHaveBeenCalled();
  });

  it("resolves without throwing when clearing the badge fails", async () => {
    const action = fakeAction();
    action.getBadgeText.mockResolvedValue("→");
    action.setBadgeText.mockRejectedValue(new Error("No tab with id: 7."));
    await expect(clearShownDeadEndBadge(action, 7)).resolves.toBe(undefined);
  });

  it("does not read the settings locale", async () => {
    vi.mocked(readSettingsLocale).mockClear();
    const action = fakeAction();
    action.getBadgeText.mockResolvedValue("→");
    await clearShownDeadEndBadge(action, 7);
    expect(readSettingsLocale).not.toHaveBeenCalled();
  });

  it("addresses the given tab for every call", async () => {
    const action = fakeAction();
    action.getBadgeText.mockResolvedValue("→");
    await clearShownDeadEndBadge(action, 42);
    expect(action.getBadgeText).toHaveBeenCalledWith({ tabId: 42 });
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: "" });
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 42, title: "" });
  });
});

describe("reflectAllDeadEndBadges", () => {
  it("applies the badge to every tab that has an id", async () => {
    const action = fakeAction();
    await reflectAllDeadEndBadges(action, [
      { id: 1, url: DEAD_END },
      { id: 2, url: PLAIN },
    ]);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 1, text: "→" });
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 2, text: "" });
    expect(action.setTitle).toHaveBeenCalledWith({
      tabId: 1,
      title: "Choose a role to open this link",
    });
    expect(action.setTitle).toHaveBeenCalledWith({ tabId: 2, title: "" });
  });

  it("skips tabs without a numeric id without throwing", async () => {
    const action = fakeAction();
    await expect(
      reflectAllDeadEndBadges(action, [
        { url: DEAD_END },
        { id: 3, url: DEAD_END },
      ]),
    ).resolves.toBe(undefined);
    expect(action.setBadgeText).toHaveBeenCalledTimes(1);
    expect(action.setBadgeText).toHaveBeenCalledWith({ tabId: 3, text: "→" });
  });
});
