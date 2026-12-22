// Stands in for the extension's `chrome` so the built popup runs on a static page.
// Answers come from fixtures recorded by record.mjs (fixtures/popup.json) and the few
// hand-written ones in fixtures/synthesized.json and fixtures/sessions.json
// (two open sessions and a front tab on dev-admin's account). Query: ?lang=en|ja&theme=light|dark|system
(() => {
    const originalFocus = HTMLElement.prototype.focus;
    HTMLElement.prototype.focus = function (...args) {
        if (!document.hasFocus()) return undefined;
        return originalFocus.apply(this, args);
    };
    const originalShowModal = HTMLDialogElement.prototype.showModal;
    HTMLDialogElement.prototype.showModal = function (...args) {
        if (document.hasFocus()) return originalShowModal.apply(this, args);
        const wasInert = this.inert;
        this.inert = true;
        try {
            return originalShowModal.apply(this, args);
        } finally {
            this.inert = wasInert;
        }
    };

    const query = new URLSearchParams(location.search);
    const kept = query.has("sessions") ? query.get("sessions").split(",").filter(Boolean) : null;
    const lang = ["en", "ja", "zh-CN", "zh-TW", "ko", "de", "fr", "es", "pt-BR"].includes(query.get("lang")) ? query.get("lang") : "en";
    const theme = ["light", "dark"].includes(query.get("theme")) ? query.get("theme") : "system";
    document.documentElement.setAttribute("data-arw-theme", theme);

    const clone = (value) => (value === undefined ? undefined : structuredClone(value));
    const later = (fn) => setTimeout(fn, 0);
    const tell = (message) => {
        if (window.parent !== window) window.parent.postMessage({ source: "arw-demo", ...message }, "*");
    };

    const fixtures = Promise.all(
        ["popup", "synthesized", "sessions"].map((name) =>
            fetch(new URL(`fixtures/${name}.json`, document.currentScript.src)).then((r) => r.json())),
    ).then(([recorded, synthesized, sessions]) => {
        const settings = recorded.storage.local["settings.ui"];
        if (settings) Object.assign(settings, { locale: lang, theme });
        recorded.storage.local["configuration.active"] = recorded.messages.GET_ACTIVE_CONFIGURATION.response.active;
        const view = sessions.messages.GET_SESSION_VIEW.response;
        const now = Date.now();
        for (const section of view.sections)
            if (section.kind === "sessions")
                for (const row of section.rows)
                    row.expiresAt = now + sessions.expiresInMinutes[row.rowId] * 60_000;
        return {
            ...recorded,
            frontTab: sessions.frontTab,
            messages: { ...recorded.messages, ...synthesized.messages, ...sessions.messages },
        };
    });

    const changeListeners = [];
    const onChanged = { addListener: (fn) => changeListeners.push(fn), removeListener() {}, hasListener: () => false };
    const area = (name) => {
        const data = fixtures.then((f) => f.storage[name] ?? {});
        const pick = (all, keys) => {
            if (keys == null) return clone(all);
            if (typeof keys === "string") keys = [keys];
            if (Array.isArray(keys))
                return Object.fromEntries(keys.filter((k) => k in all).map((k) => [k, clone(all[k])]));
            return Object.fromEntries(Object.entries(keys).map(([k, d]) => [k, k in all ? clone(all[k]) : d]));
        };
        const change = (all, entries) => {
            const changes = {};
            for (const [key, value] of entries) {
                changes[key] = { oldValue: clone(all[key]), newValue: clone(value) };
                if (value === undefined) delete all[key];
                else all[key] = clone(value);
            }
            later(() => changeListeners.forEach((fn) => fn(changes, name)));
        };
        const promised = (run) => (arg, callback) => {
            const done = data.then((all) => run(all, arg));
            if (typeof callback === "function") { done.then(callback); return undefined; }
            return done;
        };
        return {
            get: promised(pick),
            set: promised((all, items) => change(all, Object.entries(items))),
            remove: promised((all, keys) => change(all, [].concat(keys).map((k) => [k, undefined]))),
            clear: promised((all) => change(all, Object.keys(all).map((k) => [k, undefined]))),
            getBytesInUse: promised(() => 0),
            onChanged,
        };
    };
    const storage = { local: area("local"), sync: area("sync"), session: area("session"), onChanged };

    const answer = async (message) => {
        const { messages } = await fixtures;
        const recorded = messages[message?.type];
        if (!recorded) return undefined;
        const response = clone(recorded.response);
        if ("requestId" in message) response.requestId = message.requestId;
        for (const section of response.sections ?? [])
            if (section.kind === "locale") section.locale = lang;
            else if (section.kind === "sessions" && kept) section.rows = section.rows.filter((row) => kept.includes(row.profileName));
        if (message.type === "START_DIRECT_SWITCH") {
            const name = message.payload?.targetProfileName;
            response.protocolVersion = message.protocolVersion;
            if (response.transition) response.transition.targetProfileName = name;
            tell({ type: "switch", profile: name });
        }
        return response;
    };

    const runtime = {
        id: "demo",
        lastError: undefined,
        sendMessage(message, callback) {
            const done = answer(message);
            if (typeof callback === "function") { done.then((r) => later(() => callback(r))); return undefined; }
            return done;
        },
        openOptionsPage: () => tell({ type: "options" }),
        getURL: (path) => new URL(path.replace(/^\//, ""), location.href).href,
        onMessage: { addListener() {}, removeListener() {} },
    };

    const shim = {
        runtime,
        storage,
        tabs: {
            query: async () => [(await fixtures).frontTab],
            create: async (properties) => { tell({ type: "open", url: properties?.url ?? null }); return {}; },
        },
        windows: { getCurrent: async () => ({ id: 1, focused: true }) },
        permissions: { contains: async () => false, request: async () => false },
        i18n: { getUILanguage: () => lang, getMessage: () => "" },
    };
    Object.defineProperty(window, "chrome", { value: shim, configurable: true, writable: true });

    // The host page can switch the theme in place; a language change reloads with the new query.
    window.addEventListener("message", (event) => {
        if (event.source !== window.parent || event.data?.source !== "arw-demo-host") return;
        const { theme: nextTheme, lang: nextLang } = event.data;
        if (nextLang && nextLang !== lang) {
            const next = new URLSearchParams(location.search);
            next.set("lang", nextLang);
            if (nextTheme) next.set("theme", nextTheme);
            location.replace(`${location.pathname}?${next}`);
            return;
        }
        if (nextTheme) storage.local.get("settings.ui").then(({ ["settings.ui"]: ui }) =>
            storage.local.set({ "settings.ui": { ...ui, theme: nextTheme } }));
    });
})();
