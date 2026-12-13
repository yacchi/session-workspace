export type BrowsingRealm = "regular" | "incognito";

export type RequestOrigin =
  | { verified: true; realm: BrowsingRealm; windowId: number }
  | { verified: false };

export type WindowRealmReader = (
  windowId: number,
) => Promise<{ incognito?: unknown } | null | undefined>;

export const verifyWindowRealm = async (
  windowId: number,
  read: WindowRealmReader,
): Promise<RequestOrigin> => {
  try {
    const window = await read(windowId);
    const incognito = window?.incognito;
    return typeof incognito === "boolean"
      ? {
          verified: true,
          realm: incognito ? "incognito" : "regular",
          windowId,
        }
      : { verified: false };
  } catch {
    return { verified: false };
  }
};

export const servesRegularRealm = (
  origin: RequestOrigin,
): origin is Extract<RequestOrigin, { verified: true }> =>
  origin.verified && origin.realm === "regular";

declare const verifiedRegularWindowBrand: unique symbol;
export type VerifiedRegularWindowRef = {
  readonly windowId: number;
  readonly [verifiedRegularWindowBrand]: true;
};

export const verifiedRegularWindow = (
  origin: RequestOrigin,
): VerifiedRegularWindowRef | null =>
  servesRegularRealm(origin)
    ? ({ windowId: origin.windowId } as VerifiedRegularWindowRef)
    : null;
