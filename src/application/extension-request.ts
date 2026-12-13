export interface ExtensionRequestDeps {
  sendMessage?: (
    message: unknown,
    callback: (response: unknown) => void,
  ) => void;
  lastError?: () => unknown;
  requestId?: () => string;
}

const chromeDeps = (): Required<ExtensionRequestDeps> => ({
  sendMessage: (message, callback) =>
    chrome.runtime.sendMessage(message, callback),
  lastError: () => chrome.runtime.lastError,
  requestId: () => crypto.randomUUID(),
});

export interface ExtensionRequestOptions<T> {
  message: (requestId: string) => unknown;
  validate: (response: unknown, requestId: string) => T | null;
  failure: string;
}

export const requestFromBackground = <T>(
  options: ExtensionRequestOptions<T>,
  deps: ExtensionRequestDeps = {},
): Promise<T> =>
  new Promise((resolve, reject) => {
    const { sendMessage, lastError, requestId } = { ...chromeDeps(), ...deps };
    const id = requestId();
    sendMessage(options.message(id), (response: unknown) => {
      const delivery = lastError();
      const validated = options.validate(response, id);
      if (delivery || validated === null) {
        reject(new Error(options.failure));
        return;
      }
      resolve(validated);
    });
  });
