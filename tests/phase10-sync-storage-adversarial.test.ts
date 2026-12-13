import { describe, expect, it } from "vitest";

import {
  SYNC_CHUNK_PAYLOAD_BYTES,
  syncBaseKeyOf,
  syncChecksumOf,
  syncChunkKeyOf,
  syncIndexKeyOf,
  validateSyncChunkIndex,
  type SyncChunkIndex,
  type TextCodec,
} from "../src/domain/sync-storage";
import { ChunkedSyncStore } from "../src/infrastructure/chunked-sync-store";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import {
  syncCapableArea,
  type SyncBackend,
} from "../src/infrastructure/storage-areas";

// A synced area that behaves like the real one for whole-area reads, batched
// writes, and key removal, with a hook that can inject an external mutation
// between two of this store's own set() calls -- the window a real remote
// write from another machine would land in.
class MemorySyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};
  setCalls = 0;
  onAfterSet?: (call: number) => void;

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    Object.assign(this.values, structuredClone(items));
    this.onAfterSet?.(this.setCalls);
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) delete this.values[key];
  }
}

// A codec that returns its input unchanged, so a test can choose the exact
// character length of the "compressed" payload and land it precisely on a
// chunk boundary -- something gzip's variable-length output cannot promise.
class IdentityTextCodec implements TextCodec {
  async encode(text: string): Promise<string> {
    return text;
  }
  async decode(payload: string): Promise<string> {
    return payload;
  }
}

const indexOf = (backend: MemorySyncBackend, key: string): SyncChunkIndex => {
  const value = backend.values[syncIndexKeyOf(key as never)];
  if (!validateSyncChunkIndex(value)) throw new Error("index missing");
  return value;
};

