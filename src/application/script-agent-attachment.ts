import {
  AGENT_PORT_MAX,
  AGENT_PORT_MIN,
  type AgentCredentials,
} from "./script-agent-bridge";

export const AGENT_ATTACHMENT_KEY = "assistant.bridge";

export interface AgentAttachment extends AgentCredentials {
  expiresAt: number;
}

export interface AgentAttachmentArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

const ATTACHMENT_KEYS = ["port", "secret", "proof", "expiresAt"];
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const isToken = (value: unknown): value is string =>
  typeof value === "string" && TOKEN_PATTERN.test(value);

export const parseAgentAttachment = (
  value: unknown,
  now: number,
): AgentAttachment | null => {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== ATTACHMENT_KEYS.length) return null;
  if (!ATTACHMENT_KEYS.every((key) => keys.includes(key))) return null;
  const { port, secret, proof, expiresAt } = record;
  if (
    typeof port !== "number" ||
    !Number.isInteger(port) ||
    port < AGENT_PORT_MIN ||
    port > AGENT_PORT_MAX
  )
    return null;
  if (!isToken(secret) || !isToken(proof)) return null;
  if (
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now
  )
    return null;
  return { port, secret, proof, expiresAt };
};

export const readAgentAttachment = async (
  area: AgentAttachmentArea,
  now: number,
): Promise<AgentAttachment | null> => {
  let stored: Record<string, unknown>;
  try {
    stored = await area.get(AGENT_ATTACHMENT_KEY);
  } catch {
    return null;
  }
  if (!(AGENT_ATTACHMENT_KEY in stored)) return null;
  const attachment = parseAgentAttachment(stored[AGENT_ATTACHMENT_KEY], now);
  if (attachment) return attachment;
  try {
    await area.remove(AGENT_ATTACHMENT_KEY);
  } catch {
    return null;
  }
  return null;
};

export const writeAgentAttachment = async (
  area: AgentAttachmentArea,
  attachment: AgentAttachment,
): Promise<void> => {
  try {
    await area.set({ [AGENT_ATTACHMENT_KEY]: attachment });
  } catch {
    return;
  }
};

export const clearAgentAttachment = async (
  area: AgentAttachmentArea,
): Promise<void> => {
  try {
    await area.remove(AGENT_ATTACHMENT_KEY);
  } catch {
    return;
  }
};
