import {
  readSessionList,
  SESSIONS_LIST_HEADERS,
  SESSIONS_LIST_URL,
} from "../domain/console-federation";
import type { ConsoleSessionListing } from "../domain/session-list-snapshot";
import { readCappedJson } from "./capped-response";

const BURST_WINDOW_MS = 2_000;

const SLOW_ANSWER_MS = 4_000;
const GIVE_UP_MS = 15_000;

let announceSlowAnswer: (
  code:
    | "CONSOLE_SESSION_LIST_SLOW"
    | "CONSOLE_SESSION_LIST_UNANSWERED"
    | "CONSOLE_SESSION_LIST_TOO_LARGE",
  elapsedMs: number,
) => void = () => undefined;

export const reportSlowSessionListsTo = (
  note: typeof announceSlowAnswer,
): void => {
  announceSlowAnswer = note;
};

export class ConsoleSessionListingSource {
  private pending: Promise<ConsoleSessionListing> | null = null;
  private answered: { at: number; listing: ConsoleSessionListing } | null =
    null;
  private era = 0;
  constructor(
    private readonly fetcher: typeof fetch = (...args) => fetch(...args),
    private readonly now: () => number = () => Date.now(),
  ) {}

  read(): Promise<ConsoleSessionListing> {
    const remembered = this.answered;
    if (remembered && this.now() - remembered.at < BURST_WINDOW_MS)
      return Promise.resolve(remembered.listing);
    if (this.pending) return this.pending;
    const era = this.era;
    const request = this.ask().then((listing) => {
      if (this.pending === request) this.pending = null;
      if (listing.kind !== "unavailable" && era === this.era)
        this.answered = { at: this.now(), listing };
      return listing;
    });
    this.pending = request;
    return request;
  }

  forget(): void {
    this.answered = null;
    this.pending = null;
    this.era += 1;
  }

  private async ask(): Promise<ConsoleSessionListing> {
    const started = this.now();
    const abort = new AbortController();
    const slow = setTimeout(
      () => announceSlowAnswer("CONSOLE_SESSION_LIST_SLOW", SLOW_ANSWER_MS),
      SLOW_ANSWER_MS,
    );
    const giveUp = setTimeout(() => abort.abort(), GIVE_UP_MS);
    const stopWaiting = (): void => {
      clearTimeout(slow);
      clearTimeout(giveUp);
    };
    try {
      const response = await this.fetcher(SESSIONS_LIST_URL, {
        credentials: "include",
        headers: { ...SESSIONS_LIST_HEADERS },
        signal: abort.signal,
      });
      stopWaiting();
      if (response.status === 404) return { kind: "absent" };
      if (!response.ok) return { kind: "unavailable" };
      const read = await readCappedJson(response);
      if (!read.ok) {
        if (read.code === "RESPONSE_TOO_LARGE")
          announceSlowAnswer(
            "CONSOLE_SESSION_LIST_TOO_LARGE",
            this.now() - started,
          );
        return { kind: "unavailable" };
      }
      const sessions = readSessionList(read.value);
      return sessions === null
        ? { kind: "unavailable" }
        : { kind: "listed", sessions };
    } catch {
      stopWaiting();
      if (abort.signal.aborted)
        announceSlowAnswer(
          "CONSOLE_SESSION_LIST_UNANSWERED",
          this.now() - started,
        );
      return { kind: "unavailable" };
    }
  }
}
