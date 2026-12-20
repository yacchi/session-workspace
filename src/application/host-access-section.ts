import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  describeGrantedHostAccess,
  returnHostPermissions,
  type GrantedHostAccess,
  type GrantedOrigin,
  type HostPermissionLedger,
} from "./host-permission-ledger";
import { organizationCopy } from "./organization-copy";
import { createGuideLink } from "./guide-link";
import { createOptionsHelp } from "./options-help";
import { providerCopy, providerEntryDisplayName } from "./provider-ui";
import type { Locale } from "../domain/locale";
import {
  hostAccessCopyEn,
  type HostAccessCopy,
} from "../locales/en/host-access";
import { hostAccessCopyJa } from "../locales/ja/host-access";
import { hostAccessCopyZhCN } from "../locales/zh-CN/host-access";
import { hostAccessCopyZhTW } from "../locales/zh-TW/host-access";
import { hostAccessCopyKo } from "../locales/ko/host-access";
import { hostAccessCopyDe } from "../locales/de/host-access";
import { hostAccessCopyFr } from "../locales/fr/host-access";
import { hostAccessCopyEs } from "../locales/es/host-access";
import { hostAccessCopyPtBR } from "../locales/pt-BR/host-access";

export interface HostAccessSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setSettings(settings: ProviderIntegrationSettings | null): void;
  setOrganizationOrigin(origin: string | null): void;
  refresh(): Promise<void>;
}

export type HostAccessPurpose =
  | "console"
  | "signin"
  | "sessionChooser"
  | "switchRole"
  | "s3Object"
  | "s3RegionProbe"
  | "sts"
  | "stsGlobal"
  | "portal"
  | "oidc"
  | "ssoPortal"
  | "loopback";

const exactPurposes: ReadonlyMap<string, HostAccessPurpose> = new Map([
  ["https://*.console.aws.amazon.com/*", "console"],
  ["https://*.signin.aws.amazon.com/*", "signin"],
  ["https://*.signin.aws.amazon.com/sessions*", "sessionChooser"],
  ["https://signin.aws.amazon.com/switchrole*", "switchRole"],
  ["https://sts.amazonaws.com/*", "stsGlobal"],
]);

const patternPurposes: ReadonlyArray<readonly [RegExp, HostAccessPurpose]> = [
  [/^https:\/\/[^/]+\.s3\.[a-z0-9-]+\.amazonaws\.com\/\*$/, "s3Object"],
  [/^https:\/\/[^/]+\.s3\.amazonaws\.com\/\*$/, "s3RegionProbe"],
  [/^https:\/\/sts\.[a-z0-9-]+\.amazonaws\.com\/\*$/, "sts"],
  [/^https:\/\/[^/]+\.portal\.[a-z0-9-]+\.app\.aws\/\*$/, "portal"],
  [/^https:\/\/oidc\.[a-z0-9-]+\.amazonaws\.com\/\*$/, "oidc"],
  [/^https:\/\/portal\.sso\.[a-z0-9-]+\.amazonaws\.com\/\*$/, "ssoPortal"],
  [/^http:\/\/127\.0\.0\.1(:\d+)?\/\*$/, "loopback"],
];

export const hostAccessPurpose = (origin: string): HostAccessPurpose | null => {
  const exact = exactPurposes.get(origin);
  if (exact !== undefined) return exact;
  const match = patternPurposes.find(([pattern]) => pattern.test(origin));
  return match ? match[1] : null;
};

const HOST_ACCESS_COPY: Record<Locale, HostAccessCopy> = {
  en: hostAccessCopyEn,
  ja: hostAccessCopyJa,
  "zh-CN": hostAccessCopyZhCN,
  "zh-TW": hostAccessCopyZhTW,
  ko: hostAccessCopyKo,
  de: hostAccessCopyDe,
  fr: hostAccessCopyFr,
  es: hostAccessCopyEs,
  "pt-BR": hostAccessCopyPtBR,
};

export const hostAccessCopy = (locale: Locale): HostAccessCopy =>
  HOST_ACCESS_COPY[locale];

const tableOf = (head: HTMLElement, body: HTMLElement): HTMLElement => {
  const table = document.createElement("table");
  table.className = "host-access-table";
  const thead = document.createElement("thead");
  thead.append(head);
  table.append(thead, body);
  return table;
};

