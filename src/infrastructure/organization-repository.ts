import {
  parseManagedLocation,
  type OrganizationLocation,
} from "../domain/organization-location";
import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  parseOrganizationRecord,
  validateOrganizationRecord,
  type OrganizationRecord,
} from "../domain/organization-record";
import { localOnlyArea, type KeyValueArea } from "./storage-areas";

export const MANAGED_ORGANIZATION_DOCUMENT_KEY = "organizationDocument";
export const MANAGED_ORGANIZATION_LOCATION_KEY = "organizationLocation";

export interface ManagedArea {
  get(keys: string[]): Promise<Record<string, unknown>>;
}

const chromeManagedArea = (): ManagedArea => ({
  get: (keys) => chrome.storage.managed.get(keys),
});

const ORGANIZATION_LOCK = "arw-organization";

export class ChromeStorageOrganizationRepository {
  constructor(
    private readonly local: KeyValueArea = localOnlyArea(),
    private readonly managed: ManagedArea = chromeManagedArea(),
  ) {}

  async read(): Promise<OrganizationRecord> {
    try {
      const raw = (await this.local.get(ORGANIZATION_STORAGE_KEY))[
        ORGANIZATION_STORAGE_KEY
      ];
      return parseOrganizationRecord(raw);
    } catch {
      return EMPTY_ORGANIZATION_RECORD;
    }
  }

  async write(record: OrganizationRecord): Promise<void> {
    if (!validateOrganizationRecord(record))
      throw new Error("ORGANIZATION_RECORD_INVALID");
    await this.local.set({
      [ORGANIZATION_STORAGE_KEY]: structuredClone(record),
    });
  }

  async update(
    change: (record: OrganizationRecord) => OrganizationRecord,
  ): Promise<OrganizationRecord> {
    return await navigator.locks.request(ORGANIZATION_LOCK, async () => {
      const next = change(await this.read());
      await this.write(next);
      return next;
    });
  }

  async readManagedDocument(): Promise<string | null> {
    try {
      const value = (
        await this.managed.get([MANAGED_ORGANIZATION_DOCUMENT_KEY])
      )[MANAGED_ORGANIZATION_DOCUMENT_KEY];
      return typeof value === "string" && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }

  async readManagedLocation(): Promise<OrganizationLocation | null> {
    try {
      const value = (
        await this.managed.get([MANAGED_ORGANIZATION_LOCATION_KEY])
      )[MANAGED_ORGANIZATION_LOCATION_KEY];
      return parseManagedLocation(value);
    } catch {
      return null;
    }
  }
}

type OrganizationChangeListener = (
  changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
  areaName: string,
) => void;

export interface OrganizationChangeEvents {
  addListener(listener: OrganizationChangeListener): void;
  removeListener(listener: OrganizationChangeListener): void;
}

export const watchOrganizationRecord = (
  onChange: (record: OrganizationRecord) => void,
  events: OrganizationChangeEvents = chrome.storage.onChanged,
): (() => void) => {
  const listener: OrganizationChangeListener = (changes, areaName) => {
    if (areaName !== "local") return;
    if (!Object.hasOwn(changes, ORGANIZATION_STORAGE_KEY)) return;
    onChange(
      parseOrganizationRecord(changes[ORGANIZATION_STORAGE_KEY].newValue),
    );
  };
  events.addListener(listener);
  return () => events.removeListener(listener);
};

export const watchManagedOrganization = (
  onChange: () => void,
  events: OrganizationChangeEvents = chrome.storage.onChanged,
): void => {
  events.addListener((changes, areaName) => {
    if (areaName !== "managed") return;
    if (
      !Object.hasOwn(changes, MANAGED_ORGANIZATION_DOCUMENT_KEY) &&
      !Object.hasOwn(changes, MANAGED_ORGANIZATION_LOCATION_KEY)
    )
      return;
    onChange();
  });
};
