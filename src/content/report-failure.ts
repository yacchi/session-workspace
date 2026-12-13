import { diagnosticErrorCategory } from "../domain/diagnostic-error-category";

const send = (where: string, error: unknown): void => {
  try {
    if (!chrome.runtime?.id) return;
    void chrome.runtime
      .sendMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "CONTENT_SCRIPT_FAILED",
        payload: { where, category: diagnosticErrorCategory(error) },
      })
      .catch(() => undefined);
  } catch {
    return;
  }
};

export const guard = <T>(where: string, work: () => T): T | undefined => {
  try {
    return work();
  } catch (error) {
    send(where, error);
    return undefined;
  }
};

export const guardAsync = async <T>(
  where: string,
  work: () => Promise<T>,
): Promise<T | undefined> => {
  try {
    return await work();
  } catch (error) {
    send(where, error);
    return undefined;
  }
};
