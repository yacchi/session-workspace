import type { ResolvedRoleProfile } from "../domain/configuration";
import type {
  AwsSessionRecord,
  ConfirmedTransitionTarget,
  IdentitySlotKey,
  SessionInstanceRef,
  TransitionConfirmation,
  TransitionEvidenceInput,
  TransitionWitness,
} from "../domain/session";
import type { SessionRegistryRepository } from "../infrastructure/session-registry-repository";
import {
  SessionReconciler,
  type SessionWorkspaceSnapshot,
} from "./session-reconciler";
export class SessionService {
  private workspace: SessionWorkspaceSnapshot | null = null;
  private lastProfiles: ResolvedRoleProfile[] = [];
  private lastSnapshot: Parameters<SessionReconciler["reconcile"]>[1] = null;
  private loaded: Promise<void> | null = null;
  private mutationQueue: Promise<void> = Promise.resolve();
  private committedSlots = new Set<IdentitySlotKey>();
  constructor(
    private readonly reconciler = new SessionReconciler(),
    private readonly repository?: SessionRegistryRepository,
  ) {}
  load(): Promise<void> {
    if (!this.loaded)
      this.loaded = (async () => {
        if (!this.repository) return;
        const records = await this.repository.read();
        this.reconciler.registry.replace(records);
        this.committedSlots = new Set(
          records.map((record) => record.identitySlotKey),
        );
      })();
    return this.loaded;
  }
  async serialize<T>(mutation: () => T | Promise<T>): Promise<T> {
    let result!: T;
    const run = async () => {
      await this.load();
      result = await mutation();
      if (this.repository) await this.commit();
    };
    this.mutationQueue = this.mutationQueue.then(run, run);
    await this.mutationQueue;
    return result;
  }
  private async commit(): Promise<void> {
    const mine = this.reconciler.records();
    const known = this.committedSlots;
    const held = new Set(mine.map((record) => record.identitySlotKey));
    const stored = await this.repository!.commit((current) => [
      ...mine,
      ...current.filter(
        (record) =>
          !held.has(record.identitySlotKey) &&
          !known.has(record.identitySlotKey),
      ),
    ]);
    this.committedSlots = new Set(
      stored.map((record) => record.identitySlotKey),
    );
  }
  getWorkspace(): SessionWorkspaceSnapshot | null {
    return this.workspace;
  }
  records(): AwsSessionRecord[] {
    return this.reconciler.records();
  }
  confirmTransition(
    target: ConfirmedTransitionTarget,
    evidence: TransitionEvidenceInput,
    witness: TransitionWitness,
  ): TransitionConfirmation {
    return this.reconciler.registry.evidence.confirmTransition(
      target,
      evidence,
      witness,
    );
  }
  confirmInPlaceReentry(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null {
    return this.reconciler.registry.evidence.confirmInPlaceReentry(
      expected,
      expectedGeneration,
      witness,
    );
  }
  confirmDeactivate(key: IdentitySlotKey, at: number): AwsSessionRecord | null {
    return this.reconciler.registry.evidence.confirmDeactivate(key, at);
  }
  confirmReactivation(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null {
    return this.reconciler.registry.evidence.confirmReactivation(
      expected,
      expectedGeneration,
      witness,
    );
  }
  markExpired(key: IdentitySlotKey, at: number): AwsSessionRecord | null {
    return this.reconciler.registry.observation.markExpired(key, at);
  }
  lapseExpired(now: number): Promise<AwsSessionRecord[]> {
    return this.serialize(() =>
      this.reconciler.registry.observation.lapseExpired(now),
    );
  }
  visibleSlotKeys(): ReadonlySet<IdentitySlotKey> {
    const snapshot = this.lastSnapshot;
    return new Set(
      snapshot
        ? [snapshot.current, ...snapshot.otherSessions].flatMap((row) =>
            row ? [row.slotKey] : [],
          )
        : [],
    );
  }
  latestSnapshot(): Parameters<SessionReconciler["reconcile"]>[1] {
    return this.lastSnapshot;
  }
  observe(
    snapshot: Parameters<SessionReconciler["reconcile"]>[1],
    tabs: ReadonlyArray<{ id: number; url?: string }>,
    profiles: ReadonlyArray<ResolvedRoleProfile>,
    configurationRevision = 1,
    frontSlotKey: IdentitySlotKey | null = null,
  ): SessionWorkspaceSnapshot {
    return this.reconcile(
      tabs,
      snapshot,
      profiles,
      configurationRevision,
      frontSlotKey,
    );
  }
  reconcile(
    tabs: ReadonlyArray<{ id: number; url?: string }>,
    snapshot: Parameters<SessionReconciler["reconcile"]>[1],
    profiles: ReadonlyArray<ResolvedRoleProfile>,
    configurationRevision = 1,
    frontSlotKey: IdentitySlotKey | null = null,
  ): SessionWorkspaceSnapshot {
    this.lastProfiles = [...profiles];
    if (snapshot) this.lastSnapshot = snapshot;
    this.workspace = this.reconciler.reconcile(
      tabs,
      snapshot ?? this.lastSnapshot,
      profiles,
      configurationRevision,
      frontSlotKey,
    );
    return this.workspace;
  }
  refresh(
    tabs: ReadonlyArray<{ id: number; url?: string }>,
    profiles: ReadonlyArray<ResolvedRoleProfile> = this.lastProfiles,
    configurationRevision = 1,
    frontSlotKey: IdentitySlotKey | null = null,
  ): SessionWorkspaceSnapshot {
    return this.reconcile(
      tabs,
      this.lastSnapshot,
      profiles,
      configurationRevision,
      frontSlotKey,
    );
  }
}
