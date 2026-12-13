import type { RequestOrigin } from "../src/domain/browsing-realm";

// WHERE A REQUEST CAME FROM, as the worker established it before handing the
// coordinator anything — see `verifyWindowRealm`.
//
// Named here rather than written out at each call so that a test which is not
// about the realm says which realm it is in exactly once. Every record these
// tests hold is a regular-realm session, because that is the only realm the
// worker's own `fetch` can observe.
export const fromRegularWindow: RequestOrigin = {
  verified: true,
  realm: "regular",
  windowId: 11,
};
export const fromPrivateWindow: RequestOrigin = {
  verified: true,
  realm: "incognito",
  windowId: 12,
};
// A window that was closed, or was never one — see `verifyWindowRealm`.
export const fromUnreadableWindow: RequestOrigin = { verified: false };

// THE NUMBERS THOSE ORIGINS NAME. A test that goes through the wire puts a
// NUMBER in the request — the realm is what the worker reads off the window
// itself — so the two have to agree, and they agree here.
export const REGULAR_WINDOW_ID = 11;
export const PRIVATE_WINDOW_ID = 12;
// A window that is not either of them: closed since the popup read its id, or
// never one. `chrome.windows.get` rejects for it, and an unreadable window is
// refused for the same reason the private one is — not knowing which realm
// asked is not evidence of the regular realm.
export const CLOSED_WINDOW_ID = 99;

// `chrome.windows` as exactly those two, and any other id as a window that has
// been closed: `chrome.windows.get` rejects for one, and so does this.
export const windowsStub = (): {
  get: (windowId: number) => Promise<unknown>;
} => ({
  get: async (windowId: number) => {
    if (windowId === REGULAR_WINDOW_ID)
      return { id: windowId, incognito: false };
    if (windowId === PRIVATE_WINDOW_ID)
      return { id: windowId, incognito: true };
    throw new Error(`No window with id ${String(windowId)}`);
  },
});
