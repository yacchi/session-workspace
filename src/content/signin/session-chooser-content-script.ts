import {
  CHOOSER_CARD_SELECTOR,
  CHOOSER_DEAD_END_FAILED_MARKER,
  CHOOSER_DEAD_END_MARKER,
  CHOOSER_DEAD_END_PART,
  CHOOSER_LIST_SELECTOR,
  CHOOSER_NAME_MARKER,
  chooserSlotOf,
} from "../../domain/session-chooser";
import { groupedAccountId } from "../../domain/account-id";
import { deadEndOf } from "../../domain/dead-end";
import { isLocale, type Locale } from "../../domain/locale";
import iconSvg from "../../../assets/icon.svg?raw";
import { guard, guardAsync } from "../report-failure";
import {
  sessionChooserCopyEn,
  type SessionChooserCopy,
} from "../../locales/en/session-chooser";
import { sessionChooserCopyJa } from "../../locales/ja/session-chooser";
import { sessionChooserCopyZhCN } from "../../locales/zh-CN/session-chooser";
import { sessionChooserCopyZhTW } from "../../locales/zh-TW/session-chooser";
import { sessionChooserCopyKo } from "../../locales/ko/session-chooser";
import { sessionChooserCopyDe } from "../../locales/de/session-chooser";
import { sessionChooserCopyFr } from "../../locales/fr/session-chooser";
import { sessionChooserCopyEs } from "../../locales/es/session-chooser";
import { sessionChooserCopyPtBR } from "../../locales/pt-BR/session-chooser";

interface ChooserNode {
  textContent: string | null;
  readonly previousElementSibling: ChooserNode | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  querySelector(selector: string): ChooserNode | null;
  querySelectorAll(selector: string): ArrayLike<ChooserNode>;
  prepend(node: never): void;
  append(node: never): void;
  before(node: never): void;
  remove(): void;
}
interface ChooserOwnLine extends ChooserNode {
  readonly style: { cssText: string };
  addEventListener(type: string, listener: () => void): void;
}
export interface ChooserDocument {
  documentElement: ChooserNode;
  createElement(tag: string): ChooserOwnLine;
  querySelector(selector: string): ChooserNode | null;
}

const REDRAW_SETTLE_MS = 75;

const DEAD_END_COPY: Record<Locale, SessionChooserCopy> = {
  en: sessionChooserCopyEn,
  ja: sessionChooserCopyJa,
  "zh-CN": sessionChooserCopyZhCN,
  "zh-TW": sessionChooserCopyZhTW,
  ko: sessionChooserCopyKo,
  de: sessionChooserCopyDe,
  fr: sessionChooserCopyFr,
  es: sessionChooserCopyEs,
  "pt-BR": sessionChooserCopyPtBR,
};

