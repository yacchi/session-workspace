export const KEEP_WARM_INTERVAL_MS = 20_000;

const BOOT_QUERY_SECONDS = 60;

export interface KeepWarmDeps {
  ping: () => Promise<unknown>;
  queryState: (
    detectionIntervalInSeconds: number,
  ) => Promise<chrome.idle.IdleState>;
}

export interface KeepWarm {
  observe(state: chrome.idle.IdleState): void;
}

const attempt = <T>(call: () => Promise<T>): Promise<T> =>
  new Promise<T>((resolve) => {
    resolve(call());
  });

export const startKeepWarm = (deps: KeepWarmDeps): KeepWarm => {
  let timer: ReturnType<typeof setInterval> | null = null;
  let observed = false;

  const tick = (): void => {
    void attempt(() => deps.ping()).catch(() => undefined);
  };

  const start = (): void => {
    if (timer === null) {
      timer = setInterval(tick, KEEP_WARM_INTERVAL_MS);
    }
  };

  const stop = (): void => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  void attempt(() => deps.queryState(BOOT_QUERY_SECONDS)).then(
    (state) => {
      if (!observed && state === "active") {
        start();
      }
    },
    () => undefined,
  );

  return {
    observe(state) {
      observed = true;
      if (state === "active") {
        start();
      } else {
        stop();
      }
    },
  };
};
