import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";
import { decodeApprovalNotice } from "./domain/approval-notice";
import { renderApprovalNotice } from "./application/approval-notice-view";
import { readSettingsLocale } from "./application/settings-locale";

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

const notice = decodeApprovalNotice(location.hash);

const actions = {
  approve: (url: string) => location.assign(url),
  cancel: () => {
    void chrome.windows
      .getCurrent()
      .then((current) =>
        current.id !== undefined
          ? chrome.windows.remove(current.id)
          : undefined,
      )
      .catch(() => undefined);
  },
};

void (async () => {
  const locale = await readSettingsLocale();
  document.documentElement.lang = locale;
  document
    .querySelector("main")
    ?.replaceChildren(renderApprovalNotice(document, notice, locale, actions));
})();
