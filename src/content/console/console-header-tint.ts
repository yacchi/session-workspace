import {
  sanitizeColor,
  type SessionDisplayLabel,
} from "../../application/session-label-service";
import type { ConsoleDocument, ConsoleElement } from "./console-dom-adapter";
import { readableForeground } from "../../domain/color-contrast";

export const CONSOLE_TINT_MARKER = "data-arw-console-tint";
const HEADER_SELECTORS: readonly string[] = [
  "#awsc-nav-header",
  "#awsc-navigation-header",
  "#console-nav-header-inner",
  "[data-testid='awsc-nav-header']",
  "header[data-testid='awsui-app-layout-header']",
  "header[role='banner']",
];
const TINTED_PROPERTIES: readonly string[] = [
  "--arw-console-tint",
  "--arw-console-tint-foreground",
  "background-color",
  "background-image",
  "color",
];
export class ConsoleHeaderTint {
  private applied: ConsoleElement | null = null;

  constructor(private readonly document: ConsoleDocument) {}

  apply(label: SessionDisplayLabel | null | undefined): boolean {
    const color = sanitizeColor(label?.color ?? null);
    if (!color) {
      this.clear();
      return false;
    }
    const header = this.header();
    if (!header?.style) {
      this.clear();
      return false;
    }
    this.clearExcept(header);
    const foreground = readableForeground(color);
    try {
      header.style.setProperty("--arw-console-tint", color);
      header.style.setProperty("--arw-console-tint-foreground", foreground);
      header.style.setProperty("background-color", color);
      header.style.setProperty("background-image", "none");
      header.style.setProperty("color", foreground);
      header.setAttribute(CONSOLE_TINT_MARKER, color);
    } catch {
      return false;
    }
    this.applied = header;
    return true;
  }

  clear(): void {
    this.clearExcept(null);
  }

  private clearExcept(keep: ConsoleElement | null): void {
    for (const element of this.tinted())
      if (element !== keep) this.reset(element);
    if (this.applied && this.applied !== keep) this.reset(this.applied);
    this.applied = this.applied === keep ? this.applied : null;
  }

  private tinted(): ConsoleElement[] {
    try {
      const found = this.document.querySelectorAll(`[${CONSOLE_TINT_MARKER}]`);
      const out: ConsoleElement[] = [];
      for (let i = 0; i < found.length; i++) out.push(found[i]);
      return out;
    } catch {
      return [];
    }
  }

  private reset(element: ConsoleElement): void {
    try {
      for (const property of TINTED_PROPERTIES)
        element.style?.removeProperty(property);
      element.removeAttribute?.(CONSOLE_TINT_MARKER);
    } catch {
      return;
    }
  }

  private header(): ConsoleElement | null {
    for (const selector of HEADER_SELECTORS) {
      try {
        const found = this.document.querySelector(selector);
        if (found) return found;
      } catch {
        continue;
      }
    }
    return null;
  }
}
