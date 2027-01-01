import { hasExactKeys, keysOf, type KeyList } from "../domain/exact-keys";

export type SiteBridgePageRequest =
  | { type: "SITE_BRIDGE_SHARE_CHECK"; ticket: string }
  | { type: "SITE_BRIDGE_SHARE_APPROVE"; ticket: string; document: string }
  | { type: "SITE_BRIDGE_SHARE_DECLINE"; ticket: string }
  | { type: "SITE_BRIDGE_DRAFT_TAKE"; id: string };

export type SiteBridgePageReply = { ok: boolean; document?: string };

type RequestOf<T extends SiteBridgePageRequest["type"]> = Extract<
  SiteBridgePageRequest,
  { type: T }
>;

const REQUEST_KEYS: Readonly<Record<SiteBridgePageRequest["type"], KeyList>> = {
  SITE_BRIDGE_SHARE_CHECK: keysOf<RequestOf<"SITE_BRIDGE_SHARE_CHECK">>({
    type: "required",
    ticket: "required",
  }),
  SITE_BRIDGE_SHARE_APPROVE: keysOf<RequestOf<"SITE_BRIDGE_SHARE_APPROVE">>({
    type: "required",
    ticket: "required",
    document: "required",
  }),
  SITE_BRIDGE_SHARE_DECLINE: keysOf<RequestOf<"SITE_BRIDGE_SHARE_DECLINE">>({
    type: "required",
    ticket: "required",
  }),
  SITE_BRIDGE_DRAFT_TAKE: keysOf<RequestOf<"SITE_BRIDGE_DRAFT_TAKE">>({
    type: "required",
    id: "required",
  }),
};

export const validateSiteBridgePageRequest = (
  value: unknown,
): SiteBridgePageRequest | null => {
  if (value === null || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record.type !== "string" ||
    !Object.hasOwn(REQUEST_KEYS, record.type)
  )
    return null;
  return hasExactKeys(
    record,
    REQUEST_KEYS[record.type as SiteBridgePageRequest["type"]],
  ) && Object.values(record).every((field) => typeof field === "string")
    ? (record as unknown as SiteBridgePageRequest)
    : null;
};

export const sendSiteBridgePageRequest = (
  request: SiteBridgePageRequest,
): Promise<SiteBridgePageReply> =>
  new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(
        request,
        (reply: SiteBridgePageReply | undefined) => {
          resolve(
            chrome.runtime.lastError || reply?.ok !== true
              ? { ok: false }
              : reply,
          );
        },
      );
    } catch {
      resolve({ ok: false });
    }
  });
