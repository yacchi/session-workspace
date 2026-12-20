import type { Locale } from "../domain/locale";
import type { OrganizationCopy } from "../locales/en/organization";
import { organizationCopyEn } from "../locales/en/organization";
import { organizationCopyJa } from "../locales/ja/organization";
import { organizationCopyZhCN } from "../locales/zh-CN/organization";
import { organizationCopyZhTW } from "../locales/zh-TW/organization";
import { organizationCopyKo } from "../locales/ko/organization";
import { organizationCopyDe } from "../locales/de/organization";
import { organizationCopyFr } from "../locales/fr/organization";
import { organizationCopyEs } from "../locales/es/organization";
import { organizationCopyPtBR } from "../locales/pt-BR/organization";

const ORGANIZATION_COPY: Record<Locale, OrganizationCopy> = {
  en: organizationCopyEn,
  ja: organizationCopyJa,
  "zh-CN": organizationCopyZhCN,
  "zh-TW": organizationCopyZhTW,
  ko: organizationCopyKo,
  de: organizationCopyDe,
  fr: organizationCopyFr,
  es: organizationCopyEs,
  "pt-BR": organizationCopyPtBR,
};

export const organizationCopy = (locale: Locale): OrganizationCopy =>
  ORGANIZATION_COPY[locale];

const BADGE_CLASS = "organization-badge";

const setBadge = (host: HTMLElement, label: string | null): void => {
  const badges = Array.from(host.children).filter((child) =>
    child.classList.contains(BADGE_CLASS),
  );
  if (label === null) {
    for (const badge of badges) badge.remove();
    return;
  }
  if (badges.length === 0) {
    const badge = document.createElement("span");
    badge.classList.add(BADGE_CLASS);
    badge.textContent = label;
    host.append(badge);
    return;
  }
  const [first, ...rest] = badges;
  first.textContent = label;
  for (const badge of rest) badge.remove();
};

export const markAdministered = (
  field: HTMLElement,
  controls: readonly (
    | HTMLInputElement
    | HTMLSelectElement
    | HTMLButtonElement
    | HTMLTextAreaElement
  )[],
  label: string | null,
): void => {
  setBadge(field, label);
  field.classList.toggle("organization-administered", label !== null);
  for (const control of controls) control.disabled = label !== null;
};

export const markFromOrganization = (
  row: HTMLElement,
  label: string | null,
  badgeHost: HTMLElement = row,
): void => {
  setBadge(badgeHost, label);
  row.classList.toggle("organization-item", label !== null);
};
