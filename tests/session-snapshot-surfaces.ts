import {
  AwsSessionRegistry,
  extractIdentitySlotKey,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import {
  SESSION_SNAPSHOT_SCHEMA_VERSION,
  decodeSessionSnapshot,
  encodeSessionSnapshot,
  sessionSnapshotChecksum,
  type SessionSnapshot,
} from "../src/infrastructure/session-snapshot-codec";
import {
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  type SessionSnapshotFrame,
  type SessionSnapshotHead,
} from "../src/infrastructure/session-snapshot-plane";
import {
  absentSessionStoreSurfaces,
  type SessionStoreInspectionPort,
} from "../src/domain/session-store-report";
import type { StateReport } from "../src/domain/state-report";
import { landingInto } from "./landing-reads";

// WHAT THE STORE ITSELF SAYS THE COMMITTED REGISTRY IS, for a test holding the
// fake area rather than a repository. The legacy key stops moving at the
// cutover, so reading that instead answers what the registry held the moment
// the head was first written — which after any further commit is the wrong
// question. `null` while no head has named a surface.
export const committedRecords = (
  store: Record<string, unknown>,
): AwsSessionRecord[] | null => {
  const head = store[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead | undefined;
  if (!head) return null;
  const frame = store[SNAPSHOT_SLOT_KEYS[head.slot]] as
    | SessionSnapshotFrame
    | undefined;
  if (!frame) return null;
  const decoded = decodeSessionSnapshot(frame.snapshot);
  return decoded.readable ? decoded.records : null;
};

export const slotOf = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;

export const basisSlot = slotOf("basis-slot");
export const middleSlot = slotOf("middle-slot");
export const leafSlot = slotOf("leaf-slot");

// THE RECORDS ARE BUILT THE WAY THE EXTENSION BUILDS THEM — observed, then
// confirmed — so what the codec is asked to carry is what it will be asked to
// carry. A hand-written literal here would be a second copy of the record
// shape, and the copy is what stays right while the real one moves.
export const chainedRecords = (): AwsSessionRecord[] => {
  const registry = new AwsSessionRegistry();
  const observe = (key: IdentitySlotKey, account: string, at: number): void => {
    registry.observe({
      key,
      identity: {
        accountId: account,
        accountName: `alias-${account.slice(0, 3)}`,
        principal: `arn:aws:sts::${account}:assumed-role/ExampleRole/somebody`,
      },
      observedAt: at,
      tabId: at,
      expiresAt: at + 3_600_000,
    });
  };
  const switchInto = (
    key: IdentitySlotKey,
    from: IdentitySlotKey,
    at: number,
  ): void => {
    registry.evidence.confirmTransition(
      landingInto(key, at),
      {
        targetProfileName: `profile-${at}`,
        credentialSourceProfileName: `source-${at}`,
        credentialSourceSlotKey: from,
        credentialSourceActivationEpoch: registry.get(from)!.activationEpoch,
        transitionId: `transition-${at}`,
        confirmedAssumedAt: at,
      },
      { requestedAt: at - 1, observedAt: at },
    );
  };
  observe(basisSlot, "111111111111", 1_000);
  observe(middleSlot, "222222222222", 2_000);
  switchInto(middleSlot, basisSlot, 2_000);
  observe(leafSlot, "333333333333", 3_000);
  switchInto(leafSlot, middleSlot, 3_000);
  return registry.values();
};

/** A surface that says what its entries say, whatever they were made to say. */
export const resign = (entries: unknown[]): SessionSnapshot =>
  ({
    snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
    checksum: sessionSnapshotChecksum({
      snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
      entries,
    } as Omit<SessionSnapshot, "checksum">),
    entries,
  }) as unknown as SessionSnapshot;

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export const entriesOf = (records = chainedRecords()): unknown[] =>
  clone(encodeSessionSnapshot(records).entries) as unknown[];

/** The entry for a slot, as it sits on the wire, for a test to spoil. */
export const spoil = (
  entries: unknown[],
  slot: IdentitySlotKey,
  damage: (entry: Record<string, Record<string, unknown>>) => void,
): unknown[] =>
  entries.map((entry) => {
    const wire = entry as Record<string, Record<string, unknown>>;
    if (wire.identitySlotKey !== (slot as unknown)) return entry;
    const copy = clone(wire);
    damage(copy);
    return copy;
  });

// THE FOUR STATES A STORED SURFACE IS EVER FOUND IN. Every law below holds of
// all four, which is the only way to know a law is about the codec and not
// about the one input it was written beside.
export const surfaces = (): ReadonlyArray<{
  name: string;
  stored: unknown;
}> => [
  { name: "normal", stored: clone(encodeSessionSnapshot(chainedRecords())) },
  {
    name: "malformed",
    stored: resign([
      42,
      { identitySlotKey: slotOf("stray-slot") },
      ...spoil(entriesOf(), basisSlot, (entry) => {
        entry.core.generation = "not a number";
      }),
    ]),
  },
  {
    name: "mixed-version",
    stored: {
      ...clone(encodeSessionSnapshot(chainedRecords())),
      snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION + 1,
    },
  },
  {
    name: "partial-component",
    stored: resign(
      spoil(
        spoil(entriesOf(), middleSlot, (entry) => {
          entry.attribution.matchConfidence = "invented";
        }),
        leafSlot,
        (entry) => {
          entry.tabs.tabIds = "not a list" as unknown as Record<
            string,
            unknown
          >;
        },
      ),
    ),
  },
];

// A STORE THAT ANSWERS WITH WHATEVER IT IS HANDED, for a report test whose
// subject is something other than which surface answered. It says `legacy`,
// which is the browser before any head was written — the state those tests
// were written in, back when the report read the key itself.
export const storeHolding = (
  records: ReadonlyArray<unknown> = [],
): SessionStoreInspectionPort => ({
  inspect: async () => ({
    mode: "legacy",
    unreadable: null,
    surfaces: absentSessionStoreSurfaces(),
    records: records as ReadonlyArray<AwsSessionRecord>,
  }),
});

// The same store as a report section, for a test building a whole StateReport
// literal to hold the renderer to one line of it.
export const blankStoreSection = (): StateReport["store"] => ({
  mode: "legacy",
  unreadable: null,
  ...absentSessionStoreSurfaces(),
  migration: { kind: "not-observed" },
  cleanup: { kind: "not-observed" },
});
