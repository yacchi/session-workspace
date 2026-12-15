import {
  parseSetupPayload,
  type SetupPayloadParse,
} from "./organization-location";

export type SetupCodeParse =
  | { ok: true; payload: string }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

export const setupCodePayload = (input: string): string => {
  const text = input.trim();
  const hash = text.indexOf("#");
  return (hash === -1 ? text : text.slice(hash + 1)).trim();
};

export const parseSetupCode = (input: string): SetupCodeParse => {
  const payload = setupCodePayload(input);
  const parsed: SetupPayloadParse = parseSetupPayload(payload);
  return parsed.ok ? { ok: true, payload } : { ok: false, code: parsed.code };
};
