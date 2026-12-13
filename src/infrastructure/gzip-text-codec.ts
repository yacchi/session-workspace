import type { TextCodec } from "../domain/sync-storage";

const BINARY_WINDOW = 0x8000;

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let start = 0; start < bytes.length; start += BINARY_WINDOW)
    binary += String.fromCharCode(
      ...bytes.subarray(start, start + BINARY_WINDOW),
    );
  return btoa(binary);
};

const fromBase64 = (payload: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let position = 0; position < binary.length; position += 1)
    bytes[position] = binary.charCodeAt(position);
  return bytes;
};

const pump = async (
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> => {
  const writer = stream.writable.getWriter();
  const written = writer
    .write(bytes)
    .then(() => writer.close())
    .catch(() => undefined);
  const parts: Uint8Array[] = [];
  const reader = stream.readable.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) parts.push(value);
    }
  } finally {
    await written;
  }
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

export class GzipTextCodec implements TextCodec {
  async encode(text: string): Promise<string> {
    const compressed = await pump(
      new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>,
      new CompressionStream("gzip"),
    );
    return toBase64(compressed);
  }

  async decode(payload: string): Promise<string> {
    const expanded = await pump(
      fromBase64(payload),
      new DecompressionStream("gzip"),
    );
    return new TextDecoder().decode(expanded);
  }
}