const ICON_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`;

const BAND_STYLE = [
  "margin:0 0 16px",
  "padding:12px 16px",
  "border-radius:12px",
  "background:rgba(128,128,145,0.13)",
  "display:flex",
  "flex-wrap:wrap",
  "align-items:center",
  "gap:12px 16px",
].join(";");
const ICON_STYLE = "flex:none;display:block;width:28px;height:28px";
const BODY_STYLE = "flex:1 1 220px;min-width:0";
const TITLE_STYLE = "font-weight:700;font-size:14px;line-height:20px";
const DETAIL_STYLE = "font-size:12px;line-height:16px;opacity:0.72";
const BUTTON_STYLE = [
  "flex:none",
  "font:inherit",
  "font-weight:700",
  "font-size:14px",
  "line-height:20px",
  "color:#006ce0",
  "background:transparent",
  "border:2px solid currentColor",
  "border-radius:20px",
  "padding:4px 20px",
  "cursor:pointer",
  "white-space:nowrap",
].join(";");
const SIGN_INS_BAND_STYLE = `${BAND_STYLE};border-radius:0`;
const SIGN_INS_BUTTON_STYLE = `${BUTTON_STYLE};color:inherit;border-width:1px;border-radius:4px;padding:4px 12px`;

const nameFor = async (
  slots: ReadonlyArray<string>,
): Promise<Map<string, string>> => {
  const answer: unknown = await chrome.runtime.sendMessage({
    protocolVersion: 1,
    requestId: crypto.randomUUID(),
    type: "SESSION_CHOOSER_NAMES",
    payload: { slots },
  });
  const names = new Map<string, string>();
  const rows = (answer as { names?: unknown } | null)?.names;
  if (!Array.isArray(rows)) return names;
  for (const row of rows as ReadonlyArray<{ slot?: unknown; name?: unknown }>)
    if (typeof row?.slot === "string" && typeof row.name === "string")
      names.set(row.slot, row.name);
  return names;
};

const answerDeadEnd = async (
  accountId: string | null,
): Promise<{ available: boolean; locale: Locale }> => {
  const answer: unknown = await chrome.runtime.sendMessage({
    protocolVersion: 1,
    requestId: crypto.randomUUID(),
    type: "SESSION_CHOOSER_DEAD_END",
    payload: { accountId },
  });
  const record = answer as {
    ok?: unknown;
    available?: unknown;
    locale?: unknown;
  } | null;
  const locale = record?.locale;
  return {
    available: record?.ok === true && record.available === true,
    locale: isLocale(locale) ? locale : "en",
  };
};

const openPopup = async (): Promise<boolean> => {
  const answer: unknown = await chrome.runtime.sendMessage({
    protocolVersion: 1,
    requestId: crypto.randomUUID(),
    type: "SESSION_CHOOSER_OPEN_POPUP",
    payload: {},
  });
  return (answer as { ok?: unknown } | null)?.ok === true;
};

const nameHostOf = (card: ChooserNode, slot: string): ChooserNode =>
  card.getAttribute("data-testid")?.startsWith("session-card-")
    ? (card.querySelector(`[data-testid="session-content-${slot}"]`) ?? card)
    : card;

const ownSelector = (marker: string, owner: string): string =>
  `[${marker}="${owner}"]`;

const apply = (
  root: ChooserDocument,
  owner: string,
  card: ChooserNode,
  slot: string,
  name: string | undefined,
): void => {
  const existing = card.querySelector(ownSelector(CHOOSER_NAME_MARKER, owner));
  if (name === undefined) {
    existing?.remove();
    return;
  }
  if (existing) {
    if (existing.textContent !== name) existing.textContent = name;
    return;
  }
  const line = root.createElement("p");
  line.setAttribute(CHOOSER_NAME_MARKER, owner);
  line.textContent = name;
  line.style.cssText = "margin:0 0 2px;font-weight:700;";
  nameHostOf(card, slot).prepend(line as never);
};

const decorate = async (
  root: ChooserDocument,
  owner: string,
): Promise<void> => {
  const list = root.querySelector(CHOOSER_LIST_SELECTOR);
  if (!list) return;
  const cards = new Map<ChooserNode, string>();
  for (const card of Array.from(list.querySelectorAll(CHOOSER_CARD_SELECTOR))) {
    const slot = chooserSlotOf(card.getAttribute("data-testid"));
    if (slot) cards.set(card, slot);
  }
  if (cards.size === 0) return;
  const names = await nameFor([...new Set(cards.values())]);
  for (const [card, slot] of cards)
    apply(root, owner, card, slot, names.get(slot));
};

const setText = (node: ChooserNode, text: string): void => {
  if (node.textContent !== text) node.textContent = text;
};

const partOf = (band: ChooserNode, part: string): ChooserNode | null =>
  band.querySelector(`[${CHOOSER_DEAD_END_PART}="${part}"]`);

const createPart = (
  root: ChooserDocument,
  tag: string,
  part: string,
  style: string,
): ChooserOwnLine => {
  const node = root.createElement(tag);
  node.setAttribute(CHOOSER_DEAD_END_PART, part);
  node.style.cssText = style;
  return node;
};

const failBand = (band: ChooserNode): void => {
  band.setAttribute(CHOOSER_DEAD_END_FAILED_MARKER, "");
  const lang = band.getAttribute("lang");
  const copy = DEAD_END_COPY[isLocale(lang) ? lang : "en"];
  const title = partOf(band, "title");
  if (title) setText(title, copy.failed);
  partOf(band, "detail")?.remove();
  partOf(band, "button")?.remove();
};

const buildBand = (
  root: ChooserDocument,
  owner: string,
  list: ChooserNode,
): ChooserOwnLine => {
  const signIns = list.getAttribute("data-testid") === "sign-in-grid";
  const band = root.createElement("div");
  band.setAttribute(CHOOSER_DEAD_END_MARKER, owner);
  band.style.cssText = signIns ? SIGN_INS_BAND_STYLE : BAND_STYLE;
  const icon = createPart(root, "img", "icon", ICON_STYLE);
  icon.setAttribute("src", ICON_SRC);
  icon.setAttribute("alt", "");
  icon.setAttribute("width", "28");
  icon.setAttribute("height", "28");
  const body = createPart(root, "div", "body", BODY_STYLE);
  body.append(createPart(root, "div", "title", TITLE_STYLE) as never);
  body.append(createPart(root, "div", "detail", DETAIL_STYLE) as never);
  const button = createPart(
    root,
    "button",
    "button",
    signIns ? SIGN_INS_BUTTON_STYLE : BUTTON_STYLE,
  );
  button.setAttribute("type", "button");
  button.addEventListener("click", () => {
    void openPopup().then(
      (ok) => {
        if (!ok) failBand(band);
      },
      () => failBand(band),
    );
  });
  band.append(icon as never);
  band.append(body as never);
  band.append(button as never);
  return band;
};

const isPlacedBefore = (list: ChooserNode, band: ChooserNode): boolean => {
  let sibling = list.previousElementSibling;
  while (sibling !== null && sibling !== band)
    sibling = sibling.previousElementSibling;
  return sibling === band;
};

const placeBand = (
  root: ChooserDocument,
  owner: string,
  list: ChooserNode,
  locale: Locale,
  accountId: string | null,
): void => {
  const band =
    root.querySelector(ownSelector(CHOOSER_DEAD_END_MARKER, owner)) ??
    buildBand(root, owner, list);
  if (band.getAttribute("lang") !== locale) band.setAttribute("lang", locale);
  if (!isPlacedBefore(list, band)) list.before(band as never);
  if (band.getAttribute(CHOOSER_DEAD_END_FAILED_MARKER) !== null) return;
  const copy = DEAD_END_COPY[locale];
  const title = partOf(band, "title");
  const detail = partOf(band, "detail");
  const button = partOf(band, "button");
  if (title) setText(title, copy.title);
  if (detail)
    setText(
      detail,
      accountId === null
        ? copy.detailWithoutAccount
        : copy.detail(groupedAccountId(accountId)),
    );
  if (button) setText(button, copy.button);
};

const decorateDeadEnd = async (
  root: ChooserDocument,
  owner: string,
  href: () => string,
): Promise<void> => {
  const deadEnd = deadEndOf(href());
  const answer =
    deadEnd === null ? null : await answerDeadEnd(deadEnd.accountId);
  const list = root.querySelector(CHOOSER_LIST_SELECTOR);
  if (deadEnd === null || answer === null || !answer.available || !list) {
    root.querySelector(ownSelector(CHOOSER_DEAD_END_MARKER, owner))?.remove();
    return;
  }
  placeBand(root, owner, list, answer.locale, deadEnd.accountId);
};

export const startSessionChooserContent = (
  root: ChooserDocument = document,
  href: () => string = () => globalThis.location?.href ?? "",
): void => {
  const owner = chrome.runtime.id;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    void guardAsync("chooser-decorate", async () => {
      timer = null;
      await decorate(root, owner);
    });
    void guardAsync("chooser-dead-end", () =>
      decorateDeadEnd(root, owner, href),
    );
  };
  run();
  if (typeof MutationObserver === "undefined") return;
  new MutationObserver(() =>
    guard("chooser-mutation", () => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(run, REDRAW_SETTLE_MS);
    }),
  ).observe(root.documentElement as unknown as Node, {
    childList: true,
    subtree: true,
  });
};

if (typeof window !== "undefined") startSessionChooserContent();
