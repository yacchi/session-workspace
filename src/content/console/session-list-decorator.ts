import { guard } from "../report-failure";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../../domain/console-enhancements";
import type { SessionDisplayLabel } from "../../application/session-label-service";
import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../../domain/session";
import type { ConsoleDocument } from "./console-dom-adapter";
import { ConsoleHeaderTint } from "./console-header-tint";

export const MENU_FIT_MARKER = "data-arw-menu-fit";

export class SessionListDecorator {
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private labels: ReadonlyMap<IdentitySlotKey, SessionDisplayLabel> = new Map();
  private revision = 0;

  constructor(
    private readonly document: ConsoleDocument,
    private readonly tint: ConsoleHeaderTint = new ConsoleHeaderTint(document),
    private readonly allowed: () => ConsoleEnhancements = () =>
      DEFAULT_CONSOLE_ENHANCEMENTS,
  ) {}

  decorate(
    labels: ReadonlyMap<IdentitySlotKey, SessionDisplayLabel>,
    revision = 1,
  ): void {
    this.labels = labels;
    this.revision = revision;
    const allowed = this.allowed();
    this.markMenuFit(allowed.japaneseMenuFit);
    if (!allowed.headerTint) this.tint.apply(null);
    else {
      const currentKey = extractIdentitySlotKey(this.document.location.href);
      this.tint.apply(currentKey ? labels.get(currentKey) : null);
    }
    this.installObserver();
  }

  private markMenuFit(enabled: boolean): void {
    const root = this.document.documentElement;
    try {
      const marked = (root?.getAttribute?.(MENU_FIT_MARKER) ?? null) !== null;
      if (enabled === marked) return;
      if (enabled) root?.setAttribute?.(MENU_FIT_MARKER, "");
      else root?.removeAttribute?.(MENU_FIT_MARKER);
    } catch {
      return;
    }
  }

  remove(): void {
    this.clearTimer();
    this.observer?.disconnect();
    this.observer = null;
    this.tint.clear();
  }

  private installObserver(): void {
    this.observer?.disconnect();
    if (typeof MutationObserver === "undefined") return;
    this.observer = new MutationObserver(() =>
      guard("console-mutation", () => {
        this.clearTimer();
        this.timer = globalThis.setTimeout(
          () =>
            guard("console-decorate", () => {
              this.timer = null;
              this.decorate(this.labels, this.revision);
            }),
          75,
        );
      }),
    );
    this.observer.observe(this.document.documentElement as unknown as Node, {
      childList: true,
      subtree: true,
    });
  }

  private clearTimer(): void {
    if (this.timer !== null) globalThis.clearTimeout(this.timer);
    this.timer = null;
  }
}
