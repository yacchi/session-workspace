(() => {
    const LOCALES = ["en", "ja", "zh-CN", "zh-TW", "ko", "de", "fr", "es", "pt-BR"];
    const THEMES = ["light", "dark", "system"];
    const HEX = /^[0-9a-fA-F]{6}$/;
    const params = new URLSearchParams(location.search);
    const color = HEX.test(params.get("color") ?? "") ? params.get("color") : "232f3e";
    const lang = LOCALES.includes(params.get("lang")) ? params.get("lang") : "en";
    const initialTheme = THEMES.includes(params.get("theme")) ? params.get("theme") : "system";
    const expired = params.get("expired") === "1";

    const root = document.documentElement;
    let current = initialTheme;
    root.style.setProperty("--console-header", `#${color}`);
    root.setAttribute("data-arw-theme", current);
    if (expired) {
        const scrim = document.createElement("div");
        scrim.id = "console-expired";
        document.body.append(scrim);
    }

    const messageListeners = [];
    const changeListeners = [];
    const removeFrom = (list, fn) => {
        const index = list.indexOf(fn);
        if (index >= 0) {
            list.splice(index, 1);
        }
    };

    window.chrome = {
        runtime: {
            id: "demo",
            onMessage: {
                addListener(fn) {
                    messageListeners.push(fn);
                },
                removeListener(fn) {
                    removeFrom(messageListeners, fn);
                },
            },
            sendMessage: () => Promise.resolve(undefined),
        },
        storage: {
            local: {
                get(keys, callback) {
                    const result = {"settings.ui": {theme: current}};
                    if (typeof callback === "function") {
                        callback(result);
                    }
                    return Promise.resolve(result);
                },
            },
            onChanged: {
                addListener(fn) {
                    changeListeners.push(fn);
                },
            },
        },
    };

    window.arwConsole = {
        ready: new Promise((resolve) => {
            window.addEventListener("load", () => resolve(), {once: true});
        }),
        showResumePrompt(profileName) {
            const message = {
                protocolVersion: 1,
                requestId: crypto.randomUUID(),
                type: "SHOW_CONSOLE_RESUME_PROMPT",
                payload: {profileName, locale: lang},
            };
            const responses = [];
            const sendResponse = (response) => {
                responses.push(response);
            };
            for (const fn of messageListeners.slice()) {
                try {
                    fn(message, {id: "demo"}, sendResponse);
                } catch {
                }
            }
            return responses.some((response) => response?.ok === true);
        },
    };

    window.addEventListener("message", (event) => {
        if (event.source !== window.parent) {
            return;
        }
        const data = event.data;
        if (data === null || typeof data !== "object" || data.source !== "arw-demo-host") {
            return;
        }
        if (!THEMES.includes(data.theme)) {
            return;
        }
        const oldTheme = current;
        current = data.theme;
        root.setAttribute("data-arw-theme", current);
        for (const fn of changeListeners.slice()) {
            try {
                fn({"settings.ui": {oldValue: {theme: oldTheme}, newValue: {theme: current}}}, "local");
            } catch {
            }
        }
    });
})();
