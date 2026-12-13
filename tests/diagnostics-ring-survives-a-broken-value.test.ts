import { describe, expect, it } from "vitest";
import { ChromeSessionProviderDiagnosticsRepository } from "../src/infrastructure/provider-diagnostics-repository";
import {
  createProviderDiagnosticEvent,
  validateProviderDiagnosticEvents,
} from "../src/domain/provider-diagnostics";

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string) {
    return key in this.value ? { [key]: this.value[key] } : {};
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.value, items);
  }
  async remove(key: string) {
    delete this.value[key];
  }
}

const broken = [{ broken: true }];

const first = createProviderDiagnosticEvent({
  at: 1_000,
  providerId: "session-switch",
  area: "switch",
  level: "info",
  code: "FIRST",
});

const second = createProviderDiagnosticEvent({
  at: 2_000,
  providerId: "session-switch",
  area: "switch",
  level: "info",
  code: "SECOND",
});

describe("diagnostics ring survives a broken stored value", () => {
  it("starts from a stored value that validation rejects", () => {
    expect(validateProviderDiagnosticEvents(broken)).toBe(false);
  });

  it("settles an append over a broken stored value and overwrites it", async () => {
    const area = new MemoryArea();
    const key = "test.ring.append";
    area.value[key] = broken;
    const repo = new ChromeSessionProviderDiagnosticsRepository(area, key);

    await repo.append(first);

    expect(area.value[key]).toEqual([first]);
  });

  it("keeps later appends working after a broken stored value", async () => {
    const area = new MemoryArea();
    const key = "test.ring.twice";
    area.value[key] = broken;
    const repo = new ChromeSessionProviderDiagnosticsRepository(area, key);

    await repo.append(first);
    await repo.append(second);

    expect(area.value[key]).toEqual([first, second]);
  });

  it("read still removes an invalid stored value", async () => {
    const area = new MemoryArea();
    const key = "test.ring.read";
    area.value[key] = broken;
    const repo = new ChromeSessionProviderDiagnosticsRepository(area, key);

    expect(await repo.read()).toEqual([]);
    expect(key in area.value).toBe(false);
  });
});
