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
import {
  providerCopy,
  providerEntryDisplayName,
  type ProviderUiLocale,
} from "./provider-ui";

export interface HostAccessSection {
  readonly element: HTMLElement;
  setLocale(locale: ProviderUiLocale): void;
  setSettings(settings: ProviderIntegrationSettings | null): void;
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

export const hostAccessCopy = (locale: ProviderUiLocale) =>
  locale === "ja"
    ? {
        title: "許可しているアクセス先",
        intro:
          "Chrome がこの拡張機能に許しているホストです。後から許したものには、それを使う Provider を添えます。どの Provider も使っていないものは取り消せます。",
        installTime: "インストールのときに許可したもの",
        optional: "後から許可したもの",
        hostHeader: "ホスト",
        purposeHeader: "用途",
        usedByHeader: "使っている Provider",
        unused: "使われていない",
        remove: "取り消す",
        none: "ありません",
        unreadable: "許可の一覧を読めませんでした。",
        purpose: {
          console:
            "Console でのロール切替、セッション一覧の読み取り、Console のタブで動く機能",
          signin: "Console へのサインイン（federation）とサインインの画面",
          sessionChooser: "マルチセッションのセッション選択の画面",
          switchRole: "ロール切替の画面",
          s3Object: "設定ファイルの取得（S3）",
          s3RegionProbe:
            "以前の版がバケットのリージョンを調べるのに使ったもの。今は使いません",
          sts: "ロールの連鎖の AssumeRole（STS）",
          stsGlobal:
            "リージョンの STS に届かないときの退路（グローバルの STS）",
          portal: "ポータルのセッションからロールの資格情報を借りる",
          oidc: "OIDC の方式のサインイン",
          ssoPortal: "OIDC の方式でのアカウントとロールの一覧と資格情報",
          loopback: "OIDC のサインインの戻り先の捕捉と、Native local service",
        },
      }
    : {
        title: "Granted access",
        intro:
          "The hosts Chrome lets this extension reach. Hosts granted later name the providers that use them; a host no provider uses can be removed.",
        installTime: "Granted at install",
        optional: "Granted later",
        hostHeader: "Host",
        purposeHeader: "Purpose",
        usedByHeader: "Used by",
        unused: "Not used",
        remove: "Remove",
        none: "None",
        unreadable: "Could not read the granted access.",
        purpose: {
          console:
            "Role switching in the Console, reading the session list, and features on Console tabs",
          signin:
            "Signing in to the Console (federation) and the sign-in pages",
          sessionChooser: "The multi-session chooser",
          switchRole: "The switch-role page",
          s3Object: "Fetching the configuration file (S3)",
          s3RegionProbe:
            "Used by earlier versions to find a bucket's region; no longer used",
          sts: "AssumeRole for role chains (STS)",
          stsGlobal:
            "Fallback when the regional STS is unreachable (global STS)",
          portal: "Borrowing role credentials from the access portal session",
          oidc: "Signing in with the OIDC method",
          ssoPortal: "Accounts, roles and credentials with the OIDC method",
          loopback:
            "Catching the OIDC sign-in redirect, and the native local service",
        },
      };

const tableOf = (head: HTMLElement, body: HTMLElement): HTMLElement => {
  const table = document.createElement("table");
  table.className = "host-access-table";
  const thead = document.createElement("thead");
  thead.append(head);
  table.append(thead, body);
  return table;
};

export const createHostAccessSection = (options: {
  locale: ProviderUiLocale;
  ledger: HostPermissionLedger;
}): HostAccessSection => {
  const { ledger } = options;
  let locale = options.locale;
  let settings: ProviderIntegrationSettings | null = null;
  let shown: {
    access: GrantedHostAccess;
    settings: ProviderIntegrationSettings | null;
  } | null = null;
  let unreadable = false;
  let latest = 0;

  const section = document.createElement("section");
  section.id = "host-access";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "host-access-title");
  const title = document.createElement("h2");
  title.id = "host-access-title";
  const intro = document.createElement("p");
  intro.className = "options-intro";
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
    title,
    intro,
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

  const purposeText = (
    origin: string,
    text: ReturnType<typeof hostAccessCopy>,
  ): string => {
    const purpose = hostAccessPurpose(origin);
    return purpose === null ? "" : text.purpose[purpose];
  };

  const usageText = (
    granted: GrantedOrigin,
    known: ProviderIntegrationSettings,
    text: ReturnType<typeof hostAccessCopy>,
  ): string => {
    if (granted.providerIds.length === 0) return text.unused;
    const copy = providerCopy(locale);
    return granted.providerIds
      .flatMap((id) => {
        const entry = known.providers.find((candidate) => candidate.id === id);
        return entry ? [providerEntryDisplayName(copy, entry)] : [];
      })
      .join(", ");
  };

  const removeButton = (
    origin: string,
    text: ReturnType<typeof hostAccessCopy>,
  ): HTMLElement => {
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

  const installRow = (
    origin: string,
    text: ReturnType<typeof hostAccessCopy>,
  ): HTMLElement => {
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
    text: ReturnType<typeof hostAccessCopy>,
  ): HTMLElement => {
    const row = document.createElement("tr");
    row.className = "host-access-origin";
    const removable = known !== null && granted.providerIds.length === 0;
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
    intro.textContent = text.intro;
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
    refresh,
  };
};
