import { hasExactKeys, keysOf } from "../domain/exact-keys";

export type ProviderActionType =
  | "CONNECT_CONFIGURATION_PROVIDER"
  | "FETCH_CONFIGURATION_PROVIDER"
  | "DISCONNECT_CONFIGURATION_PROVIDER"
  | "CANCEL_CONFIGURATION_PROVIDER";

export interface ProviderActionRequest {
  protocolVersion: 1;
  requestId: string;
  type: ProviderActionType;
  payload: { providerId: string };
}

declare const trustedProviderAction: unique symbol;
export type TrustedProviderExtensionAction = ProviderActionRequest & {
  readonly [trustedProviderAction]: true;
};

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const REQUEST_KEYS = keysOf<ProviderActionRequest>({
  protocolVersion: "required",
  requestId: "required",
  type: "required",
  payload: "required",
});
const PAYLOAD_KEYS = keysOf<ProviderActionRequest["payload"]>({
  providerId: "required",
});
const actionTypes = new Set<ProviderActionType>([
  "CONNECT_CONFIGURATION_PROVIDER",
  "FETCH_CONFIGURATION_PROVIDER",
  "DISCONNECT_CONFIGURATION_PROVIDER",
  "CANCEL_CONFIGURATION_PROVIDER",
]);

export const validateProviderActionRequest = (
  value: unknown,
): ProviderActionRequest | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, REQUEST_KEYS) ||
    value.protocolVersion !== 1 ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.type !== "string" ||
    !actionTypes.has(value.type as ProviderActionType) ||
    !plain(value.payload) ||
    !hasExactKeys(value.payload, PAYLOAD_KEYS) ||
    typeof value.payload.providerId !== "string" ||
    !/^[a-z][a-z0-9-]{0,79}$/.test(value.payload.providerId)
  )
    return null;
  return value as unknown as ProviderActionRequest;
};

export const validateProviderExtensionAction = (
  value: unknown,
  sender: chrome.runtime.MessageSender,
): TrustedProviderExtensionAction | null => {
  const request = validateProviderActionRequest(value);
  if (!request || !validateProviderExtensionSender(sender)) return null;
  return request as TrustedProviderExtensionAction;
};

export const validateProviderExtensionSender = (
  sender: chrome.runtime.MessageSender,
): boolean => {
  const extensionId = chrome.runtime.id;
  return Boolean(
    extensionId &&
      sender.id === extensionId &&
      (sender.url === `chrome-extension://${extensionId}/popup.html` ||
        sender.url === `chrome-extension://${extensionId}/options.html`),
  );
};

export interface WarmIssuingRequest {
  protocolVersion: 1;
  requestId: string;
  type: "WARM_ISSUING_TOKEN";
  payload: Record<string, never>;
}
const WARM_KEYS = keysOf<WarmIssuingRequest>({
  protocolVersion: "required",
  requestId: "required",
  type: "required",
  payload: "required",
});
export const validateWarmIssuingRequest = (
  value: unknown,
): WarmIssuingRequest | null =>
  plain(value) &&
  hasExactKeys(value, WARM_KEYS) &&
  value.protocolVersion === 1 &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  value.type === "WARM_ISSUING_TOKEN" &&
  plain(value.payload) &&
  Object.keys(value.payload).length === 0
    ? (value as unknown as WarmIssuingRequest)
    : null;
