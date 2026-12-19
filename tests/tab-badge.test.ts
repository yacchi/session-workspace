import { beforeEach, describe, expect, it, vi } from "vitest";

import { readSettingsLocale } from "../src/application/settings-locale";
import type { BadgeAction } from "../src/background/dead-end-badge";
import { createTabBadges } from "../src/background/tab-badge";

vi.mock("../src/application/settings-locale", () => ({
  readSettingsLocale: vi.fn(async () => "en" as const),
}));

const PORTAL =
  "https://ssoins-example000000000.portal.us-east-1.app.aws/start/#/";
const REDIRECT =
  "https://210987654321.ap-northeast-1.console.aws.amazon.com/systems-manager?region=ap-northeast-1";
const DEAD_END = `https://signin.aws.amazon.com/oauth?account=210987654321&redirect_uri=${encodeURIComponent(REDIRECT)}`;
const PLAIN = "https://ap-northeast-1.console.aws.amazon.com/ec2/home";

const fakeAction = () => {
  const texts = new Map<number, string>();
  const titles = new Map<number, string>();
  const action = {
    getBadgeText: vi.fn(
      async ({ tabId }: { tabId: number }) => texts.get(tabId) ?? "",
    ),
    setBadgeText: vi.fn(
      async ({ tabId, text }: { tabId: number; text: string }) => {
        texts.set(tabId, text);
      },
    ),
    setBadgeBackgroundColor: vi.fn(async () => undefined),
    setTitle: vi.fn(
      async ({ tabId, title }: { tabId: number; title: string }) => {
        titles.set(tabId, title);
      },
    ),
  } satisfies BadgeAction;
  return { action, texts, titles };
};

beforeEach(() => {
  vi.mocked(readSettingsLocale).mockResolvedValue("en");
});

describe("the badge for a portal that can be added", () => {
  it("marks only that tab, and only while the portal is offered", async () => {
    const { action, texts, titles } = fakeAction();
    let offered = true;
    const badges = createTabBadges(action, async (url) =>
      url === PORTAL ? offered : false,
    );

    await badges.reflect(3, PORTAL);
    await badges.reflect(4, PLAIN);
    expect(texts.get(3)).toBe("+");
    expect(titles.get(3)).toBe("You can add this portal");
    expect(texts.get(4)).toBe("");

    offered = false;
    await badges.reflectPortalTabs([
      { id: 3, url: PORTAL },
      { id: 4, url: PLAIN },
    ]);
    expect(texts.get(3)).toBe("");
    expect(action.setBadgeText).not.toHaveBeenCalledWith({
      tabId: 4,
      text: "+",
    });
  });

  it("clears when the tab leaves the portal", async () => {
    const { action, texts } = fakeAction();
    const badges = createTabBadges(action, async (url) => url === PORTAL);
    await badges.reflect(3, PORTAL);
    await badges.clearShown(3);
    expect(texts.get(3)).toBe("");

    await badges.reflect(3, PORTAL);
    await badges.reflect(3, PLAIN);
    expect(texts.get(3)).toBe("");
  });

  it("does not let a slow answer for an earlier page overwrite a later one", async () => {
    const { action, texts } = fakeAction();
    let answer: (offered: boolean) => void = () => undefined;
    const badges = createTabBadges(action, (url) =>
      url === PORTAL
        ? new Promise<boolean>((resolve) => {
            answer = resolve;
          })
        : Promise.resolve(false),
    );
    const slow = badges.reflect(3, PORTAL);
    await badges.reflect(3, DEAD_END);
    answer(true);
    await slow;
    expect(texts.get(3)).toBe("→");
  });

  it("leaves the dead-end badge to its own tab and lets it win", async () => {
    const { action, texts } = fakeAction();
    const offersPortal = vi.fn(async () => true);
    const badges = createTabBadges(action, offersPortal);
    await badges.reflectAll([{ id: 1, url: DEAD_END }, { url: PORTAL }]);
    expect(texts.get(1)).toBe("→");
    expect(offersPortal).not.toHaveBeenCalled();

    await badges.reflectPortalTabs([{ id: 1, url: DEAD_END }]);
    expect(texts.get(1)).toBe("→");
  });
});
