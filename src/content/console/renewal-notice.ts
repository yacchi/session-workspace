const ELEMENT_ID = "arw-renewal-notice";

const line = (profileName: string): string =>
  `Session Workspace renewed this session (${profileName}).`;

export interface NoticeDocument {
  getElementById(id: string): { remove(): void } | null;
  createElement(tag: string): NoticeElement;
  body: { append(node: unknown): void } | null;
  documentElement: { append(node: unknown): void };
}
export interface NoticeElement {
  id: string;
  textContent: string | null;
  setAttribute(name: string, value: string): void;
  style: { cssText: string };
  remove(): void;
  addEventListener(type: string, listener: () => void): void;
  append(node: unknown): void;
}

export const showRenewalNotice = (
  document: NoticeDocument,
  profileName: string,
  seconds: number,
  enabled: boolean,
): void => {
  if (!enabled) return;
  try {
    document.getElementById(ELEMENT_ID)?.remove();
    const notice = document.createElement("div");
    notice.id = ELEMENT_ID;
    notice.textContent = line(profileName);
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    notice.style.cssText = [
      "position:fixed",
      "z-index:2147483647",
      "bottom:16px",
      "inset-inline-end:16px",
      "max-width:min(360px,calc(100vw - 32px))",
      "padding:10px 14px",
      "border-radius:6px",
      "background:#232f3e",
      "color:#fff",
      "font:13px/1.45 system-ui,sans-serif",
      "box-shadow:0 2px 8px rgba(0,0,0,.35)",
      "pointer-events:none",
    ].join(";");
    const dismiss = document.createElement("button");
    dismiss.setAttribute("type", "button");
    dismiss.setAttribute("aria-label", "Dismiss");
    dismiss.textContent = "×";
    dismiss.style.cssText = [
      "pointer-events:auto",
      "cursor:pointer",
      "margin-inline-start:10px",
      "background:none",
      "border:0",
      "color:inherit",
      "font:inherit",
      "padding:0 2px",
    ].join(";");
    dismiss.addEventListener("click", () => notice.remove());
    notice.append(dismiss);
    (document.body ?? document.documentElement).append(notice);
    if (seconds > 0) setTimeout(() => notice.remove(), seconds * 1000);
  } catch {
    return;
  }
};
