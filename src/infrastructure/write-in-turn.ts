const writes = new Map<string, Promise<void>>();

export const writeInTurn = (
  key: string,
  run: () => Promise<void>,
): Promise<void> => {
  const next = (writes.get(key) ?? Promise.resolve()).then(run, run);
  writes.set(key, next);
  return next;
};
