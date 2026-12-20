export const requestUpdateCheckOnce = (
  request: () => Promise<unknown>,
): (() => void) => {
  let requested = false;
  return () => {
    if (requested) return;
    requested = true;
    try {
      void request().catch(() => undefined);
    } catch {
      return;
    }
  };
};
