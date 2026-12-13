type WithoutAwait<T> = T extends PromiseLike<unknown> ? never : T;

export type SnapshotMutation<T> = (current: T) => WithoutAwait<T>;

export interface SnapshotCommitPlan<T> {
  readonly key: string;
  readonly load: () => Promise<T>;
  readonly apply: SnapshotMutation<T>;
  readonly store: (next: T) => Promise<void>;
}

export interface SnapshotCommitAuthority {
  commit<T>(plan: SnapshotCommitPlan<T>): Promise<T>;
}

export const SNAPSHOT_COMMIT_REENTERED = "SNAPSHOT_COMMIT_REENTERED";

export class SnapshotCommitReentered extends Error {
  readonly code = SNAPSHOT_COMMIT_REENTERED;
  constructor(readonly key: string) {
    super(SNAPSHOT_COMMIT_REENTERED);
    this.name = "SnapshotCommitReentered";
  }
}

export class SnapshotCommitOwner implements SnapshotCommitAuthority {
  private queue: Promise<unknown> = Promise.resolve();
  private applying = false;

  async commit<T>(plan: SnapshotCommitPlan<T>): Promise<T> {
    if (this.applying) throw new SnapshotCommitReentered(plan.key);
    const run = async (): Promise<T> => {
      const current = await plan.load();
      this.applying = true;
      let next: T;
      try {
        next = plan.apply(current) as T;
      } finally {
        this.applying = false;
      }
      await plan.store(next);
      return next;
    };
    const settled = this.queue.then(run, run);
    this.queue = settled.then(
      () => undefined,
      () => undefined,
    );
    return settled;
  }
}
