import type {
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";
import { readCappedBytes } from "./capped-response";

export type IdentityCenterFetchGateway = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

export interface IdentityCenterRequest {
  url: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body: string | null;
  credentials: "omit" | "include";
  maxBytes: number;
  signal?: AbortSignal;
}

export interface IdentityCenterResponseRules<T> {
  status(status: number): IdentityCenterTransportCode | "error-body" | null;
  parse(value: unknown): T | null;
  errorBody?(value: unknown): IdentityCenterTransportResult<never>;
}

type JsonBodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: IdentityCenterTransportCode };

const parseContentLength = (value: string | null): number | null => {
  if (value === null || !/^(?:0|[1-9]\d*)$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

const jsonContentType = (value: string | null): boolean => {
  if (value === null) return false;
  const [mediaType, ...parameters] = value
    .split(";")
    .map((part) => part.trim().toLowerCase());
  return (
    mediaType === "application/json" &&
    parameters.every(
      (parameter) =>
        parameter === "charset=utf-8" || parameter === 'charset="utf-8"',
    )
  );
};

const readJsonBody = async (
  response: Response,
  maxBytes: number,
): Promise<JsonBodyResult> => {
  const declaredLength = parseContentLength(
    response.headers.get("content-length"),
  );
  if (
    declaredLength !== null &&
    (declaredLength === 0 || declaredLength > maxBytes)
  )
    return { ok: false, code: "CONTENT_LENGTH_REJECTED" };
  const read = await readCappedBytes(response, maxBytes);
  if (!read.ok)
    return {
      ok: false,
      code:
        read.code === "RESPONSE_TOO_LARGE"
          ? "CONTENT_LENGTH_REJECTED"
          : "PROVIDER_UNAVAILABLE",
    };
  const bytes = read.value;
  if (
    bytes.byteLength === 0 ||
    (declaredLength !== null && bytes.byteLength !== declaredLength)
  )
    return { ok: false, code: "CONTENT_LENGTH_REJECTED" };
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, code: "UTF8_REJECTED" };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, code: "RESPONSE_INVALID" };
  }
};

const requestAndValidate = async <T>(
  fetchGateway: IdentityCenterFetchGateway,
  request: IdentityCenterRequest,
  rules: IdentityCenterResponseRules<T>,
  signal: AbortSignal,
): Promise<IdentityCenterTransportResult<T>> => {
  const response = await fetchGateway(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    credentials: request.credentials,
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal,
  });
  if (response.redirected || response.type === "opaqueredirect")
    return { ok: false, code: "REDIRECT_REJECTED" };
  const status = rules.status(response.status);
  if (status !== null && status !== "error-body")
    return { ok: false, code: status };
  const failureBody = status === "error-body" ? rules.errorBody : undefined;
  if (status === "error-body" && failureBody === undefined)
    return { ok: false, code: "STATUS_REJECTED" };
  if (!jsonContentType(response.headers.get("content-type")))
    return {
      ok: false,
      code:
        status === "error-body" ? "STATUS_REJECTED" : "CONTENT_TYPE_REJECTED",
    };
  const body = await readJsonBody(response, request.maxBytes);
  if (!body.ok) return body;
  if (failureBody !== undefined) return failureBody(body.value);
  const value = rules.parse(body.value);
  return value === null
    ? { ok: false, code: "RESPONSE_INVALID" }
    : { ok: true, value };
};

export const sendIdentityCenterRequest = async <T>(
  fetchGateway: IdentityCenterFetchGateway,
  timeoutMs: number,
  request: IdentityCenterRequest,
  rules: IdentityCenterResponseRules<T>,
): Promise<IdentityCenterTransportResult<T>> => {
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1_000 ||
    timeoutMs > 60_000
  )
    return { ok: false, code: "CLIENT_REJECTED" };
  const { signal } = request;
  if (signal?.aborted) return { ok: false, code: "PROVIDER_UNAVAILABLE" };
  const controller = new AbortController();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutResult = new Promise<IdentityCenterTransportResult<T>>(
    (resolve) => {
      timeout = setTimeout(() => {
        resolve({ ok: false, code: "TIMEOUT" });
        controller.abort();
      }, timeoutMs);
    },
  );
  let abandon = (): void => undefined;
  const abandoned = new Promise<IdentityCenterTransportResult<T>>((resolve) => {
    abandon = () => {
      resolve({ ok: false, code: "PROVIDER_UNAVAILABLE" });
      controller.abort();
    };
  });
  signal?.addEventListener("abort", abandon, { once: true });
  try {
    return await Promise.race([
      requestAndValidate(fetchGateway, request, rules, controller.signal),
      timeoutResult,
      abandoned,
    ]);
  } catch {
    return { ok: false, code: "PROVIDER_UNAVAILABLE" };
  } finally {
    if (timeout !== undefined) clearTimeout(timeout);
    signal?.removeEventListener("abort", abandon);
  }
};
