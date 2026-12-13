import { hasExactKeys, keysOf } from "../domain/exact-keys";
import type { ExtensionVersion } from "../domain/extension-version";
import type { AwsSessionRecord } from "../domain/session";
import {
  decodeSessionSnapshot,
  encodeSessionSnapshot,
  isCanonicalJson,
  snapshotChecksum,
  type SessionSnapshot,
} from "./session-snapshot-codec";
import type { LocalOnlyArea } from "./storage-areas";

export const SNAPSHOT_HEAD_KEY = "sessions.snapshot.head";
export const SNAPSHOT_SLOT_KEYS = {
  a: "sessions.snapshot.a",
  b: "sessions.snapshot.b",
} as const;
export type SnapshotSlot = keyof typeof SNAPSHOT_SLOT_KEYS;
export const SNAPSHOT_FORMAT_VERSION = 1;

const otherSlot = (slot: SnapshotSlot): SnapshotSlot =>
  slot === "a" ? "b" : "a";

declare const commitNonceBrand: unique symbol;
export type CommitNonce = string & { readonly [commitNonceBrand]: true };

export const COMMIT_NONCE_EMPTY = "COMMIT_NONCE_EMPTY";

export const commitNonceOf = (value: string): CommitNonce => {
  if (value.length === 0) throw new Error(COMMIT_NONCE_EMPTY);
  return value as CommitNonce;
};

export interface SessionSnapshotHead {
  formatVersion: typeof SNAPSHOT_FORMAT_VERSION;
  slot: SnapshotSlot;
  generation: number;
  commitNonce: string;
  checksum: string;
  migratedAtVersion: string | null;
}

export interface SessionSnapshotFrame {
  formatVersion: typeof SNAPSHOT_FORMAT_VERSION;
  generation: number;
  commitNonce: string;
  snapshot: SessionSnapshot;
}

const HEAD_KEYS = keysOf<SessionSnapshotHead>({
  formatVersion: "required",
  slot: "required",
  generation: "required",
  commitNonce: "required",
  checksum: "required",
  migratedAtVersion: "required",
});
const FRAME_KEYS = keysOf<SessionSnapshotFrame>({
  formatVersion: "required",
  generation: "required",
  commitNonce: "required",
  snapshot: "required",
});

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const isGeneration = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

export const isFutureSnapshotFormat = (value: unknown): boolean =>
  plain(value) &&
  typeof value.formatVersion === "number" &&
  value.formatVersion > SNAPSHOT_FORMAT_VERSION;

export const readSnapshotHead = (value: unknown): SessionSnapshotHead | null =>
  plain(value) &&
  hasExactKeys(value, HEAD_KEYS) &&
  value.formatVersion === SNAPSHOT_FORMAT_VERSION &&
  (value.slot === "a" || value.slot === "b") &&
  isGeneration(value.generation) &&
  typeof value.commitNonce === "string" &&
  value.commitNonce.length > 0 &&
  typeof value.checksum === "string" &&
  (value.migratedAtVersion === null ||
    typeof value.migratedAtVersion === "string")
    ? (value as unknown as SessionSnapshotHead)
    : null;

export const readSnapshotFrame = (
  value: unknown,
): SessionSnapshotFrame | null =>
  plain(value) &&
  hasExactKeys(value, FRAME_KEYS) &&
  value.formatVersion === SNAPSHOT_FORMAT_VERSION &&
  isGeneration(value.generation) &&
  typeof value.commitNonce === "string" &&
  value.commitNonce.length > 0 &&
  plain(value.snapshot) &&
  isCanonicalJson(value.snapshot)
    ? (value as unknown as SessionSnapshotFrame)
    : null;

export const snapshotHeadChecksum = (
  head: Omit<SessionSnapshotHead, "checksum">,
  frame: SessionSnapshotFrame,
): string => snapshotChecksum({ head, frame });

export const headNamesFrame = (
  head: SessionSnapshotHead,
  frame: SessionSnapshotFrame,
): boolean =>
  frame.commitNonce === head.commitNonce &&
  frame.generation === head.generation &&
  snapshotHeadChecksum(
    {
      formatVersion: head.formatVersion,
      slot: head.slot,
      generation: head.generation,
      commitNonce: head.commitNonce,
      migratedAtVersion: head.migratedAtVersion,
    },
    frame,
  ) === head.checksum;

export type SnapshotPlaneRead =
  | {
      kind: "records";
      records: AwsSessionRecord[];
      head: SessionSnapshotHead;
      from: SnapshotSlot;
    }
  | { kind: "absent" }
  | { kind: "future" }
  | { kind: "unreadable" };

export const SNAPSHOT_COMMIT_UNVERIFIED = "SNAPSHOT_COMMIT_UNVERIFIED";
export const SNAPSHOT_COMMIT_FENCED = "SNAPSHOT_COMMIT_FENCED";

