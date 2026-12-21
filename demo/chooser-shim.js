(() => {
    const THEMES = ["light", "dark", "system"];
    const NAMES = {
        "111122223333-k3v9xq2m": "prod-admin",
        "444455556666-p7d2ws8n": "staging-developer",
        "777788889999-a4m8tc1r": "dev-admin",
        "111122223333-h6z1nb5e": "prod-readonly",
    };
    const params = new URLSearchParams(location.search);
    const root = document.documentElement;
    root.setAttribute("data-arw-theme", THEMES.includes(params.get("theme")) ? params.get("theme") : "system");

    const answer = (message) => {
        if (message?.type === "SESSION_CHOOSER_NAMES") {
            const slots = Array.isArray(message.payload?.slots) ? message.payload.slots : [];
            return {
                ok: true,
                names: slots.filter((slot) => Object.hasOwn(NAMES, slot)).map((slot) => ({ slot, name: NAMES[slot] })),
            };
        }
        return { ok: false };
    };

    window.chrome = {
        runtime: {
            id: "demo",
            sendMessage: (message, callback) => {
                const response = answer(message);
                if (typeof callback === "function") {
                    callback(response);
                }
                return Promise.resolve(response);
            },
        },
    };

    let attached = false;
    window.arwChooser = {
        attach() {
            if (attached) {
                return false;
            }
            attached = true;
            const script = document.createElement("script");
            script.src = "./session-chooser-content-script.js";
            document.head.append(script);
            return true;
        },
        named: () => document.querySelectorAll("[data-arw-session-name]").length,
    };

    window.addEventListener("message", (event) => {
        if (event.source !== window.parent) {
            return;
        }
        const data = event.data;
        if (data?.source === "arw-demo-host" && THEMES.includes(data.theme)) {
            root.setAttribute("data-arw-theme", data.theme);
        }
    });
})();
