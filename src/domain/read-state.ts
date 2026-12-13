export type ReadState<T> =
  | { kind: "unread" }
  | { kind: "failed"; code: string }
  | { kind: "loaded"; value: T };

export const unread = <T>(): ReadState<T> => ({ kind: "unread" });
export const failedRead = <T>(code: string): ReadState<T> => ({
  kind: "failed",
  code,
});
export const loaded = <T>(value: T): ReadState<T> => ({
  kind: "loaded",
  value,
});

export const readValue = <T>(state: ReadState<T>): T | null =>
  state.kind === "loaded" ? state.value : null;

export interface AbsenceMessage {
  text: string;
  retryable: boolean;
  code: string | null;
}

export const describeAbsence = <T>(
  state: ReadState<T>,
  words: { loading: string; unreadable: string; empty: string },
  isEmpty: (value: T) => boolean,
): AbsenceMessage | null => {
  if (state.kind === "unread")
    return { text: words.loading, retryable: false, code: null };
  if (state.kind === "failed")
    return {
      text: `${words.unreadable} (${state.code})`,
      retryable: true,
      code: state.code,
    };
  return isEmpty(state.value)
    ? { text: words.empty, retryable: false, code: null }
    : null;
};
