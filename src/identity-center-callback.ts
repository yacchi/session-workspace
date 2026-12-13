import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";
import { readSettingsLocale } from "./application/settings-locale";
import type { Locale } from "./domain/locale";
import {
  callbackRequestFromSearch,
  type IdentityCenterCallbackResponse,
} from "./shared/identity-center-callback-messages";
import {
  identityCenterCallbackCopyEn,
  type IdentityCenterCallbackCopy,
} from "./locales/en/identity-center-callback";
import { identityCenterCallbackCopyJa } from "./locales/ja/identity-center-callback";
import { identityCenterCallbackCopyZhCN } from "./locales/zh-CN/identity-center-callback";
import { identityCenterCallbackCopyZhTW } from "./locales/zh-TW/identity-center-callback";
import { identityCenterCallbackCopyKo } from "./locales/ko/identity-center-callback";
import { identityCenterCallbackCopyDe } from "./locales/de/identity-center-callback";
import { identityCenterCallbackCopyFr } from "./locales/fr/identity-center-callback";
import { identityCenterCallbackCopyEs } from "./locales/es/identity-center-callback";
import { identityCenterCallbackCopyPtBR } from "./locales/pt-BR/identity-center-callback";

const theme = createThemeController({
  root: document.documentElement,
  media: prefersDarkQuery(),
});
observeThemePreference((preference) => {
  theme.set(preference);
});
void readThemePreference().then((preference) => {
  theme.set(preference);
});

const request = callbackRequestFromSearch(location.search);
history.replaceState(null, "", location.pathname);

const show = (text: string): void => {
  const main = document.querySelector("main");
  if (!main) {
    return;
  }
  const reason =
    main.querySelector("p.notice-reason") ?? document.createElement("p");
  reason.className = "notice-reason";
  reason.textContent = text;
  if (!reason.parentElement) {
    main.append(reason);
  }
};

const IDENTITY_CENTER_CALLBACK_COPY: Record<
  Locale,
  IdentityCenterCallbackCopy
> = {
  en: identityCenterCallbackCopyEn,
  ja: identityCenterCallbackCopyJa,
  "zh-CN": identityCenterCallbackCopyZhCN,
  "zh-TW": identityCenterCallbackCopyZhTW,
  ko: identityCenterCallbackCopyKo,
  de: identityCenterCallbackCopyDe,
  fr: identityCenterCallbackCopyFr,
  es: identityCenterCallbackCopyEs,
  "pt-BR": identityCenterCallbackCopyPtBR,
};

void (async () => {
  const locale: Locale = await readSettingsLocale();
  document.documentElement.lang = locale;
  const copy = IDENTITY_CENTER_CALLBACK_COPY[locale];

  if (request === null) {
    show(copy.failure);
    return;
  }

  show(copy.completing);
  try {
    const response = (await chrome.runtime.sendMessage(
      request,
    )) as IdentityCenterCallbackResponse;
    if (response.ok === true) {
      window.close();
      return;
    }
    show(copy.failure);
  } catch {
    show(copy.failure);
  }
})();