export const createHostAccessSection = (options: {
  locale: Locale;
  ledger: HostPermissionLedger;
}): HostAccessSection => {
  const { ledger } = options;
  let locale = options.locale;
  let settings: ProviderIntegrationSettings | null = null;
  let shown: {
    access: GrantedHostAccess;
    settings: ProviderIntegrationSettings | null;
  } | null = null;
  let organizationOrigin: string | null = null;
  let unreadable = false;
  let latest = 0;

  const section = document.createElement("section");
  section.id = "host-access";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "host-access-title");
  const title = document.createElement("h2");
  title.id = "host-access-title";
  const titleHelp = createOptionsHelp("options-help-host-access", []);
  const guide = createGuideLink(locale, "privacy");
  const titleRow = document.createElement("div");
  titleRow.className = "options-help-row";
  titleRow.append(title, titleHelp.element, guide.element);
  const installHeading = document.createElement("h3");
  const installHeadRow = document.createElement("tr");
  const installBody = document.createElement("tbody");
  installBody.id = "host-access-install";
  const optionalHeading = document.createElement("h3");
  const optionalHeadRow = document.createElement("tr");
  const optionalBody = document.createElement("tbody");
  optionalBody.id = "host-access-optional";
  const status = document.createElement("p");
  status.id = "host-access-status";
  status.setAttribute("role", "status");
  section.append(
    titleRow,
    installHeading,
    tableOf(installHeadRow, installBody),
    optionalHeading,
    tableOf(optionalHeadRow, optionalBody),
    status,
  );

  const headerCell = (label: string): HTMLElement => {
    const th = document.createElement("th");
    th.textContent = label;
    return th;
  };

  const cell = (
    className: string,
    content: HTMLElement | string,
  ): HTMLElement => {
    const td = document.createElement("td");
    td.className = className;
    if (typeof content === "string") td.textContent = content;
    else td.append(content);
    return td;
  };

  const noneRow = (span: number, text: string): HTMLElement => {
    const row = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = span;
    td.textContent = text;
    row.append(td);
    return row;
  };

  const originCode = (origin: string): HTMLElement => {
    const code = document.createElement("code");
    code.textContent = origin;
    return code;
  };

  const purposeText = (origin: string, text: HostAccessCopy): string => {
    const purpose = hostAccessPurpose(origin);
    return purpose === null ? "" : text.purpose[purpose];
  };

  const usageText = (
    granted: GrantedOrigin,
    known: ProviderIntegrationSettings,
    text: HostAccessCopy,
  ): string => {
    const organization =
      granted.organization === true ? [organizationCopy(locale).title] : [];
    if (granted.providerIds.length === 0 && organization.length === 0) {
      return text.unused;
    }
    const copy = providerCopy(locale);
    return [
      ...organization,
      ...granted.providerIds.flatMap((id) => {
        const entry = known.providers.find((candidate) => candidate.id === id);
        return entry ? [providerEntryDisplayName(copy, entry)] : [];
      }),
    ].join(", ");
  };

  const removeButton = (origin: string, text: HostAccessCopy): HTMLElement => {
    const button = document.createElement("button");
    button.className = "host-access-remove";
    button.type = "button";
    button.textContent = text.remove;
    button.setAttribute("aria-label", `${text.remove}: ${origin}`);
    button.addEventListener("click", () => {
      button.disabled = true;
      void (async () => {
        await returnHostPermissions([origin], settings, ledger);
        await refresh();
      })();
    });
    return button;
  };

  const installRow = (origin: string, text: HostAccessCopy): HTMLElement => {
    const row = document.createElement("tr");
    row.className = "host-access-origin";
    row.append(
      cell("host-access-host", originCode(origin)),
      cell("host-access-purpose", purposeText(origin, text)),
    );
    return row;
  };

  const optionalRow = (
    granted: GrantedOrigin,
    known: ProviderIntegrationSettings | null,
    text: HostAccessCopy,
  ): HTMLElement => {
    const row = document.createElement("tr");
    row.className = "host-access-origin";
    const removable =
      known !== null &&
      granted.providerIds.length === 0 &&
      granted.organization !== true;
    row.append(
      cell("host-access-host", originCode(granted.origin)),
      cell("host-access-purpose", purposeText(granted.origin, text)),
      cell(
        "host-access-usage",
        known === null ? "" : usageText(granted, known, text),
      ),
      cell(
        "host-access-actions",
        removable ? removeButton(granted.origin, text) : "",
      ),
    );
    return row;
  };

  const render = (): void => {
    const text = hostAccessCopy(locale);
    const installColumns = [text.hostHeader, text.purposeHeader];
    const optionalColumns = [
      text.hostHeader,
      text.purposeHeader,
      text.usedByHeader,
      "",
    ];
    title.textContent = text.title;
    titleHelp.setText(
      providerCopy(locale).helpButtonLabel(text.title),
      text.intro,
    );
    guide.setLocale(locale);
    installHeading.textContent = text.installTime;
    optionalHeading.textContent = text.optional;
    installHeadRow.replaceChildren(...installColumns.map(headerCell));
    optionalHeadRow.replaceChildren(...optionalColumns.map(headerCell));
    status.textContent = unreadable ? text.unreadable : "";
    if (shown === null) {
      installBody.replaceChildren();
      optionalBody.replaceChildren();
      return;
    }
    const { access, settings: known } = shown;
    installBody.replaceChildren(
      ...(access.installTime.length === 0
        ? [noneRow(installColumns.length, text.none)]
        : access.installTime.map((origin) => installRow(origin, text))),
    );
    optionalBody.replaceChildren(
      ...(access.optional.length === 0
        ? [noneRow(optionalColumns.length, text.none)]
        : access.optional.map((granted) => optionalRow(granted, known, text))),
    );
  };

  const refresh = async (): Promise<void> => {
    const mine = ++latest;
    try {
      const granted = await ledger.granted();
      const patterns = ledger.optionalPatterns();
      const access = describeGrantedHostAccess(
        granted,
        patterns,
        settings ?? defaultProviderIntegrationSettings(),
        organizationOrigin,
      );
      if (mine !== latest) return;
      shown = { access, settings };
      unreadable = false;
      render();
    } catch {
      if (mine !== latest) return;
      shown = null;
      unreadable = true;
      render();
    }
  };

  render();
  ledger.watch(() => void refresh());

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      render();
    },
    setSettings: (next) => {
      settings = next;
      void refresh();
    },
    setOrganizationOrigin: (next) => {
      if (next === organizationOrigin) return;
      organizationOrigin = next;
      void refresh();
    },
    refresh,
  };
};
