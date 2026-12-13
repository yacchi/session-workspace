import {
  landingWitnessFrom,
  listedSlotOccupancy,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type ConfirmedTransitionTarget,
  type IdentitySlotKey,
  type SlotOccupancy,
} from "../src/domain/session";

// AN ANSWER FROM AWS'S OWN LIST, which is the only read that can say a slot was
// empty. There is no way to hand the domain a bare number any more: an
// occupancy is dated by the answer it was read out of, so a test that wants one
// has to say which answer that was.
export const awsAnswered = (observedAt: number): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: null,
  otherSessions: [],
  awsReportedSessionCount: null,
  canAddIdentity: null,
  multiSessionState: "unknown",
  enumerated: true,
  diagnostics: [],
});

export const listedAt = (
  observedAt: number,
  records: readonly Pick<
    AwsSessionRecord,
    "identitySlotKey" | "status" | "activationEpoch" | "incarnationAt"
  >[],
): SlotOccupancy => {
  const occupancy = listedSlotOccupancy(awsAnswered(observedAt), records);
  if (!occupancy) throw new Error("an enumerated listing read as no read");
  return occupancy;
};

// A LANDING, DESCRIBED THE ONLY WAY ONE CAN BE.
//
// There is no witness shape to write down: a test that wants a landing has to
// hand the domain the same two authoritative reads a coordinator would — one
// showing nothing live in the slot, one showing a session that began at
// `appearedAt` — and take whatever the domain derives from them. Which is the
// point: `absentBefore: true` used to be a literal anybody could type.
export const landingInto = (
  identitySlotKey: IdentitySlotKey,
  appearedAt: number,
): ConfirmedTransitionTarget => {
  const witness = landingWitnessFrom(
    listedAt(appearedAt, []),
    listedAt(appearedAt, [
      {
        identitySlotKey,
        status: "active",
        activationEpoch: 1,
        incarnationAt: appearedAt,
      },
    ]),
    identitySlotKey,
  );
  if (!witness) throw new Error("the reads did not describe a landing");
  return { kind: "landing", identitySlotKey, witness };
};
