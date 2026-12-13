import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";
import { readSettingsLocale } from "./application/settings-locale";
import type { LifecycleLocale } from "./application/lifecycle-view-controller";
import {
  callbackRequestFromSearch,
  type IdentityCenterCallbackResponse,
} from "./shared/identity-center-callback-messages";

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

void (async () => {
  const locale: LifecycleLocale = await readSettingsLocale();
  document.documentElement.lang = locale;
  const copy =
    locale === "ja"
      ? {
          completing: "サインインを完了しています…",
          failure:
            "このブラウザーではサインインを完了できませんでした。期限が切れたか、この拡張機能が開始したサインインではない可能性があります。設定ページからもう一度「接続」を押してください。",
        }
      : {
          completing: "Completing sign-in…",
          failure:
            "Sign-in could not be completed here. It may have expired, or it was not started by this extension. Connect again from the options page.",
        };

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
