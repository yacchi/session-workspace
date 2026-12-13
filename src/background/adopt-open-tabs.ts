export interface AdoptableTabs {
  query(): Promise<ReadonlyArray<{ id?: number; url?: string }>>;
  ping(tabId: number): Promise<unknown>;
  inject(tabId: number, file: string): Promise<void>;
}

export const adoptOpenTabs = async (
  tabs: AdoptableTabs,
  isTarget: (url: string) => boolean,
  file: string,
): Promise<number[]> => {
  const adopted: number[] = [];
  for (const tab of await tabs.query()) {
    if (typeof tab.id !== "number" || typeof tab.url !== "string") continue;
    if (!isTarget(tab.url)) continue;
    try {
      await tabs.ping(tab.id);
      continue;
    } catch {
      try {
        await tabs.inject(tab.id, file);
        adopted.push(tab.id);
      } catch {
        continue;
      }
    }
  }
  return adopted;
};