describe("phase10 sync storage adversarial", () => {
  it("splits a payload landing exactly on a chunk boundary without a phantom trailing chunk", async () => {
    const backend = new MemorySyncBackend();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new IdentityTextCodec(),
    );
    // JSON.stringify(value) is what the codec actually encodes; a bare string
    // value serialises to itself plus two quote characters, so the payload is
    // built to make the serialised length land exactly on the chunk size.
    const targetPayloadLength = SYNC_CHUNK_PAYLOAD_BYTES * 2;
    const value = "x".repeat(targetPayloadLength - 2);
    expect(JSON.stringify(value).length).toBe(targetPayloadLength);

    const outcome = await store.writeItem("configuration.manualIni", value);

    expect(outcome.ok).toBe(true);
    const index = indexOf(backend, "configuration.manualIni");
    // Exactly two full chunks: no dangling empty third chunk from an
    // off-by-one in the splitting loop.
    expect(index.chunks).toBe(2);
    expect(
      backend.values[
        syncChunkKeyOf("configuration.manualIni", index.generation, 2)
      ],
    ).toBeUndefined();
    expect(await store.readItem("configuration.manualIni")).toBe(value);
  });

  it("rejects a chunk that is valid base64 but decompresses to nothing, even when its checksum was recomputed to match", async () => {
    const backend = new MemorySyncBackend();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
    );
    await store.writeItem("configuration.manualIni", "[profile a]\n");
    const index = indexOf(backend, "configuration.manualIni");
    const chunkKey = syncChunkKeyOf(
      "configuration.manualIni",
      index.generation,
      0,
    );
    const original = backend.values[chunkKey] as string;

    // Tamper with the underlying bytes so the base64 stays syntactically
    // valid but no longer decodes as gzip, then recompute the checksum over
    // the tampered payload -- an attacker or corrupted sync backend that
    // updates both consistently, worse than a single flipped character.
    const tampered = `AAAA${original.slice(4)}`;
    backend.values[chunkKey] = tampered;
    const recomputedChecksum = syncChecksumOf(tampered);
    backend.values[syncIndexKeyOf("configuration.manualIni")] = {
      ...index,
      bytes: tampered.length,
      checksum: recomputedChecksum,
    };

    // The checksum now matches, so the store must reach the decompression
    // step -- and must not throw or return garbage when gzip rejects it.
    await expect(store.readItem("configuration.manualIni")).resolves.toBeNull();
    // Self-healing still applies: the wreckage is swept, not left behind.
    expect(
      Object.keys(backend.values).filter(
        (key) => syncBaseKeyOf(key) === "configuration.manualIni",
      ),
    ).toEqual([]);
  });

  it("does not corrupt or silently drop either value when two writes to the same key race", async () => {
    const backend = new MemorySyncBackend();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
    );
    await store.writeItem("configuration.manualIni", "[profile initial]\n");

    // Neither write is awaited before the other starts: both read the same
    // starting snapshot and race to decide the next generation number.
    const [outcomeA, outcomeB] = await Promise.all([
      store.writeItem("configuration.manualIni", "[profile from-a]\n"),
      store.writeItem("configuration.manualIni", "[profile from-b]\n"),
    ]);

    expect(outcomeA.ok).toBe(true);
    expect(outcomeB.ok).toBe(true);

    // Whichever write's index ends up naming the generation, the chunks that
    // generation's key points at must be that same write's own chunks -- not
    // a mix of A's and B's bytes landing on the same chunk keys because both
    // writes picked the same generation number.
    const finalValue = await store.readItem("configuration.manualIni");
    expect(["[profile from-a]\n", "[profile from-b]\n"]).toContain(finalValue);
  });

  it("keeps the write it is finishing intact when a remote index change lands between the chunk write and the index write", async () => {
    const backend = new MemorySyncBackend();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
    );
    await store.writeItem("configuration.manualIni", "[profile before]\n");
    const priorIndex = indexOf(backend, "configuration.manualIni");

    // After this store writes its new chunks but before it writes its own
    // index, another machine's sync round-trip lands and overwrites the
    // index key with a value naming a generation this store never wrote --
    // the exact shape of a remote change arriving mid-write.
    backend.onAfterSet = (call) => {
      if (call !== 1) return;
      backend.values[syncIndexKeyOf("configuration.manualIni")] = {
        schemaVersion: 1,
        generation: 999,
        chunks: 1,
        bytes: 4,
        checksum: syncChecksumOf("evil"),
      };
    };

    const outcome = await store.writeItem(
      "configuration.manualIni",
      "[profile after]\n",
    );
    backend.onAfterSet = undefined;

    // The store's own index write happens after the injected remote write and
    // must win for its own generation, and the value it just wrote must be
    // exactly what comes back -- not the injected garbage, and not silently
    // corrupted.
    expect(outcome.ok).toBe(true);
    const finalIndex = indexOf(backend, "configuration.manualIni");
    expect(finalIndex.generation).toBe(priorIndex.generation + 1);
    expect(await store.readItem("configuration.manualIni")).toBe(
      "[profile after]\n",
    );
  });

  it("keeps a too-large script local while the manual INI keeps syncing", async () => {
    const backend = new MemorySyncBackend();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
    );
    // Deterministic, effectively incompressible text -- too large to ever fit
    // the script's item budget.
    let entropy = 0x9e3779b1;
    const incompressible = (length: number): string => {
      const alphabet =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
      let text = "";
      while (text.length < length) {
        entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0;
        text += alphabet[(entropy >>> 20) % alphabet.length];
      }
      return text;
    };

    const iniOutcome = await store.writeItem(
      "configuration.manualIni",
      "[profile syncs-fine]\n",
    );
    const scriptOutcome = await store.writeItem(
      "configuration.script",
      JSON.stringify({ schemaVersion: 1, source: incompressible(120_000) }),
    );

    expect(iniOutcome.ok).toBe(true);
    expect(scriptOutcome.ok).toBe(false);
    if (scriptOutcome.ok) throw new Error("unreachable");
    expect(scriptOutcome.state).toBe("too-large");
    // The INI's own sync is untouched by its sibling's rejection.
    expect(await store.isStored("configuration.manualIni")).toBe(true);
    expect(await store.isStored("configuration.script")).toBe(false);
    expect(await store.readItem("configuration.manualIni")).toBe(
      "[profile syncs-fine]\n",
    );
  });
});
