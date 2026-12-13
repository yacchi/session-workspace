import { describe, expect, it, vi } from "vitest";
import {
  AGENT_PORT_MAX,
  AGENT_PORT_MIN,
} from "../src/application/script-agent-bridge";
import {
  AGENT_ATTACHMENT_KEY,
  type AgentAttachment,
  type AgentAttachmentArea,
  clearAgentAttachment,
  readAgentAttachment,
  writeAgentAttachment,
} from "../src/application/script-agent-attachment";

const now = 1_000_000;
const secret = "a".repeat(43);
const proof = "b".repeat(43);
const attachment = (): AgentAttachment => ({
  port: AGENT_PORT_MIN,
  secret,
  proof,
  expiresAt: now + 1,
});

const memoryArea = () => {
  const values = new Map<string, unknown>();
  const area: AgentAttachmentArea & { values: Map<string, unknown> } = {
    values,
    get: async (key) => (values.has(key) ? { [key]: values.get(key) } : {}),
    set: async (items) => {
      for (const [key, value] of Object.entries(items))
        values.set(key, structuredClone(value));
    },
    remove: async (key) => {
      values.delete(key);
    },
  };
  return area;
};

describe("script agent attachment", () => {
  it("round-trips a valid attachment", async () => {
    const area = memoryArea();
    await writeAgentAttachment(area, attachment());
    expect(await readAgentAttachment(area, now)).toEqual(attachment());
  });

  it("treats an attachment expiring exactly now as expired and removes it", async () => {
    const area = memoryArea();
    await writeAgentAttachment(area, { ...attachment(), expiresAt: now });
    expect(await readAgentAttachment(area, now)).toBeNull();
    expect(area.values.size).toBe(0);
  });

  it("removes an expired attachment", async () => {
    const area = memoryArea();
    await writeAgentAttachment(area, { ...attachment(), expiresAt: now - 1 });
    expect(await readAgentAttachment(area, now)).toBeNull();
    expect(area.values.size).toBe(0);
  });

  it.each([
    ["an extra delegate flag", { ...attachment(), delegate: true }],
    ["a port below the range", { ...attachment(), port: AGENT_PORT_MIN - 1 }],
    ["a port above the range", { ...attachment(), port: AGENT_PORT_MAX + 1 }],
    ["a non-integer port", { ...attachment(), port: AGENT_PORT_MIN + 0.5 }],
    ["a 42-character secret", { ...attachment(), secret: "a".repeat(42) }],
    ["a 44-character proof", { ...attachment(), proof: "b".repeat(44) }],
    [
      "a secret with a plus sign",
      { ...attachment(), secret: `+${"a".repeat(42)}` },
    ],
    ["a missing key", { port: AGENT_PORT_MIN, secret, proof }],
    ["a non-object value", "assistant"],
    ["a NaN expiry", { ...attachment(), expiresAt: Number.NaN }],
  ])("reads null and removes %s", async (_, value) => {
    const area = memoryArea();
    area.values.set(AGENT_ATTACHMENT_KEY, value);
    expect(await readAgentAttachment(area, now)).toBeNull();
    expect(area.values.size).toBe(0);
  });

  it("reads null without calling remove when nothing is stored", async () => {
    const area = memoryArea();
    const remove = vi.spyOn(area, "remove");
    expect(await readAgentAttachment(area, now)).toBeNull();
    expect(remove).not.toHaveBeenCalled();
  });

  it("reads null when get rejects", async () => {
    const area = memoryArea();
    area.get = async () => {
      throw new Error("storage unavailable");
    };
    expect(await readAgentAttachment(area, now)).toBeNull();
  });

  it("resolves when set rejects", async () => {
    const area = memoryArea();
    area.set = async () => {
      throw new Error("storage unavailable");
    };
    await expect(
      writeAgentAttachment(area, attachment()),
    ).resolves.toBeUndefined();
  });

  it("resolves when remove rejects during clear", async () => {
    const area = memoryArea();
    area.remove = async () => {
      throw new Error("storage unavailable");
    };
    await expect(clearAgentAttachment(area)).resolves.toBeUndefined();
  });

  it("reads null when removing a malformed value rejects", async () => {
    const area = memoryArea();
    area.values.set(AGENT_ATTACHMENT_KEY, { port: AGENT_PORT_MIN - 1 });
    area.remove = async () => {
      throw new Error("storage unavailable");
    };
    expect(await readAgentAttachment(area, now)).toBeNull();
  });

  it("clears a stored attachment", async () => {
    const area = memoryArea();
    await writeAgentAttachment(area, attachment());
    await clearAgentAttachment(area);
    expect(area.values.size).toBe(0);
  });
});
