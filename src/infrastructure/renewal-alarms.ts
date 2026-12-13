export interface RenewalAlarms {
  create(name: string, when: number): Promise<void>;
  clear(name: string): Promise<boolean>;
}
export class ChromeRenewalAlarms implements RenewalAlarms {
  async create(name: string, when: number): Promise<void> {
    await chrome.alarms.create(name, { when });
  }
  async clear(name: string): Promise<boolean> {
    return chrome.alarms.clear(name);
  }
}
