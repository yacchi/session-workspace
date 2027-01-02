import type { KeyValueArea } from "./storage-areas";

export const SITE_BRIDGE_STORAGE_KEY = "site.bridge";
export const SITE_BRIDGE_LIFETIME_MS = 5 * 60 * 1_000;
export const MAX_SHARE_REQUESTS = 8;
export const MAX_PREVIEW_DRAFTS = 4;

export interface SitePage {
  tabId: number;
  documentId: string;
}

export type ShareAnswer =
  | { status: "declined" }
  | { status: "approved"; document: string };
export type ShareState = { status: "pending" } | ShareAnswer;

interface ShareRequest extends SitePage {
  ticket: string;
  expiresAt: number;
  state: ShareState;
}

interface PreviewDraft {
  id: string;
  expiresAt: number;
  document: string;
}

interface SiteBridgeState {
  shares: ShareRequest[];
  drafts: PreviewDraft[];
}

const EMPTY: SiteBridgeState = { shares: [], drafts: [] };

const withoutExpired = (
  state: SiteBridgeState,
  now: number,
): SiteBridgeState => {
  const shares = state.shares.filter((item) => item.expiresAt > now);
  const drafts = state.drafts.filter((item) => item.expiresAt > now);
  return shares.length === state.shares.length &&
    drafts.length === state.drafts.length
    ? state
    : { shares, drafts };
};

export class SiteBridgeRepository {
  private turn: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly area: KeyValueArea,
    private readonly now: () => number = Date.now,
  ) {}

  openShare(page: SitePage): Promise<string> {
    const ticket = crypto.randomUUID();
    return this.change((state) => ({
      state: {
        ...state,
        shares: [
          ...state.shares.filter((item) => item.tabId !== page.tabId),
          {
            ticket,
            tabId: page.tabId,
            documentId: page.documentId,
            expiresAt: this.now() + SITE_BRIDGE_LIFETIME_MS,
            state: { status: "pending" } as const,
          },
        ].slice(-MAX_SHARE_REQUESTS),
      },
      result: ticket,
    }));
  }

  isSharePending(ticket: string): Promise<boolean> {
    return this.change((state) => ({
      state,
      result: state.shares.some(
        (item) => item.ticket === ticket && item.state.status === "pending",
      ),
    }));
  }

  answerShare(ticket: string, answer: ShareAnswer): Promise<boolean> {
    return this.change((state) => {
      const pending = state.shares.find(
        (item) => item.ticket === ticket && item.state.status === "pending",
      );
      if (pending === undefined) return { state, result: false };
      return {
        state: {
          ...state,
          shares: state.shares.map((item) =>
            item === pending ? { ...item, state: answer } : item,
          ),
        },
        result: true,
      };
    });
  }

  collectShare(ticket: string, page: SitePage): Promise<ShareState | null> {
    return this.change<ShareState | null>((state) => {
      const found = state.shares.find(
        (item) =>
          item.ticket === ticket &&
          item.tabId === page.tabId &&
          item.documentId === page.documentId,
      );
      if (found === undefined) return { state, result: null };
      if (found.state.status === "pending")
        return { state, result: found.state };
      return {
        state: {
          ...state,
          shares: state.shares.filter((item) => item !== found),
        },
        result: found.state,
      };
    });
  }

  storeDraft(document: string): Promise<string> {
    const id = crypto.randomUUID();
    return this.change((state) => ({
      state: {
        ...state,
        drafts: [
          ...state.drafts,
          { id, document, expiresAt: this.now() + SITE_BRIDGE_LIFETIME_MS },
        ].slice(-MAX_PREVIEW_DRAFTS),
      },
      result: id,
    }));
  }

  takeDraft(id: string): Promise<string | null> {
    return this.change<string | null>((state) => {
      const found = state.drafts.find((item) => item.id === id);
      return found === undefined
        ? { state, result: null }
        : {
            state: {
              ...state,
              drafts: state.drafts.filter((item) => item !== found),
            },
            result: found.document,
          };
    });
  }

  private change<T>(
    step: (state: SiteBridgeState) => { state: SiteBridgeState; result: T },
  ): Promise<T> {
    const run = async (): Promise<T> => {
      const stored =
        ((await this.area.get(SITE_BRIDGE_STORAGE_KEY))[
          SITE_BRIDGE_STORAGE_KEY
        ] as SiteBridgeState | undefined) ?? EMPTY;
      const { state, result } = step(withoutExpired(stored, this.now()));
      if (state !== stored)
        await this.area.set({ [SITE_BRIDGE_STORAGE_KEY]: state });
      return result;
    };
    const next = this.turn.then(run, run);
    this.turn = next.catch(() => undefined);
    return next;
  }
}
