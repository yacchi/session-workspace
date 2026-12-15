import {
  parseSetupPayload,
  type SetupPayloadParse,
} from "./organization-location";

export type SetupCodeParse =
  | { ok: true; payload: string }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

const PREFIX = "sws1";
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const strictUtf8 = new TextDecoder("utf-8", { fatal: true });

const encodeBase58 = (bytes: Uint8Array): string => {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) {
    zeros++;
  }
  const digits: number[] = [];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] * 256;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  return (
    "1".repeat(zeros) +
    digits
      .reverse()
      .map((d) => ALPHABET[d])
      .join("")
  );
};

const decodeBase58 = (text: string): Uint8Array | null => {
  let zeros = 0;
  while (zeros < text.length && text[zeros] === "1") {
    zeros++;
  }
  const bytes: number[] = [];
  for (const ch of text.slice(zeros)) {
    const value = ALPHABET.indexOf(ch);
    if (value < 0) {
      return null;
    }
    let carry = value;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  const out = new Uint8Array(zeros + bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[out.length - 1 - i] = bytes[i];
  }
  return out;
};

export const encodeSetupCode = (payload: string): string =>
  PREFIX + encodeBase58(new TextEncoder().encode(payload));

const decodeSetupCode = (compact: string): string | null => {
  const body = compact.slice(PREFIX.length);
  if (body === "") {
    return null;
  }
  const bytes = decodeBase58(body);
  if (bytes === null) {
    return null;
  }
  try {
    return strictUtf8.decode(bytes);
  } catch {
    return null;
  }
};

const afterHash = (input: string): string => {
  const text = input.trim();
  const hash = text.indexOf("#");
  return (hash === -1 ? text : text.slice(hash + 1)).trim();
};

const resolvePayload = (input: string): string | null => {
  const part = afterHash(input);
  const compact = part.replace(/\s+/g, "");
  if (!compact.startsWith(PREFIX)) {
    return part;
  }
  return decodeSetupCode(compact);
};

export const setupCodePayload = (input: string): string =>
  resolvePayload(input) ?? afterHash(input);

export const parseSetupCode = (input: string): SetupCodeParse => {
  const payload = resolvePayload(input);
  if (payload === null) {
    return { ok: false, code: "SETUP_LINK_INVALID" };
  }
  const parsed: SetupPayloadParse = parseSetupPayload(payload);
  return parsed.ok ? { ok: true, payload } : { ok: false, code: parsed.code };
};