export interface SnapshotPlaneCommit {
  readonly records: ReadonlyArray<AwsSessionRecord>;
  readonly head: SessionSnapshotHead | null;
  readonly from: SnapshotSlot | null;
  readonly fence?: () => Promise<boolean>;
}

export const isQuotaError = (error: unknown): boolean =>
  error instanceof Error && /quota/i.test(error.message);

export interface SessionSnapshotPlaneOptions {
  readonly createCommitNonce?: () => CommitNonce;
  readonly currentExtensionVersion?: () => ExtensionVersion | null;
}

const randomCommitNonce = (): CommitNonce => commitNonceOf(crypto.randomUUID());
const noExtensionVersion = (): ExtensionVersion | null => null;

export class SessionSnapshotPlane {
  private readonly createCommitNonce: () => CommitNonce;
  private readonly currentExtensionVersion: () => ExtensionVersion | null;

  constructor(
    private readonly area: LocalOnlyArea,
    options: SessionSnapshotPlaneOptions = {},
  ) {
    this.createCommitNonce = options.createCommitNonce ?? randomCommitNonce;
    this.currentExtensionVersion =
      options.currentExtensionVersion ?? noExtensionVersion;
  }

  async read(): Promise<SnapshotPlaneRead> {
    const raw = (await this.area.get(SNAPSHOT_HEAD_KEY))[SNAPSHOT_HEAD_KEY];
    if (raw === undefined) return { kind: "absent" };
    if (isFutureSnapshotFormat(raw)) return { kind: "future" };
    const head = readSnapshotHead(raw);
    if (!head) return { kind: "unreadable" };

    const active = await this.frameAt(head.slot);
    if (active.future) return { kind: "future" };
    if (active.frame && headNamesFrame(head, active.frame)) {
      const decoded = decodeSessionSnapshot(active.frame.snapshot);
      if (decoded.readable)
        return {
          kind: "records",
          records: decoded.records,
          head,
          from: head.slot,
        };
      if (decoded.reason === "unknown-version") return { kind: "future" };
    }

    const spare = await this.frameAt(otherSlot(head.slot));
    if (spare.frame && spare.frame.generation < head.generation) {
      const decoded = decodeSessionSnapshot(spare.frame.snapshot);
      if (decoded.readable)
        return {
          kind: "records",
          records: decoded.records,
          head,
          from: otherSlot(head.slot),
        };
    }
    return { kind: "unreadable" };
  }

  async commit(plan: SnapshotPlaneCommit): Promise<SessionSnapshotHead> {
    const target = plan.from === null ? "a" : otherSlot(plan.from);
    const generation =
      Math.max(
        plan.head?.generation ?? 0,
        (await this.frameAt("a")).frame?.generation ?? 0,
        (await this.frameAt("b")).frame?.generation ?? 0,
      ) + 1;
    const commitNonce = this.createCommitNonce();
    const migratedAtVersion =
      plan.head === null
        ? this.currentExtensionVersion()
        : plan.head.migratedAtVersion;
    const frame: SessionSnapshotFrame = {
      formatVersion: SNAPSHOT_FORMAT_VERSION,
      generation,
      commitNonce,
      snapshot: encodeSessionSnapshot(plan.records),
    };
    await this.area.set({ [SNAPSHOT_SLOT_KEYS[target]]: frame });

    const named = {
      formatVersion: SNAPSHOT_FORMAT_VERSION,
      slot: target,
      generation,
      commitNonce,
      migratedAtVersion,
    } as const;
    const checksum = snapshotHeadChecksum(named, frame);
    const written = await this.frameAt(target);
    if (
      !written.frame ||
      written.frame.commitNonce !== commitNonce ||
      snapshotHeadChecksum(named, written.frame) !== checksum
    )
      throw new Error(SNAPSHOT_COMMIT_UNVERIFIED);

    if (plan.fence && !(await plan.fence()))
      throw new Error(SNAPSHOT_COMMIT_FENCED);

    const head: SessionSnapshotHead = { ...named, checksum };
    try {
      await this.area.set({ [SNAPSHOT_HEAD_KEY]: head });
    } catch (error) {
      const landed = readSnapshotHead(
        (await this.area.get(SNAPSHOT_HEAD_KEY))[SNAPSHOT_HEAD_KEY],
      );
      if (landed?.commitNonce !== commitNonce) throw error;
    }
    return head;
  }

  private async frameAt(
    slot: SnapshotSlot,
  ): Promise<{ frame: SessionSnapshotFrame | null; future: boolean }> {
    const raw = (await this.area.get(SNAPSHOT_SLOT_KEYS[slot]))[
      SNAPSHOT_SLOT_KEYS[slot]
    ];
    return {
      frame: readSnapshotFrame(raw),
      future: isFutureSnapshotFormat(raw),
    };
  }
}
