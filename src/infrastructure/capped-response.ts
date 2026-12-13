export const AWS_RESPONSE_MAX_BYTES = 64 * 1024;

export type ResponseReadFailure = "RESPONSE_TOO_LARGE" | "RESPONSE_UNREADABLE";

export type ResponseRead<T> =
  | { ok: true; value: T }
  | { ok: false; code: ResponseReadFailure };

const UNREADABLE = { ok: false, code: "RESPONSE_UNREADABLE" } as const;
const TOO_LARGE = { ok: false, code: "RESPONSE_TOO_LARGE" } as const;

const cancelQuietly = async (
  body: ReadableStream<Uint8Array>,
): Promise<void> => {
  try {
    await body.cancel().catch(() => undefined);
  } catch {
    return;
  }
};

const releaseQuietly = (
  reader: ReadableStreamDefaultReader<Uint8Array>,
): void => {
  try {
    reader.releaseLock();
  } catch {
    return;
  }
};

const declaredLength = (response: Response): number | null => {
  const raw = response.headers?.get("content-length");
  return typeof raw === "string" && /^[0-9]+$/.test(raw) ? Number(raw) : null;
};

export const readCappedBytes = async (
  response: Response,
  maxBytes: number,
): Promise<ResponseRead<Uint8Array>> => {
  try {
    const body = response.body;
    if (!body) return { ok: true, value: new Uint8Array(0) };

    const declared = declaredLength(response);
    if (declared !== null && declared > maxBytes) {
      await cancelQuietly(body);
      return TOO_LARGE;
    }

    const reader = body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        if (!(next.value instanceof Uint8Array)) {
          await reader.cancel().catch(() => undefined);
          return UNREADABLE;
        }
        total += next.value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return TOO_LARGE;
        }
        chunks.push(next.value);
      }
    } finally {
      releaseQuietly(reader);
    }

    const output = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, value: output };
  } catch {
    return UNREADABLE;
  }
};

export const readCappedText = async (
  response: Response,
  maxBytes: number = AWS_RESPONSE_MAX_BYTES,
): Promise<ResponseRead<string>> => {
  if (!response.body) {
    try {
      return { ok: true, value: await response.text() };
    } catch {
      return UNREADABLE;
    }
  }
  const bytes = await readCappedBytes(response, maxBytes);
  if (!bytes.ok) return bytes;
  return { ok: true, value: new TextDecoder().decode(bytes.value) };
};

export const readCappedJson = async (
  response: Response,
  maxBytes: number = AWS_RESPONSE_MAX_BYTES,
): Promise<ResponseRead<unknown>> => {
  if (!response.body) {
    try {
      return { ok: true, value: await response.json() };
    } catch {
      return UNREADABLE;
    }
  }
  const text = await readCappedText(response, maxBytes);
  if (!text.ok) return text;
  if (text.value === "") return UNREADABLE;
  try {
    return { ok: true, value: JSON.parse(text.value) as unknown };
  } catch {
    return UNREADABLE;
  }
};
