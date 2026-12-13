export interface SessionDetailsWindowApi {
  findTab(url: string): Promise<{ windowId: number } | null>;
  focus(windowId: number): Promise<void>;
  create(options: {
    url: string;
    type: "popup";
    width: number;
    height: number;
  }): Promise<void>;
}

const WIDTH = 560;
const HEIGHT = 680;

export const createSessionDetailsOpener = (
  api: SessionDetailsWindowApi,
  url: string,
): (() => Promise<void>) => {
  let opening: Promise<void> | null = null;
  const open = async (): Promise<void> => {
    const existing = await api.findTab(url);
    if (existing) {
      await api.focus(existing.windowId);
      return;
    }
    await api.create({ url, type: "popup", width: WIDTH, height: HEIGHT });
  };
  return () => {
    opening ??= open().finally(() => {
      opening = null;
    });
    return opening;
  };
};

export const chromeSessionDetailsWindowApi: SessionDetailsWindowApi = {
  findTab: async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    return tab?.windowId === undefined ? null : { windowId: tab.windowId };
  },
  focus: async (windowId) => {
    await chrome.windows.update(windowId, { focused: true });
  },
  create: async (options) => {
    await chrome.windows.create(options);
  },
};
