import type { SessionResponse } from "../shared/messages";

export type SessionViewState =
  | { kind: "loading"; token: number }
  | {
      kind: "success";
      token: number;
      response: Extract<SessionResponse, { ok: true }>;
    }
  | { kind: "empty"; token: number }
  | { kind: "unsupported"; token: number }
  | { kind: "failure"; token: number };

export const reduceSessionView = (
  current: SessionViewState,
  token: number,
  response: SessionResponse | null,
): SessionViewState => {
  if (token !== current.token) return current;
  if (!response) return { kind: "failure", token };
  if (!response.ok)
    return {
      kind: response.code === "UNSUPPORTED_ADAPTER" ? "unsupported" : "failure",
      token,
    };
  if (!response.workspace || response.workspace.sessions.length === 0)
    return { kind: "empty", token };
  return { kind: "success", token, response };
};
