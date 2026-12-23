export interface AdoptableTabs {
  query(): Promise<
    ReadonlyArray<{ id?: number; url?: string; frozen?: boolean }>
  >;
  ping(tabId: number): Promise<unknown>;
  inject(tabId: number, file: string): Promise<void>;
}

const ADOPTION_DEADLINE_MS = 5_000;

export const adoptOpenTabs = async (
  tabs: AdoptableTabs,
  isTarget: (url: string) => boolean,
  file: string,
): Promise<number[]> => {
  const adoptOne = async (tabId: number): Promise<number | null> => {
    try {
      await tabs.ping(tabId);
      return null;
    } catch {
      try {
        await tabs.inject(tabId, file);
        return tabId;
      } catch {
        return null;
      }
    }
  };
  const adopted = await Promise.all(
    (await tabs.query()).flatMap((tab) =>
      typeof tab.id === "number" &&
      typeof tab.url === "string" &&
      tab.frozen !== true &&
      isTarget(tab.url)
        ? [
            Promise.race([
              adoptOne(tab.id),
              new Promise<null>((resolve) =>
                setTimeout(() => resolve(null), ADOPTION_DEADLINE_MS),
              ),
            ]),
          ]
        : [],
    ),
  );
  return adopted.filter((tabId) => tabId !== null);
};
